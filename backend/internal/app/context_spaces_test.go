package app

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestContextSpacesPhase3C1EndToEnd(t *testing.T) {
	application := newTestApp(t, "context_spaces.db")
	ctx := context.Background()

	wsSvc, err := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	if err != nil {
		t.Fatalf("resolve workspace service: %v", err)
	}
	csRepo, err := shared.Resolve[*spaces.Repository](shared.BeanContextSpaceRepository)
	if err != nil {
		t.Fatalf("resolve context space repo: %v", err)
	}
	agentSvc, err := shared.Resolve[*mcpagents.McpAgentService](shared.BeanMcpAgentService)
	if err != nil {
		t.Fatalf("resolve mcp agent service: %v", err)
	}

	adminAID, cookiesA := registerAndLoginTestUser(t, application, "cs-admin-a@example.com", "StrongPass#2026")
	_, cookiesB := registerAndLoginTestUser(t, application, "cs-admin-b@example.com", "StrongPass#2026")
	collabCID, cookiesC := registerAndLoginTestUser(t, application, "cs-collab-c@example.com", "StrongPass#2026")

	wsA, err := wsSvc.Create(ctx, adminAID, workspaces.CreateWorkspaceRequest{Name: "Workspace A"})
	if err != nil {
		t.Fatalf("create workspace A: %v", err)
	}
	wsAID := uuid.MustParse(wsA.ID)

	adminBID, _ := registerAndLoginTestUser(t, application, "cs-admin-b2@example.com", "StrongPass#2026")
	wsB, err := wsSvc.Create(ctx, adminBID, workspaces.CreateWorkspaceRequest{Name: "Workspace B"})
	if err != nil {
		t.Fatalf("create workspace B: %v", err)
	}

	now := time.Now().UTC()
	if err := application.DB.Create(&workspaces.WorkspaceMember{
		ID:          uuid.New(),
		WorkspaceID: wsAID,
		UserID:      collabCID,
		Role:        workspaces.RoleMember,
		Status:      "active",
		JoinedAt:    now,
	}).Error; err != nil {
		t.Fatalf("add collaborator C: %v", err)
	}

	baseA := "/api/v1/workspaces/" + wsA.ID + "/context-spaces"
	baseB := "/api/v1/workspaces/" + wsB.ID + "/context-spaces"

	// 1. Admin creates Engineering context space → owns exactly 1 ContextGraph.
	resp, raw := doJSONRequest(t, application, http.MethodPost, baseA, map[string]any{
		"name":        "Engineering",
		"description": "Core backend and frontend architecture",
		"icon":        "code",
		"color":       "accent",
		"sort_order":  1,
	}, nil, cookiesA)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 creating Engineering, got %d: %s", resp.StatusCode, string(raw))
	}
	var engEnvelope struct {
		Data spaces.DTO `json:"data"`
	}
	if err := json.Unmarshal(raw, &engEnvelope); err != nil {
		t.Fatalf("decode Engineering DTO: %v", err)
	}
	eng := engEnvelope.Data
	if eng.Slug != "engineering" {
		t.Fatalf("expected slug 'engineering', got %q", eng.Slug)
	}
	if eng.CreatedByType != secid.ActorAdmin || eng.CreatedBy != adminAID.String() {
		t.Fatalf("expected created_by_type=admin & created_by=%s, got %s/%s", adminAID, eng.CreatedByType, eng.CreatedBy)
	}
	if eng.Graph.ID == "" || eng.Graph.ContextSpaceID != eng.ID || eng.Graph.GraphVersion != 1 {
		t.Fatalf("expected owned graph v1, got %+v", eng.Graph)
	}

	engSpaceID := uuid.MustParse(eng.ID)
	graphCount, err := csRepo.CountGraphsBySpaceID(ctx, engSpaceID)
	if err != nil || graphCount != 1 {
		t.Fatalf("expected exactly 1 graph for Engineering, got count=%d err=%v", graphCount, err)
	}

	// Verify DB enforces uniqueness on context_space_id.
	dupGraph := &spaces.ContextGraph{
		ID:             uuid.New(),
		ContextSpaceID: engSpaceID,
		WorkspaceID:    wsAID,
		GraphVersion:   1,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	if err := application.DB.Create(dupGraph).Error; err == nil {
		t.Fatal("expected DB unique constraint failure for second graph on same context space")
	}

	// 2. Explicit duplicate slug returns 409; auto-generated duplicate slug gets suffixed.
	resp, raw = doJSONRequest(t, application, http.MethodPost, baseA, map[string]any{
		"name": "Engineering Alt",
		"slug": "engineering",
	}, nil, cookiesA)
	if resp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for explicit duplicate slug, got %d: %s", resp.StatusCode, string(raw))
	}

	resp, raw = doJSONRequest(t, application, http.MethodPost, baseA, map[string]any{
		"name": "Engineering",
	}, nil, cookiesA)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 for auto-suffixed duplicate name, got %d: %s", resp.StatusCode, string(raw))
	}
	var eng2Envelope struct {
		Data spaces.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &eng2Envelope)
	if eng2Envelope.Data.Slug == "engineering" {
		t.Fatalf("expected unique auto-suffixed slug, got %q", eng2Envelope.Data.Slug)
	}

	// 3. Rename preserves stable slug.
	resp, raw = doJSONRequest(t, application, http.MethodPatch, baseA+"/"+eng.ID, map[string]any{
		"name": "Platform Engineering",
	}, nil, cookiesA)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 updating name, got %d: %s", resp.StatusCode, string(raw))
	}
	var renamedEnvelope struct {
		Data spaces.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &renamedEnvelope)
	if renamedEnvelope.Data.Name != "Platform Engineering" || renamedEnvelope.Data.Slug != "engineering" {
		t.Fatalf("expected rename to keep slug 'engineering', got name=%q slug=%q", renamedEnvelope.Data.Name, renamedEnvelope.Data.Slug)
	}

	// 4. Collaborator C can read Context Spaces, denied create/update/archive.
	resp, _ = doJSONRequest(t, application, http.MethodGet, baseA, nil, nil, cookiesC)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected collaborator 200 listing spaces, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, baseA, map[string]any{"name": "Finance"}, nil, cookiesC)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected collaborator 403 creating space, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodPatch, baseA+"/"+eng.ID, map[string]any{"name": "Hack"}, nil, cookiesC)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected collaborator 403 updating space, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodDelete, baseA+"/"+eng.ID, nil, nil, cookiesC)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected collaborator 403 archiving space, got %d", resp.StatusCode)
	}

	// 5. Cross-workspace denial & invalid workspace/space combination.
	resp, _ = doJSONRequest(t, application, http.MethodGet, baseA, nil, nil, cookiesB)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected cross-workspace user B 403 on workspace A, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodGet, baseB+"/"+eng.ID, nil, nil, cookiesA)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected admin A 403 on workspace B, got %d", resp.StatusCode)
	}
	adminBCookies := loginTestUserCookies(t, application, "cs-admin-b2@example.com", "StrongPass#2026")
	resp, _ = doJSONRequest(t, application, http.MethodGet, baseB+"/"+eng.ID, nil, nil, adminBCookies)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("expected 404 for invalid workspace+space combo, got %d", resp.StatusCode)
	}

	// 6. Agent with context:read can list/get, denied create.
	readAgent, err := agentSvc.Register(ctx, wsAID, adminAID, mcpagents.CreateAgentRequest{
		Name:      "Read Only Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register read agent: %v", err)
	}
	readHeaders := map[string]string{"Authorization": "Bearer " + readAgent.Secret}
	resp, raw = doJSONRequest(t, application, http.MethodGet, baseA, nil, readHeaders, nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected read agent 200 listing spaces, got %d: %s", resp.StatusCode, string(raw))
	}
	resp, _ = doJSONRequest(t, application, http.MethodPost, baseA, map[string]any{"name": "Blocked"}, readHeaders, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected read agent 403 creating space, got %d", resp.StatusCode)
	}
	resp, _ = doJSONRequest(t, application, http.MethodGet, baseB, nil, readHeaders, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected read agent 403 on workspace B, got %d", resp.StatusCode)
	}

	// 7. Agent with context:write can create a space, recording created_by_type = "agent".
	writeAgent, err := agentSvc.Register(ctx, wsAID, adminAID, mcpagents.CreateAgentRequest{
		Name:      "Writer Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read", "context:write"},
	})
	if err != nil {
		t.Fatalf("register write agent: %v", err)
	}
	writeHeaders := map[string]string{"Authorization": "Bearer " + writeAgent.Secret}
	resp, raw = doJSONRequest(t, application, http.MethodPost, baseA, map[string]any{
		"name": "Marketing",
	}, writeHeaders, nil)
	if resp.StatusCode != http.StatusCreated {
		t.Fatalf("expected write agent 201 creating Marketing, got %d: %s", resp.StatusCode, string(raw))
	}
	var mktEnvelope struct {
		Data spaces.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &mktEnvelope)
	if mktEnvelope.Data.CreatedByType != secid.ActorAgent || mktEnvelope.Data.CreatedBy != writeAgent.Agent.ID {
		t.Fatalf("expected created_by_type=agent & created_by=%s, got %s/%s", writeAgent.Agent.ID, mktEnvelope.Data.CreatedByType, mktEnvelope.Data.CreatedBy)
	}

	// Revoked agent immediately loses access.
	if err := agentSvc.Revoke(ctx, wsAID, uuid.MustParse(readAgent.Agent.ID), adminAID); err != nil {
		t.Fatalf("revoke read agent: %v", err)
	}
	resp, _ = doJSONRequest(t, application, http.MethodGet, baseA, nil, readHeaders, nil)
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected revoked agent 401, got %d", resp.StatusCode)
	}

	// 8. Archive removes space from default list while preserving its graph.
	resp, raw = doJSONRequest(t, application, http.MethodDelete, baseA+"/"+eng.ID, nil, nil, cookiesA)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 archiving Engineering, got %d: %s", resp.StatusCode, string(raw))
	}
	var archivedEnvelope struct {
		Data spaces.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &archivedEnvelope)
	if archivedEnvelope.Data.Status != spaces.StatusArchived || archivedEnvelope.Data.ArchivedAt == nil {
		t.Fatalf("expected archived status with archived_at, got %+v", archivedEnvelope.Data)
	}
	if _, err := csRepo.FindGraphBySpaceID(ctx, engSpaceID); err != nil {
		t.Fatalf("expected owned graph to survive archive, got %v", err)
	}

	resp, raw = doJSONRequest(t, application, http.MethodGet, baseA, nil, nil, cookiesA)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 listing active spaces, got %d", resp.StatusCode)
	}
	var activeList struct {
		Data []spaces.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &activeList)
	for _, item := range activeList.Data {
		if item.ID == eng.ID {
			t.Fatal("archived context space must not appear in default active listing")
		}
	}

	resp, raw = doJSONRequest(t, application, http.MethodGet, baseA+"?include_archived=true", nil, nil, cookiesA)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 listing all spaces, got %d", resp.StatusCode)
	}
	var allList struct {
		Data []spaces.DTO `json:"data"`
	}
	_ = json.Unmarshal(raw, &allList)
	foundArchived := false
	for _, item := range allList.Data {
		if item.ID == eng.ID {
			foundArchived = true
		}
	}
	if !foundArchived {
		t.Fatal("expected archived context space when include_archived=true")
	}
}
