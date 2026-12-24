package mcpagents

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/workspaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type stubAllowWorkspaceService struct {
	workspaces.WorkspaceServiceInterface
}

func (s *stubAllowWorkspaceService) ResolveHumanActor(_ context.Context, workspaceID, userID uuid.UUID) (secid.Actor, error) {
	return secid.Actor{
		ID:           userID,
		Type:         secid.ActorAdmin,
		WorkspaceID:  workspaceID,
		CredentialOK: true,
	}, nil
}

func newRepoWithBrokenTopToolsQuery(t *testing.T) (*McpAgentRepository, uuid.UUID, uuid.UUID) {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "aud009.db")
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite: %v", err)
	}
	if err := db.AutoMigrate(&McpAgent{}, &McpAgentConnection{}, &McpRequestEvent{}); err != nil {
		t.Fatalf("migrate: %v", err)
	}

	wsID := uuid.New()
	agentID := uuid.New()
	ownerID := uuid.New()
	now := time.Now().UTC()

	if err := db.Create(&McpAgent{
		ID:          agentID,
		WorkspaceID: wsID,
		OwnerUserID: ownerID,
		Name:        "AUD-009 Agent",
		Transport:   TransportHTTPLoopback,
		Status:      AgentStatusDisconnected,
		CreatedAt:   now,
		UpdatedAt:   now,
	}).Error; err != nil {
		t.Fatalf("seed agent: %v", err)
	}

	// Register a GORM query callback that fails specifically on the topTools
	// aggregation query (identified by its SUM(CASE WHEN outcome ... projection).
	if err := db.Callback().Query().Before("gorm:query").Register("fail_top_tools", func(tx *gorm.DB) {
		if tx.Statement != nil && tx.Statement.Table == "mcp_request_events" && len(tx.Statement.Selects) > 0 {
			for _, sel := range tx.Statement.Selects {
				if sel == "tool_name, COUNT(*) AS count, SUM(CASE WHEN outcome IN ('failed','rejected') THEN 1 ELSE 0 END) AS errors" {
					_ = tx.AddError(gorm.ErrInvalidDB)
					return
				}
			}
		}
	}); err != nil {
		t.Fatalf("register callback: %v", err)
	}

	return &McpAgentRepository{DB: db}, wsID, agentID
}

func TestObservatorySummaryPropagatesTopToolsError(t *testing.T) {
	ctx := context.Background()
	repo, wsID, agentID := newRepoWithBrokenTopToolsQuery(t)

	if _, err := repo.GetAgentSummary(ctx, wsID, agentID); err == nil {
		t.Fatal("expected GetAgentSummary to propagate topTools DB error")
	}
	if _, err := repo.GetObservatorySummary(ctx, wsID, time.Now().UTC().Add(-24*time.Hour)); err == nil {
		t.Fatal("expected GetObservatorySummary to propagate topTools DB error")
	}

	svc := &McpAgentService{
		Repository: repo,
		Workspaces: &stubAllowWorkspaceService{},
		Authz:      secauthz.NewService(),
	}
	ctrl := &McpAgentController{Service: svc}

	app := fiber.New(fiber.Config{ErrorHandler: middleware.ErrorHandler(nil)})
	app.Use(func(c fiber.Ctx) error {
		c.Locals(middleware.LocalUserIDKey, uuid.New().String())
		return c.Next()
	})
	app.Get("/workspaces/:workspaceId/agents/:agentId/summary", ctrl.GetAgentSummary)
	app.Get("/workspaces/:workspaceId/observatory/summary", ctrl.GetObservatorySummary)

	for _, path := range []string{
		"/workspaces/" + wsID.String() + "/agents/" + agentID.String() + "/summary",
		"/workspaces/" + wsID.String() + "/observatory/summary",
	} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		resp, err := app.Test(req)
		if err != nil {
			t.Fatalf("GET %s failed: %v", path, err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode == http.StatusOK {
			t.Fatalf("expected non-200 response for %s when topTools fails, got 200", path)
		}
	}

	_ = shared.NewInternalError
}
