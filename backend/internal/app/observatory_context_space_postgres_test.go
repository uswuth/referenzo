//go:build postgres

package app

import (
	"context"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/shared"
)

func TestObservatoryContextSpaceSchemaInvariants(t *testing.T) {
	application := newPostgresTestApp(t)
	defer CleanupTestData(t, application.DB)

	// Repeated application is idempotent.
	for i := 0; i < 2; i++ {
		if err := database.ApplyObservatoryContextSpaceSchema(application.DB); err != nil {
			t.Fatalf("idempotent ApplyObservatoryContextSpaceSchema run %d failed: %v", i+1, err)
		}
	}

	// Concurrent application serializes cleanly via pg_advisory_xact_lock.
	var wg sync.WaitGroup
	errs := make(chan error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- database.ApplyObservatoryContextSpaceSchema(application.DB)
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent ApplyObservatoryContextSpaceSchema failed: %v", err)
		}
	}

	// Verify connection table retains workspace_id NOT NULL.
	var isNullable string
	if err := application.DB.Raw(`
		SELECT is_nullable
		FROM information_schema.columns
		WHERE table_schema = 'public'
		  AND table_name = 'mcp_agent_connections'
		  AND column_name = 'workspace_id'
	`).Scan(&isNullable).Error; err != nil {
		t.Fatalf("query mcp_agent_connections.workspace_id nullability: %v", err)
	}
	if isNullable != "NO" {
		t.Fatalf("expected mcp_agent_connections.workspace_id NOT NULL, got is_nullable=%s", isNullable)
	}

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[*spaces.Service](shared.BeanContextSpaceService)

	ctx := context.Background()
	ownerAID, _ := registerAndLoginTestUser(t, application, "obs-a-"+uuid.NewString()[:8]+"@example.com", "StrongPass#2026")
	ownerBID, _ := registerAndLoginTestUser(t, application, "obs-b-"+uuid.NewString()[:8]+"@example.com", "StrongPass#2026")

	wsADTO, err := wsSvc.Create(ctx, ownerAID, workspaces.CreateWorkspaceRequest{Name: "Obs WS A " + uuid.NewString()[:6]})
	if err != nil {
		t.Fatalf("create wsA: %v", err)
	}
	wsBDTO, err := wsSvc.Create(ctx, ownerBID, workspaces.CreateWorkspaceRequest{Name: "Obs WS B " + uuid.NewString()[:6]})
	if err != nil {
		t.Fatalf("create wsB: %v", err)
	}
	wsA := uuid.MustParse(wsADTO.ID)
	wsB := uuid.MustParse(wsBDTO.ID)

	actorA, err := spaceSvc.ResolveHumanActor(ctx, wsA, ownerAID)
	if err != nil {
		t.Fatalf("resolve actorA: %v", err)
	}
	spaceADTO, err := spaceSvc.Create(ctx, wsA, actorA, spaces.CreateRequest{Name: "Obs Space A " + uuid.NewString()[:6]})
	if err != nil {
		t.Fatalf("create spaceA: %v", err)
	}
	spaceA := uuid.MustParse(spaceADTO.ID)

	agentID := uuid.New()
	now := time.Now().UTC()
	if err := application.DB.Create(&mcpagents.McpAgent{
		ID:          agentID,
		WorkspaceID: wsA,
		OwnerUserID: ownerAID,
		Name:        "Obs Agent A",
		Transport:   mcpagents.TransportHTTPLoopback,
		Status:      mcpagents.AgentStatusActive,
		CreatedAt:   now,
		UpdatedAt:   now,
	}).Error; err != nil {
		t.Fatalf("create agent: %v", err)
	}

	// 1. Request event with both workspace_id and context_space_id NULL is allowed.
	wsIndependentEvt := &mcpagents.McpRequestEvent{
		ID:            uuid.New(),
		RequestID:     "req-indep-" + uuid.NewString()[:8],
		CorrelationID: "corr-indep",
		Method:        "ping",
		Outcome:       mcpagents.OutcomeSucceeded,
		StartedAt:     now,
	}
	if err := application.DB.Create(wsIndependentEvt).Error; err != nil {
		t.Fatalf("expected workspace-independent request event allowed, got %v", err)
	}

	// 2. Request event with workspace_id NULL and context_space_id non-NULL is rejected by CHECK.
	orphanSpaceEvt := &mcpagents.McpRequestEvent{
		ID:             uuid.New(),
		RequestID:      "req-orphan-" + uuid.NewString()[:8],
		CorrelationID:  "corr-orphan",
		WorkspaceID:    nil,
		ContextSpaceID: &spaceA,
		Method:         "tools/call",
		Outcome:        mcpagents.OutcomeSucceeded,
		StartedAt:      now,
	}
	if err := application.DB.Create(orphanSpaceEvt).Error; err == nil || !strings.Contains(err.Error(), "ck_mcp_req_space_requires_ws") || !strings.Contains(err.Error(), "23514") {
		t.Fatalf("expected ck_mcp_req_space_requires_ws (23514) rejection, got %v", err)
	}

	// 3. Mismatched (wsB, spaceA) is rejected by composite FK on both tables.
	mismatchedConn := &mcpagents.McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "sess-mismatch-" + uuid.NewString()[:8],
		AgentID:        agentID,
		WorkspaceID:    wsB,
		OwnerUserID:    ownerBID,
		ContextSpaceID: &spaceA,
		Transport:      mcpagents.TransportHTTPLoopback,
		Status:         mcpagents.ConnectionStatusInitialized,
		ConnectedAt:    now,
		LastActivityAt: now,
	}
	if err := application.DB.Create(mismatchedConn).Error; err == nil || !strings.Contains(err.Error(), "fk_mcp_conn_ws_space") || !strings.Contains(err.Error(), "23503") {
		t.Fatalf("expected fk_mcp_conn_ws_space (23503) rejection, got %v", err)
	}

	mismatchedEvt := &mcpagents.McpRequestEvent{
		ID:             uuid.New(),
		RequestID:      "req-mismatch-" + uuid.NewString()[:8],
		CorrelationID:  "corr-mismatch",
		WorkspaceID:    &wsB,
		ContextSpaceID: &spaceA,
		Method:         "tools/call",
		Outcome:        mcpagents.OutcomeSucceeded,
		StartedAt:      now,
	}
	if err := application.DB.Create(mismatchedEvt).Error; err == nil || !strings.Contains(err.Error(), "fk_mcp_req_ws_space") || !strings.Contains(err.Error(), "23503") {
		t.Fatalf("expected fk_mcp_req_ws_space (23503) rejection, got %v", err)
	}

	// 4. Valid rows referencing (wsA, spaceA): deleting spaceA nulls ONLY context_space_id, preserving workspace_id.
	validConn := &mcpagents.McpAgentConnection{
		ID:             uuid.New(),
		SessionID:      "sess-valid-" + uuid.NewString()[:8],
		AgentID:        agentID,
		WorkspaceID:    wsA,
		OwnerUserID:    ownerAID,
		ContextSpaceID: &spaceA,
		Transport:      mcpagents.TransportHTTPLoopback,
		Status:         mcpagents.ConnectionStatusInitialized,
		ConnectedAt:    now,
		LastActivityAt: now,
	}
	if err := application.DB.Create(validConn).Error; err != nil {
		t.Fatalf("create valid connection: %v", err)
	}
	validEvt := &mcpagents.McpRequestEvent{
		ID:             uuid.New(),
		RequestID:      "req-valid-" + uuid.NewString()[:8],
		CorrelationID:  "corr-valid",
		WorkspaceID:    &wsA,
		ContextSpaceID: &spaceA,
		Method:         "tools/call",
		Outcome:        mcpagents.OutcomeSucceeded,
		StartedAt:      now,
	}
	if err := application.DB.Create(validEvt).Error; err != nil {
		t.Fatalf("create valid event: %v", err)
	}

	if err := application.DB.Where("id = ?", spaceA.String()).Delete(&spaces.ContextSpace{}).Error; err != nil {
		t.Fatalf("delete spaceA: %v", err)
	}

	var gotConn mcpagents.McpAgentConnection
	if err := application.DB.First(&gotConn, "id = ?", validConn.ID).Error; err != nil {
		t.Fatalf("reload connection: %v", err)
	}
	if gotConn.WorkspaceID != wsA || gotConn.ContextSpaceID != nil {
		t.Fatalf("expected conn workspace_id=%s and context_space_id=nil after space delete, got ws=%s space=%v", wsA, gotConn.WorkspaceID, gotConn.ContextSpaceID)
	}

	var gotEvt mcpagents.McpRequestEvent
	if err := application.DB.First(&gotEvt, "id = ?", validEvt.ID).Error; err != nil {
		t.Fatalf("reload event: %v", err)
	}
	if gotEvt.WorkspaceID == nil || *gotEvt.WorkspaceID != wsA || gotEvt.ContextSpaceID != nil {
		t.Fatalf("expected evt workspace_id=%s and context_space_id=nil after space delete, got ws=%v space=%v", wsA, gotEvt.WorkspaceID, gotEvt.ContextSpaceID)
	}
}
