package mcpagents

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestObservatoryContextSpaceIDExpansion(t *testing.T) {
	wsID := uuid.New()
	ownerID := uuid.New()
	agentID := uuid.New()
	spaceID := uuid.New()
	legacyProjectID := uuid.New()
	now := time.Now().UTC()

	t.Run("workspace-level connection and event stay valid with nil context_space_id and preserve project_id", func(t *testing.T) {
		conn := &McpAgentConnection{
			ID:             uuid.New(),
			SessionID:      "sess-1",
			AgentID:        agentID,
			WorkspaceID:    wsID,
			OwnerUserID:    ownerID,
			ContextSpaceID: nil,
			ProjectID:      &legacyProjectID,
			Transport:      TransportHTTPLoopback,
			Status:         ConnectionStatusInitialized,
			ConnectedAt:    now,
			LastActivityAt: now,
		}
		connDTO := toConnectionDTO(conn)
		if connDTO.WorkspaceID != wsID.String() {
			t.Fatalf("expected workspace_id %s, got %s", wsID, connDTO.WorkspaceID)
		}
		if connDTO.ContextSpaceID != "" {
			t.Fatalf("expected empty context_space_id for nil pointer, got %q", connDTO.ContextSpaceID)
		}
		if connDTO.ProjectID != legacyProjectID.String() {
			t.Fatalf("expected legacy project_id %s preserved, got %q", legacyProjectID, connDTO.ProjectID)
		}
		raw, err := json.Marshal(connDTO)
		if err != nil {
			t.Fatalf("marshal connection dto: %v", err)
		}
		var m map[string]any
		if err := json.Unmarshal(raw, &m); err != nil {
			t.Fatalf("unmarshal connection dto: %v", err)
		}
		if _, exists := m["context_space_id"]; exists {
			t.Fatalf("expected nil context_space_id omitted from JSON, got %v", m["context_space_id"])
		}
		if m["project_id"] != legacyProjectID.String() {
			t.Fatalf("expected project_id preserved in JSON, got %v", m["project_id"])
		}

		evt := &McpRequestEvent{
			ID:             uuid.New(),
			RequestID:      "req-1",
			CorrelationID:  "corr-1",
			WorkspaceID:    &wsID,
			OwnerUserID:    &ownerID,
			ContextSpaceID: nil,
			ProjectID:      &legacyProjectID,
			EventType:      "request",
			Method:         "tools/list",
			Outcome:        OutcomeSucceeded,
			StartedAt:      now,
		}
		actDTO := toActivityDTO(evt)
		agentEvt := toAgentEvent(evt)
		if actDTO.ContextSpaceID != "" || agentEvt.ContextSpaceID != "" {
			t.Fatalf("expected empty context_space_id on workspace-level event")
		}
		if actDTO.ProjectID != legacyProjectID.String() || agentEvt.ProjectID != legacyProjectID.String() {
			t.Fatalf("expected project_id preserved on activity dto and agent event")
		}
	})

	t.Run("distinct workspace_id, context_space_id, and project_id are preserved independently", func(t *testing.T) {
		evt := &McpRequestEvent{
			ID:             uuid.New(),
			RequestID:      "req-2",
			CorrelationID:  "corr-2",
			WorkspaceID:    &wsID,
			OwnerUserID:    &ownerID,
			ContextSpaceID: &spaceID,
			ProjectID:      &legacyProjectID,
			EventType:      "request",
			Method:         "tools/call",
			Outcome:        OutcomeSucceeded,
			StartedAt:      now,
		}
		actDTO := toActivityDTO(evt)
		agentEvt := toAgentEvent(evt)
		if actDTO.WorkspaceID != wsID.String() || actDTO.ContextSpaceID != spaceID.String() || actDTO.ProjectID != legacyProjectID.String() {
			t.Fatalf("unexpected activity dto IDs: ws=%s space=%s proj=%s", actDTO.WorkspaceID, actDTO.ContextSpaceID, actDTO.ProjectID)
		}
		if agentEvt.WorkspaceID != wsID.String() || agentEvt.ContextSpaceID != spaceID.String() || agentEvt.ProjectID != legacyProjectID.String() {
			t.Fatalf("unexpected agent event IDs: ws=%s space=%s proj=%s", agentEvt.WorkspaceID, agentEvt.ContextSpaceID, agentEvt.ProjectID)
		}
	})
}
