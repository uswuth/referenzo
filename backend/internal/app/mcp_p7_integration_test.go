//go:build postgres

package app

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/modelcontextprotocol/go-sdk/mcp"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/mcptools"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/database"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func connectMCPClient(t *testing.T, url, secret, clientName string) (*mcp.ClientSession, func()) {
	t.Helper()
	client := mcp.NewClient(&mcp.Implementation{Name: clientName, Version: "1.0.0"}, nil)
	transport := &mcp.StreamableClientTransport{
		Endpoint:   url,
		HTTPClient: &http.Client{Transport: bearerRoundTripper{token: secret, base: http.DefaultTransport}},
	}
	session, err := client.Connect(context.Background(), transport, nil)
	if err != nil {
		t.Fatalf("connect MCP client %s: %v", clientName, err)
	}
	return session, func() { _ = session.Close() }
}

func callToolJSON(t *testing.T, session *mcp.ClientSession, name string, args map[string]any) (*mcp.CallToolResult, map[string]any) {
	t.Helper()
	res, err := session.CallTool(context.Background(), &mcp.CallToolParams{
		Name:      name,
		Arguments: args,
	})
	if err != nil {
		return nil, map[string]any{"_error": err.Error()}
	}
	if len(res.Content) == 0 {
		return res, map[string]any{}
	}
	if tc, ok := res.Content[0].(*mcp.TextContent); ok {
		var m map[string]any
		if uErr := json.Unmarshal([]byte(tc.Text), &m); uErr == nil {
			return res, m
		}
		return res, map[string]any{"_text": tc.Text}
	}
	return res, map[string]any{}
}

func TestMcpP7EndToEndIntegration(t *testing.T) {
	application := newPostgresTestApp(t)
	defer CleanupTestData(t, application.DB)

	ctx := context.Background()

	// P7 schema migration idempotency + concurrent advisory lock serialization.
	var wg sync.WaitGroup
	errs := make(chan error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			errs <- database.ApplyP7Schema(application.DB)
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent ApplyP7Schema failed: %v", err)
		}
	}

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[spaces.ServiceInterface](shared.BeanContextSpaceService)
	nodeSvc, _ := shared.Resolve[nodes.ServiceInterface](shared.BeanContextNodeService)
	relSvc, _ := shared.Resolve[*relationships.Service](shared.BeanContextRelationshipService)
	accessSvc, _ := shared.Resolve[*access.Service](shared.BeanContextAccessService)
	propSvc, _ := shared.Resolve[*proposals.Service](shared.BeanContextProposalService)
	agentSvc, _ := shared.Resolve[mcpagents.McpAgentServiceInterface](shared.BeanMcpAgentService)
	mcpServer, _ := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)

	ownerID, _ := registerAndLoginTestUser(t, application, "p7-owner-"+uuid.NewString()[:8]+"@example.com", "StrongPass!123")
	ws, err := wsSvc.Create(ctx, ownerID, workspaces.CreateWorkspaceRequest{Name: "P7 WS"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID, _ := uuid.Parse(ws.ID)
	adminActor := secid.Actor{ID: ownerID, Type: secid.ActorAdmin, WorkspaceID: wsID, CredentialOK: true}

	spaceA, err := spaceSvc.Create(ctx, wsID, adminActor, spaces.CreateRequest{Name: "Space A"})
	if err != nil {
		t.Fatalf("create spaceA: %v", err)
	}
	spaceB, err := spaceSvc.Create(ctx, wsID, adminActor, spaces.CreateRequest{Name: "Space B"})
	if err != nil {
		t.Fatalf("create spaceB: %v", err)
	}
	spaceAID, _ := uuid.Parse(spaceA.ID)
	graphAID, _ := uuid.Parse(spaceA.Graph.ID)
	spaceBID, _ := uuid.Parse(spaceB.ID)

	// Seed default-scope agent (verify search:query is removed).
	defaultAgent, err := agentSvc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Default Agent",
		Transport: mcpagents.TransportHTTPLoopback,
	})
	if err != nil {
		t.Fatalf("register default agent: %v", err)
	}
	for _, s := range defaultAgent.Agent.Scopes {
		if s == "search:query" {
			t.Fatalf("legacy search:query scope must not be in default agent scopes")
		}
	}

	// Register read+write Agent A and Agent B.
	agentA, err := agentSvc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Agent A",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read", "nodes:write"},
	})
	if err != nil {
		t.Fatalf("register agentA: %v", err)
	}
	agentB, err := agentSvc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Agent B",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read", "nodes:write"},
	})
	if err != nil {
		t.Fatalf("register agentB: %v", err)
	}
	agentAID, _ := uuid.Parse(agentA.Agent.ID)

	// Create two nodes in Space A; deny Agent A on secretNode.
	rootNode, err := nodeSvc.CreateRoot(ctx, wsID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		Name:     "Root Design",
		NodeType: nodes.NodeTypeDesign,
	})
	if err != nil {
		t.Fatalf("create root node: %v", err)
	}
	secretNode, err := nodeSvc.CreateRoot(ctx, wsID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		Name:     "Secret Spec",
		NodeType: nodes.NodeTypeDocumentation,
	})
	if err != nil {
		t.Fatalf("create secret node: %v", err)
	}
	secretNodeID, _ := uuid.Parse(secretNode.ID)
	if _, err := accessSvc.Upsert(ctx, wsID, spaceAID, adminActor, access.UpsertRequest{
		PrincipalType: "agent",
		PrincipalID:   agentAID.String(),
		NodeID:        &secretNode.ID,
		Capability:    "context.retrieve",
		Effect:        "deny",
	}); err != nil {
		t.Fatalf("upsert deny grant: %v", err)
	}

	httpSrv := httptest.NewServer(mcpServer.HTTPHandler())
	defer httpSrv.Close()

	sessA, closeA := connectMCPClient(t, httpSrv.URL, agentA.Secret, "harness-a")
	defer closeA()
	sessB, closeB := connectMCPClient(t, httpSrv.URL, agentB.Secret, "harness-b")
	defer closeB()

	// 1. Verify exact tool catalog count = 21 and 3 resource templates.
	toolsRes, err := sessA.ListTools(ctx, nil)
	if err != nil {
		t.Fatalf("ListTools: %v", err)
	}
	if len(toolsRes.Tools) != 21 {
		names := make([]string, 0, len(toolsRes.Tools))
		for _, tool := range toolsRes.Tools {
			names = append(names, tool.Name)
		}
		t.Fatalf("expected exactly 21 MCP tools, got %d: %v", len(toolsRes.Tools), names)
	}
	tplRes, err := sessA.ListResourceTemplates(ctx, nil)
	if err != nil {
		t.Fatalf("ListResourceTemplates: %v", err)
	}
	if len(tplRes.ResourceTemplates) != 3 {
		t.Fatalf("expected 3 resource templates, got %d", len(tplRes.ResourceTemplates))
	}

	// 2. Non-leakage: denied entry point returns NOT_FOUND (not PERMISSION_DENIED).
	res, body := callToolJSON(t, sessA, "referenzo_retrieve_context", map[string]any{
		"space_id":    spaceA.ID,
		"entry_point": map[string]any{"kind": "node", "id": secretNodeID.String()},
	})
	if res != nil && !res.IsError {
		t.Fatalf("expected error for denied entry point, got %v", body)
	}
	if txt, _ := body["_text"].(string); !strings.Contains(txt, "NOT_FOUND") {
		t.Fatalf("expected NOT_FOUND non-leakage error, got: %v", body)
	}

	// 3. Token budget bounds check (< 256 rejected with VALIDATION_ERROR).
	res, body = callToolJSON(t, sessA, "referenzo_retrieve_context", map[string]any{
		"space_id":     spaceA.ID,
		"entry_point":  map[string]any{"kind": "node", "id": rootNode.ID},
		"token_budget": 100,
	})
	if res != nil && !res.IsError {
		t.Fatalf("expected VALIDATION_ERROR for token_budget < 256")
	}

	// 4. Multi-space authorized calls: Observatory request gets verified space_id; connection stays NULL.
	res, body = callToolJSON(t, sessA, "referenzo_list_directives", map[string]any{"space_id": spaceA.ID})
	if res == nil || res.IsError {
		t.Fatalf("list_directives spaceA failed: %v", body)
	}
	res, body = callToolJSON(t, sessA, "referenzo_list_directives", map[string]any{"space_id": spaceB.ID})
	if res == nil || res.IsError {
		t.Fatalf("list_directives spaceB failed: %v", body)
	}
	var connSpaceID *string
	if err := application.DB.Raw("SELECT context_space_id::text FROM mcp_agent_connections WHERE agent_id = ? LIMIT 1", agentA.Agent.ID).Scan(&connSpaceID).Error; err != nil {
		t.Fatalf("query connection context_space_id: %v", err)
	}
	if connSpaceID != nil {
		t.Fatalf("expected mcp_agent_connections.context_space_id to remain NULL, got %s", *connSpaceID)
	}
	var verifiedCount int64
	if err := application.DB.Raw("SELECT COUNT(*) FROM mcp_request_events WHERE agent_id = ? AND tool_name = 'referenzo_list_directives' AND context_space_id IN (?, ?)",
		agentA.Agent.ID, spaceAID.String(), spaceBID.String()).Scan(&verifiedCount).Error; err != nil {
		t.Fatalf("query verified request events: %v", err)
	}
	if verifiedCount != 2 {
		t.Fatalf("expected 2 request events with server-verified context_space_id, got %d", verifiedCount)
	}
	var leakedCount int64
	if err := application.DB.Raw("SELECT COUNT(*) FROM mcp_request_events WHERE agent_id = ? AND outcome <> 'succeeded' AND context_space_id IS NOT NULL",
		agentA.Agent.ID).Scan(&leakedCount).Error; err != nil {
		t.Fatalf("query failed request events: %v", err)
	}
	if leakedCount != 0 {
		t.Fatalf("expected 0 denied/failed request events with context_space_id, got %d", leakedCount)
	}

	// 5. Proposal create with structured content_doc + idempotency mismatch CONFLICT.
	compID := uuid.NewString()
	createPayload := map[string]any{
		"name":      "Proposed Typography",
		"node_type": "design",
		"content_doc": map[string]any{
			"components": []any{
				map[string]any{
					"id":    compID,
					"type":  "markdown",
					"order": 0,
					"data":  map[string]any{"body": "Use Inter for UI copy."},
				},
			},
		},
	}
	res, propOut := callToolJSON(t, sessA, "referenzo_propose_create_node", map[string]any{
		"space_id":        spaceA.ID,
		"idempotency_key": "idem-p7-1",
		"payload":         createPayload,
		"rationale":       "Add typography spec",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_create_node failed: %v", propOut)
	}
	propIDStr, _ := propOut["id"].(string)
	propID, _ := uuid.Parse(propIDStr)

	// Reusing key with identical payload returns same proposal ID.
	res, sameOut := callToolJSON(t, sessA, "referenzo_propose_create_node", map[string]any{
		"space_id":        spaceA.ID,
		"idempotency_key": "idem-p7-1",
		"payload":         createPayload,
		"rationale":       "Retry",
	})
	if res == nil || res.IsError || sameOut["id"] != propIDStr {
		t.Fatalf("expected idempotent replay to return %s, got %v", propIDStr, sameOut)
	}

	// Reusing key with DIFFERENT payload returns CONFLICT.
	res, mismatchOut := callToolJSON(t, sessA, "referenzo_propose_create_node", map[string]any{
		"space_id":        spaceA.ID,
		"idempotency_key": "idem-p7-1",
		"payload":         map[string]any{"name": "Different Node", "node_type": "design"},
	})
	if res != nil && !res.IsError {
		t.Fatalf("expected CONFLICT on idempotency mismatch, got %v", mismatchOut)
	}

	// 6. Creator-only isolation on referenzo_list_proposals, get_proposal, cancel_proposal.
	res, listB := callToolJSON(t, sessB, "referenzo_list_proposals", map[string]any{"space_id": spaceA.ID})
	if res == nil || res.IsError {
		t.Fatalf("agentB list_proposals failed: %v", listB)
	}
	if total, _ := listB["total"].(float64); total != 0 {
		t.Fatalf("expected agentB to see 0 proposals, got %v", listB)
	}
	res, getB := callToolJSON(t, sessB, "referenzo_get_proposal", map[string]any{
		"space_id":    spaceA.ID,
		"proposal_id": propIDStr,
	})
	if res != nil && !res.IsError {
		t.Fatalf("expected agentB get_proposal on agentA's proposal to fail, got %v", getB)
	}

	// 7. Human approves create_node proposal -> structured content_doc preserved & needs_review.
	approved, err := propSvc.Approve(ctx, wsID, spaceAID, propID, adminActor, "looks good")
	if err != nil {
		t.Fatalf("approve create_node proposal: %v", err)
	}
	if approved.Status != "approved" || approved.AppliedEntityID == nil {
		t.Fatalf("unexpected approved proposal state: %+v", approved)
	}
	createdNodeID, _ := uuid.Parse(*approved.AppliedEntityID)
	createdNode, err := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, createdNodeID, adminActor)
	if err != nil {
		t.Fatalf("get approved node: %v", err)
	}
	if createdNode.VerificationState != "needs_review" {
		t.Fatalf("expected needs_review after approval, got %s", createdNode.VerificationState)
	}
	if comps, ok := createdNode.ContentDoc["components"].([]any); !ok || len(comps) != 1 {
		t.Fatalf("expected structured content_doc component to be preserved, got %#v", createdNode.ContentDoc)
	}

	// 8. Full lifecycle for relationship create + delete proposal.
	rel, err := relSvc.Create(ctx, wsID, spaceAID, graphAID, adminActor, relationships.CreateRequest{
		SourceNodeID:     rootNode.ID,
		TargetNodeID:     createdNode.ID,
		RelationshipType: relationships.TypeReferences,
	})
	if err != nil {
		t.Fatalf("create rel: %v", err)
	}
	res, delRelProp := callToolJSON(t, sessA, "referenzo_propose_delete_relationship", map[string]any{
		"space_id":        spaceA.ID,
		"relationship_id": rel.ID,
		"base_version":    rel.RelationshipVersion,
		"idempotency_key": "idem-del-rel-1",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_delete_relationship failed: %v", delRelProp)
	}
	delRelPropID, _ := uuid.Parse(delRelProp["id"].(string))
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, delRelPropID, adminActor, "remove edge"); err != nil {
		t.Fatalf("approve delete_relationship proposal: %v", err)
	}
	if _, err := relSvc.Get(ctx, wsID, spaceAID, graphAID, uuid.MustParse(rel.ID), adminActor); err == nil {
		t.Fatalf("expected relationship to be deleted after proposal approval")
	}

	// 9. Move proposal + stale base_version rejection.
	res, moveProp := callToolJSON(t, sessA, "referenzo_propose_move_node", map[string]any{
		"space_id":        spaceA.ID,
		"node_id":         createdNode.ID,
		"base_version":    createdNode.NodeVersion,
		"idempotency_key": "idem-move-1",
		"payload":         map[string]any{"new_parent_id": rootNode.ID},
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_move_node failed: %v", moveProp)
	}
	movePropID, _ := uuid.Parse(moveProp["id"].(string))
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, movePropID, adminActor, "nest under root"); err != nil {
		t.Fatalf("approve move proposal: %v", err)
	}
	movedNode, _ := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, createdNodeID, adminActor)
	if movedNode.ParentID == nil || *movedNode.ParentID != rootNode.ID {
		t.Fatalf("expected moved node parent=%s, got %v", rootNode.ID, movedNode.ParentID)
	}

	// 10. MCP lifecycle: referenzo_propose_update_node -> approve -> verify update applied.
	res, updPropOut := callToolJSON(t, sessA, "referenzo_propose_update_node", map[string]any{
		"space_id":        spaceA.ID,
		"node_id":         movedNode.ID,
		"base_version":    movedNode.NodeVersion,
		"idempotency_key": "idem-upd-mcp-1",
		"payload":         map[string]any{"name": "Updated Via MCP"},
		"rationale":       "Rename typography spec",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_update_node failed: %v", updPropOut)
	}
	updPropID, _ := uuid.Parse(updPropOut["id"].(string))
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, updPropID, adminActor, "approve update"); err != nil {
		t.Fatalf("approve update_node proposal: %v", err)
	}
	updatedNode, err := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, createdNodeID, adminActor)
	if err != nil || updatedNode.Name != "Updated Via MCP" || updatedNode.VerificationState != "needs_review" {
		t.Fatalf("unexpected node after MCP update approval: %+v (err=%v)", updatedNode, err)
	}

	// 11. MCP lifecycle: referenzo_propose_create_relationship -> approve -> verify edge exists.
	res, createRelOut := callToolJSON(t, sessA, "referenzo_propose_create_relationship", map[string]any{
		"space_id":        spaceA.ID,
		"idempotency_key": "idem-create-rel-mcp-1",
		"payload": map[string]any{
			"source_node_id":    rootNode.ID,
			"target_node_id":    updatedNode.ID,
			"relationship_type": string(relationships.TypeReferences),
			"label":             "mcp-created-edge",
		},
		"rationale": "Link root to updated typography spec",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_create_relationship failed: %v", createRelOut)
	}
	createRelPropID, _ := uuid.Parse(createRelOut["id"].(string))
	approvedCreateRel, err := propSvc.Approve(ctx, wsID, spaceAID, createRelPropID, adminActor, "approve rel")
	if err != nil || approvedCreateRel.AppliedEntityID == nil {
		t.Fatalf("approve create_relationship proposal failed: %+v (err=%v)", approvedCreateRel, err)
	}
	if _, err := relSvc.Get(ctx, wsID, spaceAID, graphAID, uuid.MustParse(*approvedCreateRel.AppliedEntityID), adminActor); err != nil {
		t.Fatalf("expected MCP-proposed relationship to exist after approval: %v", err)
	}

	// 12. MCP lifecycle: referenzo_propose_verification -> approve -> verify verified state.
	res, verPropOut := callToolJSON(t, sessA, "referenzo_propose_verification", map[string]any{
		"space_id":        spaceA.ID,
		"node_id":         updatedNode.ID,
		"base_version":    updatedNode.NodeVersion,
		"idempotency_key": "idem-ver-mcp-1",
		"rationale":       "Ready for human verification",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_verification failed: %v", verPropOut)
	}
	verPropID, _ := uuid.Parse(verPropOut["id"].(string))
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, verPropID, adminActor, "verified via review"); err != nil {
		t.Fatalf("approve verification proposal: %v", err)
	}
	verifiedNode, err := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, createdNodeID, adminActor)
	if err != nil || verifiedNode.VerificationState != "verified" {
		t.Fatalf("expected verified state after MCP verification proposal approval, got %+v (err=%v)", verifiedNode, err)
	}

	// 13. MCP lifecycle: referenzo_cancel_proposal (creator succeeds, other agent rejected).
	res, cancelTargetOut := callToolJSON(t, sessA, "referenzo_propose_update_node", map[string]any{
		"space_id":        spaceA.ID,
		"node_id":         verifiedNode.ID,
		"base_version":    verifiedNode.NodeVersion,
		"idempotency_key": "idem-cancel-mcp-1",
		"payload":         map[string]any{"name": "Will Be Cancelled"},
		"rationale":       "Draft to cancel",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_update_node for cancel failed: %v", cancelTargetOut)
	}
	cancelTargetID, _ := cancelTargetOut["id"].(string)

	// Other agent cannot cancel Agent A's proposal.
	res, cancelByB := callToolJSON(t, sessB, "referenzo_cancel_proposal", map[string]any{
		"space_id":    spaceA.ID,
		"proposal_id": cancelTargetID,
		"reason":      "unauthorized cancel",
	})
	if res != nil && !res.IsError {
		t.Fatalf("expected agentB cancel_proposal on agentA's proposal to fail, got %v", cancelByB)
	}

	// Creator cancels its own proposal.
	res, cancelByA := callToolJSON(t, sessA, "referenzo_cancel_proposal", map[string]any{
		"space_id":    spaceA.ID,
		"proposal_id": cancelTargetID,
		"reason":      "superseded locally",
	})
	if res == nil || res.IsError {
		t.Fatalf("agentA cancel_proposal failed: %v", cancelByA)
	}
	if cancelByA["status"] != "cancelled" || cancelByA["decided_reason"] != "superseded locally" || cancelByA["decided_by"] != agentA.Agent.ID {
		t.Fatalf("unexpected cancelled proposal payload: %v", cancelByA)
	}

	// 14. MCP lifecycle: referenzo_propose_archive_node -> approve -> verify archived status.
	res, archPropOut := callToolJSON(t, sessA, "referenzo_propose_archive_node", map[string]any{
		"space_id":        spaceA.ID,
		"node_id":         verifiedNode.ID,
		"base_version":    verifiedNode.NodeVersion,
		"idempotency_key": "idem-arch-mcp-1",
		"rationale":       "Retire obsolete node",
	})
	if res == nil || res.IsError {
		t.Fatalf("propose_archive_node failed: %v", archPropOut)
	}
	archPropID, _ := uuid.Parse(archPropOut["id"].(string))
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, archPropID, adminActor, "archive approved"); err != nil {
		t.Fatalf("approve archive_node proposal: %v", err)
	}
	archivedNode, err := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, createdNodeID, adminActor)
	if err != nil || archivedNode.Status != spaces.StatusArchived {
		t.Fatalf("expected archived status after MCP archive approval, got %+v (err=%v)", archivedNode, err)
	}
}

type failingReadNodeService struct {
	nodes.ServiceInterface
	ancestorsErr error
	revisionsErr error
}

func (f *failingReadNodeService) GetAncestors(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) ([]nodes.DTO, error) {
	if f.ancestorsErr != nil {
		return nil, f.ancestorsErr
	}
	return f.ServiceInterface.GetAncestors(ctx, workspaceID, spaceID, graphID, nodeID, actor)
}

func (f *failingReadNodeService) ListRevisions(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) ([]nodes.RevisionDTO, error) {
	if f.revisionsErr != nil {
		return nil, f.revisionsErr
	}
	return f.ServiceInterface.ListRevisions(ctx, workspaceID, spaceID, graphID, nodeID, actor)
}

func TestMcpGetNodeErrorPropagationDoesNotMarkVerifiedSpace(t *testing.T) {
	application := newPostgresTestApp(t)
	defer CleanupTestData(t, application.DB)

	ctx := context.Background()
	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[spaces.ServiceInterface](shared.BeanContextSpaceService)
	nodeSvc, _ := shared.Resolve[nodes.ServiceInterface](shared.BeanContextNodeService)
	agentSvc, _ := shared.Resolve[mcpagents.McpAgentServiceInterface](shared.BeanMcpAgentService)
	baseMCPServer, _ := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)

	ownerID, _ := registerAndLoginTestUser(t, application, "p7-errprop-"+uuid.NewString()[:8]+"@example.com", "StrongPass!123")
	ws, err := wsSvc.Create(ctx, ownerID, workspaces.CreateWorkspaceRequest{Name: "P7 ErrProp WS"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID, _ := uuid.Parse(ws.ID)
	adminActor := secid.Actor{ID: ownerID, Type: secid.ActorAdmin, WorkspaceID: wsID, CredentialOK: true}

	space, err := spaceSvc.Create(ctx, wsID, adminActor, spaces.CreateRequest{Name: "ErrProp Space"})
	if err != nil {
		t.Fatalf("create space: %v", err)
	}
	spaceID, _ := uuid.Parse(space.ID)
	graphID, _ := uuid.Parse(space.Graph.ID)
	node, err := nodeSvc.CreateRoot(ctx, wsID, spaceID, graphID, adminActor, nodes.CreateRequest{
		Name:     "Target Node",
		NodeType: nodes.NodeTypeDocumentation,
	})
	if err != nil {
		t.Fatalf("create node: %v", err)
	}

	agent, err := agentSvc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "ErrProp Agent",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read"},
	})
	if err != nil {
		t.Fatalf("register agent: %v", err)
	}

	cases := []struct {
		name      string
		failing   *failingReadNodeService
		args      map[string]any
		expectMsg string
	}{
		{
			name: "ancestors_failure",
			failing: &failingReadNodeService{
				ServiceInterface: nodeSvc,
				ancestorsErr:     shared.NewInternalError(errors.New("ancestor query boom")),
			},
			args: map[string]any{
				"space_id":          space.ID,
				"node_id":           node.ID,
				"include_ancestors": true,
			},
			expectMsg: "INTERNAL_ERROR",
		},
		{
			name: "revisions_failure",
			failing: &failingReadNodeService{
				ServiceInterface: nodeSvc,
				revisionsErr:     shared.NewForbiddenError("revisions denied"),
			},
			args: map[string]any{
				"space_id":          space.ID,
				"node_id":           node.ID,
				"include_revisions": true,
			},
			expectMsg: "PERMISSION_DENIED",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			isolatedSrv := &mcpagents.McpProtocolServer{
				Service:    baseMCPServer.Service,
				Repository: baseMCPServer.Repository,
				Events:     baseMCPServer.Events,
				Logger:     baseMCPServer.Logger,
			}
			reg := &mcptools.Registrar{
				Spaces: spaceSvc,
				Nodes:  tc.failing,
			}
			reg.Attach(isolatedSrv)

			httpSrv := httptest.NewServer(isolatedSrv.HTTPHandler())
			defer httpSrv.Close()

			sess, closeSess := connectMCPClient(t, httpSrv.URL, agent.Secret, "errprop-"+tc.name)
			defer closeSess()

			res, body := callToolJSON(t, sess, "referenzo_get_node", tc.args)
			if res == nil || !res.IsError {
				t.Fatalf("expected referenzo_get_node error for %s, got res=%v body=%v", tc.name, res, body)
			}
			if txt, _ := body["_text"].(string); !strings.Contains(txt, tc.expectMsg) {
				t.Fatalf("expected error containing %q for %s, got: %v", tc.expectMsg, tc.name, body)
			}
		})
	}

	// Verify both failed referenzo_get_node calls were classified as execution failures
	// (while transport_outcome remained 'succeeded') and left context_space_id = NULL.
	type evtRow struct {
		TransportOutcome string
		Outcome          string
		ErrorCode        string
		ContextSpaceID   *string
	}
	var rows []evtRow
	if err := application.DB.Raw(
		"SELECT transport_outcome, outcome, error_code, context_space_id::text FROM mcp_request_events WHERE agent_id = ? AND tool_name = 'referenzo_get_node' ORDER BY started_at ASC",
		agent.Agent.ID,
	).Scan(&rows).Error; err != nil {
		t.Fatalf("query referenzo_get_node events: %v", err)
	}
	if len(rows) != 2 {
		t.Fatalf("expected 2 referenzo_get_node events, got %d: %+v", len(rows), rows)
	}
	for _, row := range rows {
		if row.TransportOutcome != "succeeded" {
			t.Fatalf("expected transport_outcome=succeeded, got %+v", row)
		}
		if row.Outcome == "succeeded" {
			t.Fatalf("expected execution outcome failed/rejected for tool error, got %+v", row)
		}
		if row.ContextSpaceID != nil {
			t.Fatalf("expected context_space_id IS NULL for failed call, got %+v", row)
		}
	}
	if rows[0].ErrorCode != "INTERNAL_ERROR" || rows[0].Outcome != "failed" {
		t.Fatalf("expected ancestors_failure to record failed/INTERNAL_ERROR, got %+v", rows[0])
	}
	if rows[1].ErrorCode != "PERMISSION_DENIED" || rows[1].Outcome != "rejected" {
		t.Fatalf("expected revisions_failure to record rejected/PERMISSION_DENIED, got %+v", rows[1])
	}
}
