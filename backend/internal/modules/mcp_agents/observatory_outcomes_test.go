package mcpagents

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/platform/testdb"
)

func TestClassifyToolResultError(t *testing.T) {
	cases := []struct {
		name        string
		res         mcp.Result
		wantIsErr   bool
		wantOutcome RequestOutcome
		wantCode    string
	}{
		{
			name:        "success_result",
			res:         &mcp.CallToolResult{IsError: false, Content: []mcp.Content{&mcp.TextContent{Text: `{"ok":true}`}}},
			wantIsErr:   false,
			wantOutcome: OutcomeSucceeded,
		},
		{
			name:        "not_found",
			res:         &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: "NOT_FOUND: node not found"}}},
			wantIsErr:   true,
			wantOutcome: OutcomeFailed,
			wantCode:    "NOT_FOUND",
		},
		{
			name:        "validation_error",
			res:         &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: "VALIDATION_ERROR: invalid space_id"}}},
			wantIsErr:   true,
			wantOutcome: OutcomeFailed,
			wantCode:    "VALIDATION_ERROR",
		},
		{
			name:        "permission_denied",
			res:         &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: "PERMISSION_DENIED: forbidden"}}},
			wantIsErr:   true,
			wantOutcome: OutcomeRejected,
			wantCode:    "PERMISSION_DENIED",
		},
		{
			name:        "unauthorized",
			res:         &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: "UNAUTHORIZED: invalid token"}}},
			wantIsErr:   true,
			wantOutcome: OutcomeRejected,
			wantCode:    "UNAUTHORIZED",
		},
		{
			name:        "version_conflict",
			res:         &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: "VERSION_CONFLICT: stale version"}}},
			wantIsErr:   true,
			wantOutcome: OutcomeFailed,
			wantCode:    "VERSION_CONFLICT",
		},
		{
			name:        "untagged_error",
			res:         &mcp.CallToolResult{IsError: true, Content: []mcp.Content{&mcp.TextContent{Text: "unexpected boom"}}},
			wantIsErr:   true,
			wantOutcome: OutcomeFailed,
			wantCode:    "TOOL_ERROR",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			isErr, outcome, code, _ := classifyToolResultError(tc.res)
			if isErr != tc.wantIsErr || outcome != tc.wantOutcome || code != tc.wantCode {
				t.Fatalf("got (isErr=%v, outcome=%s, code=%q), want (%v, %s, %q)", isErr, outcome, code, tc.wantIsErr, tc.wantOutcome, tc.wantCode)
			}
		})
	}
}

func TestObservatorySummaryExcludesLifecycleAndCountsToolErrors(t *testing.T) {
	ctx := context.Background()
	db := testdb.Open(t, &McpAgent{}, &McpAgentConnection{}, &McpRequestEvent{})
	repo := &McpAgentRepository{DB: db}

	wsID := uuid.New()
	agentID := uuid.New()
	ownerID := uuid.New()
	now := time.Now().UTC()

	if err := db.Create(&McpAgent{
		ID:          agentID,
		WorkspaceID: wsID,
		OwnerUserID: ownerID,
		Name:        "P8-01 Agent",
		Transport:   TransportHTTPLoopback,
		Status:      AgentStatusActive,
		CreatedAt:   now,
		UpdatedAt:   now,
	}).Error; err != nil {
		t.Fatalf("seed agent: %v", err)
	}
	t.Cleanup(func() {
		db.Where("workspace_id = ?", wsID).Delete(&McpRequestEvent{})
		db.Where("id = ?", agentID).Delete(&McpAgent{})
	})

	events := []McpRequestEvent{
		// Protocol lifecycle events (must be excluded from tool metrics)
		{ID: uuid.New(), RequestID: "r1", CorrelationID: "c1", AgentID: &agentID, WorkspaceID: &wsID, Method: "initialize", TransportOutcome: "succeeded", Outcome: OutcomeSucceeded, DurationMs: 500, StartedAt: now},
		{ID: uuid.New(), RequestID: "r2", CorrelationID: "c2", AgentID: &agentID, WorkspaceID: &wsID, Method: "session/close", TransportOutcome: "succeeded", Outcome: OutcomeSucceeded, DurationMs: 300, StartedAt: now},
		// Successful tool call
		{ID: uuid.New(), RequestID: "r3", CorrelationID: "c3", AgentID: &agentID, WorkspaceID: &wsID, Method: "tools/call", ToolName: "referenzo_get_node", TransportOutcome: "succeeded", Outcome: OutcomeSucceeded, DurationMs: 20, StartedAt: now},
		// Tool execution error (transport succeeded)
		{ID: uuid.New(), RequestID: "r4", CorrelationID: "c4", AgentID: &agentID, WorkspaceID: &wsID, Method: "tools/call", ToolName: "referenzo_get_node", TransportOutcome: "succeeded", Outcome: OutcomeFailed, ErrorCode: "NOT_FOUND", DurationMs: 10, StartedAt: now},
		// Tool authorization rejection (transport succeeded)
		{ID: uuid.New(), RequestID: "r5", CorrelationID: "c5", AgentID: &agentID, WorkspaceID: &wsID, Method: "tools/call", ToolName: "referenzo_get_node", TransportOutcome: "succeeded", Outcome: OutcomeRejected, ErrorCode: "PERMISSION_DENIED", DurationMs: 10, StartedAt: now},
		// Protocol/transport error
		{ID: uuid.New(), RequestID: "r6", CorrelationID: "c6", AgentID: &agentID, WorkspaceID: &wsID, Method: "tools/call", ToolName: "referenzo_list_nodes", TransportOutcome: "failed", Outcome: OutcomeFailed, ErrorCode: "TOOL_ERROR", DurationMs: 40, StartedAt: now},
		// Cancelled invocation
		{ID: uuid.New(), RequestID: "r7", CorrelationID: "c7", AgentID: &agentID, WorkspaceID: &wsID, Method: "tools/call", ToolName: "referenzo_list_nodes", TransportOutcome: "cancelled", Outcome: OutcomeCancelled, ErrorCode: "CANCELLED", DurationMs: 20, StartedAt: now},
	}
	if err := db.Create(&events).Error; err != nil {
		t.Fatalf("seed events: %v", err)
	}

	agentSummary, err := repo.GetAgentSummary(ctx, wsID, agentID)
	if err != nil {
		t.Fatalf("GetAgentSummary: %v", err)
	}
	if agentSummary.TotalRequests != 5 {
		t.Fatalf("expected TotalRequests=5 (excluding lifecycle), got %d", agentSummary.TotalRequests)
	}
	if agentSummary.SucceededRequests != 1 || agentSummary.FailedRequests != 2 || agentSummary.RejectedRequests != 1 || agentSummary.CancelledRequests != 1 {
		t.Fatalf("unexpected outcome breakdown: %+v", agentSummary)
	}
	if agentSummary.AvgDurationMs != 20 {
		t.Fatalf("expected AvgDurationMs=20 (excluding lifecycle), got %v", agentSummary.AvgDurationMs)
	}

	wsSummary, err := repo.GetObservatorySummary(ctx, wsID, now.Add(-time.Hour), nil)
	if err != nil {
		t.Fatalf("GetObservatorySummary: %v", err)
	}
	if wsSummary.TotalRequests24h != 5 || wsSummary.ErrorCount24h != 3 {
		t.Fatalf("expected TotalRequests24h=5 ErrorCount24h=3, got %+v", wsSummary)
	}
	if wsSummary.ConnectionMetricsScope != "workspace" {
		t.Fatalf("expected connection_metrics_scope=workspace, got %q", wsSummary.ConnectionMetricsScope)
	}
	var getNodeStats *ToolUsageDTO
	for i := range wsSummary.TopTools {
		if wsSummary.TopTools[i].ToolName == "referenzo_get_node" {
			getNodeStats = &wsSummary.TopTools[i]
		}
	}
	if getNodeStats == nil || getNodeStats.Count != 3 || getNodeStats.Errors != 2 {
		t.Fatalf("expected referenzo_get_node count=3 errors=2, got %+v (all=%+v)", getNodeStats, wsSummary.TopTools)
	}
}
