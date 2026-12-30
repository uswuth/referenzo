//go:build postgres

package app

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/platform/testdb"
	"referenzo/backend/internal/shared"
)

// newPostgresTestApp boots an Application against the isolated local
// referenzo_test PostgreSQL instance specified by TEST_DATABASE_URL. It never
// falls back to DATABASE_URL or SQLite.
func newPostgresTestApp(t *testing.T) *Application {
	t.Helper()
	dsn, err := testdb.LoadTestDatabaseURL()
	if err != nil {
		t.Fatal(err)
	}

	cfg := config.Config{
		AppName:               "referenzo",
		AppVersion:            "0.1.0",
		Env:                   "test",
		Host:                  "127.0.0.1",
		Port:                  "0",
		LogLevel:              "error",
		DatabaseURL:           dsn,
		CORSOrigins:           []string{"http://localhost:5173"},
		DBMaxOpenConns:        16,
		DBMaxIdleConns:        8,
		DBConnMaxLife:         5 * time.Minute,
		JWTSecret:             "pg-test-secret-key-for-referenzo-integration-123456",
		JWTIssuer:             "referenzo-pg-test",
		JWTAudience:           "referenzo-pg-test-api",
		AccessTokenTTL:        15 * time.Minute,
		SessionTTL:            24 * time.Hour,
		AbsoluteSessionTTL:    90 * 24 * time.Hour,
		RefreshTokenTTL:       24 * time.Hour,
		CookieSameSite:        "Lax",
		AuthMaxFailedAttempts: 5,
		AuthLockoutDuration:   15 * time.Minute,
		AuthRateLimitPerMin:   100,
		MCPStaleThreshold:     5 * time.Minute,
		MCPReaperInterval:     time.Minute,
		MCPReaperEnabled:      false,
		MCPActivityRetention:  24 * time.Hour,
	}

	application, err := New(cfg)
	if err != nil {
		t.Fatalf("failed to connect/migrate PostgreSQL test app: %v", err)
	}
	sqlDB, err := application.DB.DB()
	if err != nil {
		_ = application.Shutdown(context.Background())
		t.Fatalf("failed to get sql.DB handle: %v", err)
	}
	pingCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(pingCtx); err != nil {
		_ = application.Shutdown(context.Background())
		t.Fatalf("PostgreSQL unreachable at TEST_DATABASE_URL: %v", err)
	}
	if err := testdb.VerifyConnectedTarget(application.DB); err != nil {
		_ = application.Shutdown(context.Background())
		t.Fatalf("test PostgreSQL target verification failed: %v", err)
	}
	if err := database.Migrate(application.DB, AllModels()...); err != nil {
		_ = application.Shutdown(context.Background())
		t.Fatalf("failed to migrate PostgreSQL test schema: %v", err)
	}

	t.Cleanup(func() {
		_ = application.Shutdown(context.Background())
	})
	return application
}

func TestPostgresConcurrencyAndIntegrity(t *testing.T) {
	application := newPostgresTestApp(t)
	ctx := context.Background()

	// Verify we are actually running under PostgreSQL READ COMMITTED.
	var isolation string
	if err := application.DB.Raw("SHOW transaction_isolation").Scan(&isolation).Error; err != nil {
		t.Fatalf("query transaction_isolation: %v", err)
	}
	if !strings.EqualFold(isolation, "read committed") {
		t.Fatalf("expected PostgreSQL transaction_isolation 'read committed', got %q", isolation)
	}

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[*spaces.Service](shared.BeanContextSpaceService)
	spaceRepo, _ := shared.Resolve[*spaces.Repository](shared.BeanContextSpaceRepository)
	nodeSvc, _ := shared.Resolve[*nodes.Service](shared.BeanContextNodeService)
	nodeRepo, _ := shared.Resolve[*nodes.Repository](shared.BeanContextNodeRepository)

	uniqueEmail := "pg-admin-" + uuid.NewString()[:8] + "@example.com"
	adminID, _ := registerAndLoginTestUser(t, application, uniqueEmail, "StrongPass#2026")
	ws, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "PG Audit WS " + uuid.NewString()[:6]})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID := uuid.MustParse(ws.ID)
	actor, err := spaceSvc.ResolveHumanActor(ctx, wsID, adminID)
	if err != nil {
		t.Fatalf("resolve actor: %v", err)
	}

	csDTO, err := spaceSvc.Create(ctx, wsID, actor, spaces.CreateRequest{Name: "PG Space " + uuid.NewString()[:6]})
	if err != nil {
		t.Fatalf("create space: %v", err)
	}
	spaceID := uuid.MustParse(csDTO.ID)
	graphID := uuid.MustParse(csDTO.Graph.ID)

	createRoot := func(name string) uuid.UUID {
		t.Helper()
		dto, createErr := nodeSvc.CreateRoot(ctx, wsID, spaceID, graphID, actor, nodes.CreateRequest{
			NodeType: nodes.NodeTypeFeature,
			Name:     name,
		})
		if createErr != nil {
			t.Fatalf("create root %q: %v", name, createErr)
		}
		return uuid.MustParse(dto.ID)
	}

	t.Run("concurrent create vs move maintains valid paths and graph_version", func(t *testing.T) {
		parentA := createRoot("Move Parent A")
		parentB := createRoot("Move Parent B")
		gBefore, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph before: %v", err)
		}

		var createdOK, movedOK int64
		var unexpectedErrs []error
		var mu sync.Mutex

		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			for i := 0; i < 10; i++ {
				if _, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, parentA, actor, nodes.CreateRequest{
					NodeType: nodes.NodeTypeRequirement,
					Name:     "Race Child",
				}); err != nil {
					mu.Lock()
					unexpectedErrs = append(unexpectedErrs, err)
					mu.Unlock()
				} else {
					atomic.AddInt64(&createdOK, 1)
				}
			}
		}()
		go func() {
			defer wg.Done()
			target := parentB.String()
			for i := 0; i < 5; i++ {
				var dest *string
				if i%2 == 0 {
					dest = &target
				}
				if _, err := nodeSvc.Move(ctx, wsID, spaceID, graphID, parentA, actor, nodes.MoveRequest{ParentID: dest}); err != nil {
					mu.Lock()
					unexpectedErrs = append(unexpectedErrs, err)
					mu.Unlock()
				} else {
					atomic.AddInt64(&movedOK, 1)
				}
			}
		}()
		wg.Wait()

		if len(unexpectedErrs) > 0 {
			t.Fatalf("unexpected errors during concurrent create vs move: %v", unexpectedErrs)
		}

		gAfter, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph after: %v", err)
		}
		if gAfter.GraphVersion != gBefore.GraphVersion+createdOK+movedOK {
			t.Fatalf("graph_version mismatch: got=%d want=%d", gAfter.GraphVersion, gBefore.GraphVersion+createdOK+movedOK)
		}

		parentRow, err := nodeRepo.FindByID(ctx, graphID, parentA)
		if err != nil {
			t.Fatalf("find parentA: %v", err)
		}
		children, total, err := nodeRepo.List(ctx, graphID, nodes.ListQuery{ParentID: &parentA, IncludeArchived: true, Limit: 50})
		if err != nil {
			t.Fatalf("list children: %v", err)
		}
		if total != createdOK {
			t.Fatalf("expected %d children, got %d", createdOK, total)
		}
		for _, ch := range children {
			wantPath := parentRow.Path + "/" + ch.ID.String()
			if ch.Path != wantPath || ch.Depth != parentRow.Depth+1 {
				t.Fatalf("child %s path/depth drifted: got path=%s depth=%d, want path=%s depth=%d",
					ch.ID, ch.Path, ch.Depth, wantPath, parentRow.Depth+1)
			}
		}
	})

	t.Run("concurrent create vs archive leaves no active child under archived parent", func(t *testing.T) {
		parent := createRoot("Archive Race Parent")
		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			for i := 0; i < 10; i++ {
				_, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, parent, actor, nodes.CreateRequest{
					NodeType: nodes.NodeTypeRequirement,
					Name:     "Archive Race Child",
				})
				if err != nil {
					var appErr *shared.AppError
					if !errors.As(err, &appErr) || appErr.HTTPStatus != http.StatusBadRequest {
						t.Errorf("expected 400 under archived parent, got %v", err)
					}
				}
			}
		}()
		go func() {
			defer wg.Done()
			time.Sleep(5 * time.Millisecond)
			if _, err := nodeSvc.ArchiveOrDelete(ctx, wsID, spaceID, graphID, parent, actor, true, false); err != nil {
				t.Errorf("archive parent failed: %v", err)
			}
		}()
		wg.Wait()

		parentRow, err := nodeRepo.FindByID(ctx, graphID, parent)
		if err != nil {
			t.Fatalf("find archived parent: %v", err)
		}
		if parentRow.Status != spaces.StatusArchived {
			t.Fatalf("expected parent archived, got %s", parentRow.Status)
		}
		_, activeChildren, err := nodeRepo.List(ctx, graphID, nodes.ListQuery{ParentID: &parent, IncludeArchived: false, Limit: 50})
		if err != nil {
			t.Fatalf("list active children: %v", err)
		}
		if activeChildren > 0 {
			t.Fatalf("invariant violated: found %d active child(ren) under archived parent", activeChildren)
		}
	})

	t.Run("concurrent archive/delete subtree contention completes without deadlock", func(t *testing.T) {
		target := createRoot("Delete Race Root")
		if _, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, target, actor, nodes.CreateRequest{
			NodeType: nodes.NodeTypeRequirement,
			Name:     "Delete Race Child",
		}); err != nil {
			t.Fatalf("create child: %v", err)
		}

		var wg sync.WaitGroup
		wg.Add(2)
		go func() {
			defer wg.Done()
			_, err := nodeSvc.ArchiveOrDelete(ctx, wsID, spaceID, graphID, target, actor, true, false)
			if err != nil {
				var appErr *shared.AppError
				if !errors.As(err, &appErr) || (appErr.HTTPStatus != http.StatusNotFound && appErr.HTTPStatus != http.StatusConflict) {
					t.Errorf("unexpected archive error: %v", err)
				}
			}
		}()
		go func() {
			defer wg.Done()
			_, err := nodeSvc.ArchiveOrDelete(ctx, wsID, spaceID, graphID, target, actor, true, true)
			if err != nil {
				var appErr *shared.AppError
				if !errors.As(err, &appErr) || (appErr.HTTPStatus != http.StatusNotFound && appErr.HTTPStatus != http.StatusConflict) {
					t.Errorf("unexpected delete error: %v", err)
				}
			}
		}()
		wg.Wait()
	})

	t.Run("restore rejects missing (409) and archived (400) parents without bumping graph_version", func(t *testing.T) {
		parent := createRoot("Restore Parent")
		childDTO, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, parent, actor, nodes.CreateRequest{
			NodeType: nodes.NodeTypeRequirement,
			Name:     "Restore Child",
		})
		if err != nil {
			t.Fatalf("create child: %v", err)
		}
		childID := uuid.MustParse(childDTO.ID)

		if _, err := nodeRepo.ArchiveSubtree(ctx, graphID, parent, true, time.Now().UTC()); err != nil {
			t.Fatalf("archive subtree: %v", err)
		}
		gBefore, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph: %v", err)
		}

		_, err = nodeSvc.Restore(ctx, wsID, spaceID, graphID, childID, actor)
		var appErr *shared.AppError
		if !errors.As(err, &appErr) || appErr.HTTPStatus != http.StatusBadRequest {
			t.Fatalf("expected 400 restoring under archived parent, got %v", err)
		}

		delErr := application.DB.Where("id = ?", parent.String()).Delete(&nodes.ContextNode{}).Error
		if delErr == nil || !strings.Contains(delErr.Error(), "fk_node_parent_graph") || !strings.Contains(delErr.Error(), "23503") {
			t.Fatalf("expected fk_node_parent_graph SQLSTATE 23503 to reject direct delete of parent with children, got %v", delErr)
		}
		var parentCount int64
		if err := application.DB.Model(&nodes.ContextNode{}).Where("id = ?", parent.String()).Count(&parentCount).Error; err != nil {
			t.Fatalf("count parent after rejected delete: %v", err)
		}
		if parentCount != 1 {
			t.Fatalf("expected parent to remain after rejected FK delete, got count=%d", parentCount)
		}

		// Under normal DB integrity, a missing parent row cannot be created while a child
		// references it. Verify the service's defensive 409 Conflict mapping directly.
		defensiveSvc := &nodes.Service{
			Repository: missingParentNodeRepo{RepositoryInterface: nodeRepo},
			Authz:      nodeSvc.Authz,
		}
		_, err = defensiveSvc.Restore(ctx, wsID, spaceID, graphID, childID, actor)
		if !errors.As(err, &appErr) || appErr.HTTPStatus != http.StatusConflict {
			t.Fatalf("expected 409 restoring under missing parent at service boundary, got %v", err)
		}

		gAfter, err := spaceRepo.FindGraphBySpaceID(ctx, spaceID)
		if err != nil {
			t.Fatalf("find graph after: %v", err)
		}
		if gAfter.GraphVersion != gBefore.GraphVersion {
			t.Fatalf("expected graph_version unchanged on failed restores (%d vs %d)", gAfter.GraphVersion, gBefore.GraphVersion)
		}
	})

	t.Run("mixed concurrent mutations respect canonical lock ordering without deadlocks", func(t *testing.T) {
		rootA := createRoot("Lock Order A")
		rootB := createRoot("Lock Order B")
		bStr := rootB.String()

		var wg sync.WaitGroup
		for i := 0; i < 6; i++ {
			wg.Add(1)
			go func(idx int) {
				defer wg.Done()
				switch idx % 3 {
				case 0:
					for j := 0; j < 5; j++ {
						if _, err := nodeSvc.CreateChild(ctx, wsID, spaceID, graphID, rootA, actor, nodes.CreateRequest{
							NodeType: nodes.NodeTypeDocumentation,
							Name:     fmt.Sprintf("Lock Child %d-%d", idx, j),
						}); err != nil {
							t.Errorf("create child failed: %v", err)
						}
					}
				case 1:
					for j := 0; j < 5; j++ {
						desc := "lock test desc"
						if _, err := nodeSvc.Update(ctx, wsID, spaceID, graphID, rootA, actor, nodes.UpdateRequest{
							Description: &desc,
						}); err != nil {
							t.Errorf("update node failed: %v", err)
						}
					}
				case 2:
					for j := 0; j < 4; j++ {
						var dest *string
						if j%2 == 0 {
							dest = &bStr
						}
						if _, err := nodeSvc.Move(ctx, wsID, spaceID, graphID, rootA, actor, nodes.MoveRequest{ParentID: dest}); err != nil {
							t.Errorf("move node failed: %v", err)
						}
					}
				}
			}(i)
		}
		wg.Wait()
	})

	t.Run("concurrent_apply_p0_schema_serializes_idempotently", func(t *testing.T) {
		var wg sync.WaitGroup
		errs := make(chan error, 2)
		for i := 0; i < 2; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				errs <- database.ApplyP0Schema(application.DB)
			}()
		}
		wg.Wait()
		close(errs)
		for err := range errs {
			if err != nil {
				t.Fatalf("concurrent ApplyP0Schema failed: %v", err)
			}
		}
	})
}

type missingParentNodeRepo struct {
	nodes.RepositoryInterface
}

func (missingParentNodeRepo) Restore(_ context.Context, _, _ uuid.UUID, _ time.Time) (*nodes.ContextNode, error) {
	return nil, nodes.ErrParentMissing
}
