package proposals

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/testdb"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type stubSpaceSvc struct {
	spaces.ServiceInterface
	actor secid.Actor
}

func (s *stubSpaceSvc) ResolveHumanActor(_ context.Context, workspaceID, userID uuid.UUID) (secid.Actor, error) {
	return s.actor, nil
}

func newProposalsTestApp(t *testing.T) (*fiber.App, uuid.UUID, uuid.UUID, uuid.UUID, *Repository) {
	t.Helper()
	db := testdb.Open(t, &ContextChangeProposal{})
	repo := &Repository{DB: db}
	svc := &Service{
		Repository: repo,
		Authz:      secauthz.NewService(),
	}
	wsID := uuid.New()
	spaceID := uuid.New()
	adminID := uuid.New()
	ctrl := &Controller{
		Service: svc,
		Spaces: &stubSpaceSvc{
			actor: secid.Actor{ID: adminID, Type: secid.ActorAdmin, WorkspaceID: wsID, CredentialOK: true},
		},
		Validator: shared.NewValidator(),
	}
	app := fiber.New(fiber.Config{ErrorHandler: middleware.ErrorHandler(nil)})
	app.Use(func(c fiber.Ctx) error {
		c.Locals(middleware.LocalUserIDKey, adminID)
		return c.Next()
	})
	r := &Router{Controller: ctrl}
	r.RegisterRoutes(app.Group("/workspaces/:workspaceId/context-spaces/:spaceId/proposals"))
	return app, wsID, spaceID, adminID, repo
}

func seedProposalParentRows(t *testing.T, repo *Repository, wsID, spaceID, graphID, adminID uuid.UUID) {
	t.Helper()
	now := time.Now().UTC()
	if err := repo.DB.Create(&workspaces.Workspace{
		ID:        wsID,
		Name:      "P8 Proposals WS",
		Slug:      "p8-prop-" + wsID.String()[:8],
		OwnerID:   adminID,
		CreatedAt: now,
		UpdatedAt: now,
	}).Error; err != nil {
		t.Fatalf("seed workspace: %v", err)
	}
	if err := repo.DB.Create(&spaces.ContextSpace{
		ID:          spaceID,
		WorkspaceID: wsID,
		Name:        "P8 Proposals Space",
		Slug:        "p8-space-" + spaceID.String()[:8],
		Status:      spaces.StatusActive,
		CreatedBy:   adminID,
		CreatedAt:   now,
		UpdatedAt:   now,
	}).Error; err != nil {
		t.Fatalf("seed space: %v", err)
	}
	if err := repo.DB.Create(&spaces.ContextGraph{
		ID:             graphID,
		ContextSpaceID: spaceID,
		WorkspaceID:    wsID,
		GraphVersion:   1,
		CreatedAt:      now,
		UpdatedAt:      now,
	}).Error; err != nil {
		t.Fatalf("seed graph: %v", err)
	}
	t.Cleanup(func() {
		repo.DB.Where("workspace_id = ?", wsID).Delete(&ContextChangeProposal{})
		repo.DB.Where("id = ?", graphID).Delete(&spaces.ContextGraph{})
		repo.DB.Where("id = ?", spaceID).Delete(&spaces.ContextSpace{})
		repo.DB.Where("id = ?", wsID).Delete(&workspaces.Workspace{})
	})
}

func TestProposalListPaginationContract(t *testing.T) {
	app, wsID, spaceID, adminID, repo := newProposalsTestApp(t)
	graphID := uuid.New()
	seedProposalParentRows(t, repo, wsID, spaceID, graphID, adminID)
	now := time.Now().UTC()

	var ids []uuid.UUID
	for i := 0; i < 3; i++ {
		id := uuid.New()
		ids = append(ids, id)
		p := &ContextChangeProposal{
			ID:             id,
			WorkspaceID:    wsID,
			ContextSpaceID: spaceID,
			GraphID:        graphID,
			TargetKind:     "node",
			Operation:      "create",
			IdempotencyKey: "pg-key-" + id.String()[:8],
			Payload:        `{"name":"Node"}`,
			Status:         "pending",
			ProposedBy:     adminID,
			ProposedByType: secid.ActorAgent,
			ExpiresAt:      now.Add(time.Hour),
			CreatedAt:      now.Add(time.Duration(i) * time.Second),
		}
		if err := repo.DB.Create(p).Error; err != nil {
			t.Fatalf("seed proposal %d: %v", i, err)
		}
	}
	t.Cleanup(func() {
		repo.DB.Where("workspace_id = ?", wsID).Delete(&ContextChangeProposal{})
	})

	// Request page 1 with limit=2 offset=0 -> newest two items in deterministic order.
	req := httptest.NewRequest(http.MethodGet, "/workspaces/"+wsID.String()+"/context-spaces/"+spaceID.String()+"/proposals?limit=2&offset=0", nil)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatalf("GET proposals: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200, got %d", resp.StatusCode)
	}
	var env struct {
		Data PageDTO `json:"data"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&env); err != nil {
		t.Fatalf("decode PageDTO: %v", err)
	}
	if env.Data.Total != 3 || env.Data.Limit != 2 || env.Data.Offset != 0 || len(env.Data.Items) != 2 {
		t.Fatalf("unexpected PageDTO: %+v", env.Data)
	}
	if env.Data.Items[0].ID != ids[2].String() || env.Data.Items[1].ID != ids[1].String() {
		t.Fatalf("expected descending order [%s, %s], got [%s, %s]", ids[2], ids[1], env.Data.Items[0].ID, env.Data.Items[1].ID)
	}

	// Out-of-bounds limit is clamped to MaxListLimit, negative offset clamped to 0.
	reqClamp := httptest.NewRequest(http.MethodGet, "/workspaces/"+wsID.String()+"/context-spaces/"+spaceID.String()+"/proposals?limit=999&offset=-5", nil)
	respClamp, err := app.Test(reqClamp)
	if err != nil {
		t.Fatalf("GET proposals clamp: %v", err)
	}
	defer respClamp.Body.Close()
	var envClamp struct {
		Data PageDTO `json:"data"`
	}
	if err := json.NewDecoder(respClamp.Body).Decode(&envClamp); err != nil {
		t.Fatalf("decode clamped PageDTO: %v", err)
	}
	if envClamp.Data.Limit != MaxListLimit || envClamp.Data.Offset != 0 {
		t.Fatalf("expected limit=%d offset=0, got %+v", MaxListLimit, envClamp.Data)
	}
}

func TestProposalDecisionValidation(t *testing.T) {
	app, wsID, spaceID, _, _ := newProposalsTestApp(t)
	propID := uuid.New()
	base := "/workspaces/" + wsID.String() + "/context-spaces/" + spaceID.String() + "/proposals/" + propID.String()

	for _, action := range []string{"approve", "reject", "cancel"} {
		t.Run(action, func(t *testing.T) {
			url := base + "/" + action

			// 1. Empty body passes validation and reaches service (404 proposal not found).
			reqEmpty := httptest.NewRequest(http.MethodPost, url, nil)
			respEmpty, err := app.Test(reqEmpty)
			if err != nil {
				t.Fatalf("empty body %s: %v", action, err)
			}
			_ = respEmpty.Body.Close()
			if respEmpty.StatusCode != http.StatusNotFound {
				t.Fatalf("expected 404 (not validation error) for empty body on %s, got %d", action, respEmpty.StatusCode)
			}

			// 2. Malformed JSON fails with 400.
			reqBadJSON := httptest.NewRequest(http.MethodPost, url, strings.NewReader("{bad"))
			reqBadJSON.Header.Set("Content-Type", "application/json")
			respBadJSON, err := app.Test(reqBadJSON)
			if err != nil {
				t.Fatalf("malformed json %s: %v", action, err)
			}
			_ = respBadJSON.Body.Close()
			if respBadJSON.StatusCode != http.StatusBadRequest {
				t.Fatalf("expected 400 for malformed JSON on %s, got %d", action, respBadJSON.StatusCode)
			}

			// 3. Reason > 1000 chars fails validation (422).
			over, _ := json.Marshal(DecideRequest{Reason: strings.Repeat("a", 1001)})
			reqOver := httptest.NewRequest(http.MethodPost, url, bytes.NewReader(over))
			reqOver.Header.Set("Content-Type", "application/json")
			respOver, err := app.Test(reqOver)
			if err != nil {
				t.Fatalf("overlong reason %s: %v", action, err)
			}
			_ = respOver.Body.Close()
			if respOver.StatusCode != http.StatusUnprocessableEntity {
				t.Fatalf("expected 422 for >1000 char reason on %s, got %d", action, respOver.StatusCode)
			}

			// 4. Valid decision body passes validation and reaches service (404 proposal not found).
			okBody, _ := json.Marshal(DecideRequest{Reason: "looks good"})
			reqOK := httptest.NewRequest(http.MethodPost, url, bytes.NewReader(okBody))
			reqOK.Header.Set("Content-Type", "application/json")
			respOK, err := app.Test(reqOK)
			if err != nil {
				t.Fatalf("valid body %s: %v", action, err)
			}
			_ = respOK.Body.Close()
			if respOK.StatusCode != http.StatusNotFound {
				t.Fatalf("expected 404 (passed validation) for valid body on %s, got %d", action, respOK.StatusCode)
			}
		})
	}
}
