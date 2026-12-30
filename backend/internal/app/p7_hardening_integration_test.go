//go:build postgres

package app

import (
	"context"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/modules/workspaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestP7HardeningAuthorizationProvenanceAndConcurrency(t *testing.T) {
	application := newPostgresTestApp(t)
	defer CleanupTestData(t, application.DB)

	ctx := context.Background()

	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[spaces.ServiceInterface](shared.BeanContextSpaceService)
	dirSvc, _ := shared.Resolve[*directives.Service](shared.BeanContextDirectiveService)
	nodeSvc, _ := shared.Resolve[nodes.ServiceInterface](shared.BeanContextNodeService)
	relSvc, _ := shared.Resolve[*relationships.Service](shared.BeanContextRelationshipService)
	accessSvc, _ := shared.Resolve[*access.Service](shared.BeanContextAccessService)
	propSvc, _ := shared.Resolve[*proposals.Service](shared.BeanContextProposalService)
	propRepo, _ := shared.Resolve[*proposals.Repository](shared.BeanContextProposalRepository)
	agentSvc, _ := shared.Resolve[mcpagents.McpAgentServiceInterface](shared.BeanMcpAgentService)
	mcpServer, _ := shared.Resolve[*mcpagents.McpProtocolServer](shared.BeanMcpProtocolServer)

	ownerID, _ := registerAndLoginTestUser(t, application, "p7h-owner-"+uuid.NewString()[:8]+"@example.com", "StrongPass!123")
	collabID, _ := registerAndLoginTestUser(t, application, "p7h-collab-"+uuid.NewString()[:8]+"@example.com", "StrongPass!123")

	ws, err := wsSvc.Create(ctx, ownerID, workspaces.CreateWorkspaceRequest{Name: "P7 Hardening WS"})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID, _ := uuid.Parse(ws.ID)
	adminActor := secid.Actor{ID: ownerID, Type: secid.ActorAdmin, WorkspaceID: wsID, CredentialOK: true}
	collabActor := secid.Actor{
		ID:           collabID,
		Type:         secid.ActorCollaborator,
		WorkspaceID:  wsID,
		CredentialOK: true,
		Capabilities: secauthz.DefaultCollaboratorCapabilities(),
	}

	spaceA, err := spaceSvc.Create(ctx, wsID, adminActor, spaces.CreateRequest{Name: "Hardening Space A"})
	if err != nil {
		t.Fatalf("create spaceA: %v", err)
	}
	spaceB, err := spaceSvc.Create(ctx, wsID, adminActor, spaces.CreateRequest{Name: "Hardening Space B"})
	if err != nil {
		t.Fatalf("create spaceB: %v", err)
	}
	spaceAID, _ := uuid.Parse(spaceA.ID)
	graphAID, _ := uuid.Parse(spaceA.Graph.ID)
	spaceBID, _ := uuid.Parse(spaceB.ID)
	graphBID, _ := uuid.Parse(spaceB.Graph.ID)

	// Create Directive D and a root node under Space A, plus a global root node.
	dirD, err := dirSvc.Create(ctx, wsID, spaceAID, adminActor, directives.CreateRequest{
		Name: "Restricted Directive",
		Slug: "restricted-dir",
	})
	if err != nil {
		t.Fatalf("create directive: %v", err)
	}
	parentNode, err := nodeSvc.CreateRoot(ctx, wsID, spaceAID, graphAID, adminActor, nodes.CreateRequest{
		Name:     "Protected Parent",
		NodeType: nodes.NodeTypeDesign,
	})
	if err != nil {
		t.Fatalf("create parentNode: %v", err)
	}
	otherNodeB, err := nodeSvc.CreateRoot(ctx, wsID, spaceBID, graphBID, adminActor, nodes.CreateRequest{
		Name:     "Space B Node",
		NodeType: nodes.NodeTypeDocumentation,
	})
	if err != nil {
		t.Fatalf("create otherNodeB: %v", err)
	}

	// Grant collaborator explicit space-level ALLOW on verification.decide,
	// then explicit DENY on Directive D and parentNode (deny must win!).
	if _, err := accessSvc.Upsert(ctx, wsID, spaceAID, adminActor, access.UpsertRequest{
		PrincipalType: "collaborator",
		PrincipalID:   collabID.String(),
		SpaceID:       &spaceA.ID,
		Capability:    string(secauthz.CapVerifDecide),
		Effect:        "allow",
	}); err != nil {
		t.Fatalf("space allow grant: %v", err)
	}
	if _, err := accessSvc.Upsert(ctx, wsID, spaceAID, adminActor, access.UpsertRequest{
		PrincipalType: "collaborator",
		PrincipalID:   collabID.String(),
		DirectiveID:   &dirD.ID,
		Capability:    string(secauthz.CapVerifDecide),
		Effect:        "deny",
	}); err != nil {
		t.Fatalf("directive deny grant: %v", err)
	}
	if _, err := accessSvc.Upsert(ctx, wsID, spaceAID, adminActor, access.UpsertRequest{
		PrincipalType: "collaborator",
		PrincipalID:   collabID.String(),
		NodeID:        &parentNode.ID,
		Capability:    string(secauthz.CapVerifDecide),
		Effect:        "deny",
	}); err != nil {
		t.Fatalf("node deny grant: %v", err)
	}

	// Register Agent A with read + write scopes.
	agentA, err := agentSvc.Register(ctx, wsID, ownerID, mcpagents.CreateAgentRequest{
		Name:      "Hardening Agent A",
		Transport: mcpagents.TransportHTTPLoopback,
		Scopes:    []string{"context:read", "nodes:write"},
	})
	if err != nil {
		t.Fatalf("register agentA: %v", err)
	}
	agentAID, _ := uuid.Parse(agentA.Agent.ID)
	agentActor := secid.Actor{
		ID:           agentAID,
		Type:         secid.ActorAgent,
		WorkspaceID:  wsID,
		CredentialOK: true,
		Capabilities: secauthz.CapabilitiesFromMcpScopes(agentA.Agent.Scopes),
	}

	// 1. P0: node/create approval scope must enforce deny-wins on directive_id and parent_id.
	propDirCreate, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "h-dir-create-1",
		Payload:        map[string]any{"name": "Under Denied Dir", "node_type": "design", "directive_id": dirD.ID},
	})
	if err != nil {
		t.Fatalf("create proposal under dirD: %v", err)
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(propDirCreate.ID), collabActor, "try"); err == nil {
		t.Fatalf("expected collaborator approval for node/create under denied directive to fail")
	}

	propParentCreate, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "h-parent-create-1",
		Payload:        map[string]any{"name": "Under Denied Parent", "node_type": "design", "parent_id": parentNode.ID},
	})
	if err != nil {
		t.Fatalf("create proposal under parentNode: %v", err)
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(propParentCreate.ID), collabActor, "try"); err == nil {
		t.Fatalf("expected collaborator approval for node/create under denied parent to fail")
	}

	// Allowed destination (no directive/parent deny) succeeds for collaborator.
	propAllowedCreate, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "h-allowed-create-1",
		Payload:        map[string]any{"name": "Allowed Global Node", "node_type": "design"},
	})
	if err != nil {
		t.Fatalf("create allowed proposal: %v", err)
	}
	approvedCreate, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(propAllowedCreate.ID), collabActor, "approved")
	if err != nil {
		t.Fatalf("expected collaborator approval for allowed node/create to succeed: %v", err)
	}
	createdNodeID := uuid.MustParse(*approvedCreate.AppliedEntityID)

	// 2. P1: Repository CreateIdempotent rejects nil/empty PayloadHash on new writes,
	// while still matching legacy rows with NULL payload_hash.
	_, err = propRepo.CreateIdempotent(ctx, &proposals.ContextChangeProposal{
		ID:             shared.NewID(),
		WorkspaceID:    wsID,
		ContextSpaceID: spaceAID,
		GraphID:        graphAID,
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "h-missing-hash-1",
		PayloadHash:    nil,
		Payload:        `{"name":"No Hash"}`,
		Status:         "pending",
		ProposedBy:     agentAID,
		ProposedByType: secid.ActorAgent,
	})
	if !errors.Is(err, proposals.ErrMissingPayloadHash) {
		t.Fatalf("expected ErrMissingPayloadHash for nil hash, got %v", err)
	}
	emptyHash := "   "
	_, err = propRepo.CreateIdempotent(ctx, &proposals.ContextChangeProposal{
		ID:             shared.NewID(),
		WorkspaceID:    wsID,
		ContextSpaceID: spaceAID,
		GraphID:        graphAID,
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "h-empty-hash-1",
		PayloadHash:    &emptyHash,
		Payload:        `{"name":"Empty Hash"}`,
		Status:         "pending",
		ProposedBy:     agentAID,
		ProposedByType: secid.ActorAgent,
	})
	if !errors.Is(err, proposals.ErrMissingPayloadHash) {
		t.Fatalf("expected ErrMissingPayloadHash for empty hash, got %v", err)
	}
	// Simulate legacy row with NULL payload_hash and replay with a valid hash.
	legacyID := uuid.MustParse(propAllowedCreate.ID)
	if err := application.DB.Exec("UPDATE context_change_proposals SET payload_hash = NULL WHERE id = ?", legacyID.String()).Error; err != nil {
		t.Fatalf("clear legacy payload_hash: %v", err)
	}
	validHash := "abc123legacyreplay"
	replayed, err := propRepo.CreateIdempotent(ctx, &proposals.ContextChangeProposal{
		ID:             shared.NewID(),
		WorkspaceID:    wsID,
		ContextSpaceID: spaceAID,
		GraphID:        graphAID,
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "h-allowed-create-1",
		PayloadHash:    &validHash,
		Payload:        `{"name":"Allowed Global Node","node_type":"design"}`,
		Status:         "pending",
		ProposedBy:     agentAID,
		ProposedByType: secid.ActorAgent,
	})
	if err != nil || replayed.ID != legacyID {
		t.Fatalf("expected legacy NULL payload_hash replay to return %s, got %v (err=%v)", legacyID, replayed, err)
	}

	// 3. P0: Provenance recorded across update, move, verify, relationship create/delete, and archive.
	createdNode, err := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, createdNodeID, adminActor)
	if err != nil {
		t.Fatalf("get createdNode: %v", err)
	}
	// update
	updProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "node",
		TargetNodeID:   &createdNode.ID,
		Operation:      "update",
		BaseVersion:    &createdNode.NodeVersion,
		IdempotencyKey: "h-upd-1",
		Payload:        map[string]any{"name": "Updated Global Node"},
	})
	if err != nil {
		t.Fatalf("create update prop: %v", err)
	}
	updApproved, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(updProp.ID), adminActor, "upd")
	if err != nil {
		t.Fatalf("approve update prop: %v", err)
	}
	// verify
	verProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "verification",
		TargetNodeID:   &createdNode.ID,
		Operation:      "verify",
		BaseVersion:    updApproved.AppliedVersion,
		IdempotencyKey: "h-ver-1",
		Payload:        map[string]any{},
	})
	if err != nil {
		t.Fatalf("create verify prop: %v", err)
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(verProp.ID), adminActor, "verified"); err != nil {
		t.Fatalf("approve verify prop: %v", err)
	}
	// move
	moveProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "node",
		TargetNodeID:   &createdNode.ID,
		Operation:      "move",
		BaseVersion:    updApproved.AppliedVersion,
		IdempotencyKey: "h-move-1",
		Payload:        map[string]any{"new_parent_id": parentNode.ID},
	})
	if err != nil {
		t.Fatalf("create move prop: %v", err)
	}
	moveApproved, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(moveProp.ID), adminActor, "moved")
	if err != nil {
		t.Fatalf("approve move prop: %v", err)
	}
	// relationship create via proposal
	relCreateProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "relationship",
		Operation:      "create",
		IdempotencyKey: "h-rel-create-1",
		Payload: map[string]any{
			"source_node_id":    parentNode.ID,
			"target_node_id":    createdNode.ID,
			"relationship_type": string(relationships.TypeReferences),
			"label":             "cites-spec",
		},
	})
	if err != nil {
		t.Fatalf("create rel proposal: %v", err)
	}
	relCreatedApproved, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(relCreateProp.ID), adminActor, "rel ok")
	if err != nil {
		t.Fatalf("approve rel create: %v", err)
	}
	relIDStr := *relCreatedApproved.AppliedEntityID
	v1 := int64(1)

	// 4. P1: Relationship pre-validation rejects missing/cross-graph relationships cleanly.
	otherNodeB2, err := nodeSvc.CreateRoot(ctx, wsID, spaceBID, graphBID, adminActor, nodes.CreateRequest{
		Name:     "Space B Node 2",
		NodeType: nodes.NodeTypeDocumentation,
	})
	if err != nil {
		t.Fatalf("create otherNodeB2: %v", err)
	}
	crossRel, err := relSvc.Create(ctx, wsID, spaceBID, graphBID, adminActor, relationships.CreateRequest{
		SourceNodeID:     otherNodeB.ID,
		TargetNodeID:     otherNodeB2.ID,
		RelationshipType: relationships.TypeReferences,
	})
	if err != nil {
		t.Fatalf("create crossRel in spaceB: %v", err)
	}
	if _, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:           "relationship",
		TargetRelationshipID: &crossRel.ID,
		Operation:            "delete",
		BaseVersion:          &v1,
		IdempotencyKey:       "h-rel-cross-graph-1",
		Payload:              map[string]any{},
	}); err == nil {
		t.Fatalf("expected NOT_FOUND for cross-graph target_relationship_id")
	}
	fakeRelID := uuid.NewString()
	if _, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:           "relationship",
		TargetRelationshipID: &fakeRelID,
		Operation:            "delete",
		BaseVersion:          &v1,
		IdempotencyKey:       "h-rel-missing-1",
		Payload:              map[string]any{},
	}); err == nil {
		t.Fatalf("expected NOT_FOUND for missing target_relationship_id")
	}

	// 5. Rollback test: stale base_version on relationship/delete leaves proposal pending,
	// relationship intact, and zero relationship.delete provenance records.
	staleDelProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:           "relationship",
		TargetRelationshipID: &relIDStr,
		Operation:            "delete",
		BaseVersion:          &v1,
		IdempotencyKey:       "h-rel-del-rollback-1",
		Payload:              map[string]any{},
	})
	if err != nil {
		t.Fatalf("create stale rel delete proposal: %v", err)
	}
	if err := application.DB.Exec("UPDATE context_relationships SET relationship_version = 2 WHERE id = ?", relIDStr).Error; err != nil {
		t.Fatalf("bump rel version: %v", err)
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(staleDelProp.ID), adminActor, "should fail"); err == nil {
		t.Fatalf("expected version conflict on stale relationship/delete approval")
	}
	staleReloaded, err := propSvc.Get(ctx, wsID, spaceAID, uuid.MustParse(staleDelProp.ID), adminActor)
	if err != nil || staleReloaded.Status != "pending" {
		t.Fatalf("expected proposal to remain pending after rollback, got %+v (err=%v)", staleReloaded, err)
	}
	if _, err := relSvc.Get(ctx, wsID, spaceAID, graphAID, uuid.MustParse(relIDStr), adminActor); err != nil {
		t.Fatalf("expected relationship to remain intact after rollback: %v", err)
	}
	var badProv int64
	_ = application.DB.Raw("SELECT COUNT(*) FROM context_provenance_records WHERE source_ref = ?", "proposal:"+staleDelProp.ID).Scan(&badProv).Error
	if badProv != 0 {
		t.Fatalf("expected 0 provenance records after rollback, got %d", badProv)
	}

	// Real relationship/delete succeeds and preserves _deleted_snapshot on proposal row.
	v2 := int64(2)
	realDelProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:           "relationship",
		TargetRelationshipID: &relIDStr,
		Operation:            "delete",
		BaseVersion:          &v2,
		IdempotencyKey:       "h-rel-del-ok-1",
		Payload:              map[string]any{},
	})
	if err != nil {
		t.Fatalf("create rel delete proposal: %v", err)
	}
	delApproved, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(realDelProp.ID), adminActor, "delete ok")
	if err != nil {
		t.Fatalf("approve rel delete proposal: %v", err)
	}
	snap, ok := delApproved.Payload["_deleted_snapshot"].(map[string]any)
	if !ok || snap["relationship_id"] != relIDStr || snap["source_node_id"] != parentNode.ID || snap["target_node_id"] != createdNode.ID || snap["label"] != "cites-spec" {
		t.Fatalf("expected complete _deleted_snapshot on approved proposal, got %#v", delApproved.Payload)
	}
	staleAfterDelete, err := propSvc.Get(ctx, wsID, spaceAID, uuid.MustParse(staleDelProp.ID), adminActor)
	if err != nil || staleAfterDelete.Status != "cancelled" {
		t.Fatalf("expected competing pending proposal to be cancelled on delete, got %+v (err=%v)", staleAfterDelete, err)
	}
	expectedCancelReason := "Target relationship deleted by approved proposal " + delApproved.ID
	if staleAfterDelete.DecidedBy == nil || *staleAfterDelete.DecidedBy != adminActor.ID.String() {
		t.Fatalf("expected competing proposal decided_by=%s, got %v", adminActor.ID.String(), staleAfterDelete.DecidedBy)
	}
	if staleAfterDelete.DecidedReason != expectedCancelReason {
		t.Fatalf("expected competing proposal decided_reason=%q, got %q", expectedCancelReason, staleAfterDelete.DecidedReason)
	}
	if staleAfterDelete.DecidedAt == nil {
		t.Fatalf("expected competing proposal decided_at to be set")
	}

	// archive node via proposal
	archProp, err := propSvc.Create(ctx, wsID, spaceAID, agentActor, proposals.CreateRequest{
		TargetKind:     "node",
		TargetNodeID:   &createdNode.ID,
		Operation:      "archive",
		BaseVersion:    moveApproved.AppliedVersion,
		IdempotencyKey: "h-arch-1",
		Payload:        map[string]any{},
	})
	if err != nil {
		t.Fatalf("create archive prop: %v", err)
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(archProp.ID), adminActor, "archive ok"); err != nil {
		t.Fatalf("approve archive prop: %v", err)
	}

	// Verify provenance records exist for all 7 operations.
	expectedOps := map[string]bool{
		"node.create":         false,
		"node.update":         false,
		"verification.verify": false,
		"node.move":           false,
		"relationship.create": false,
		"relationship.delete": false,
		"node.archive":        false,
	}
	var notes []string
	if err := application.DB.Raw("SELECT note FROM context_provenance_records WHERE context_space_id = ?", spaceAID.String()).Scan(&notes).Error; err != nil {
		t.Fatalf("query provenance notes: %v", err)
	}
	for _, raw := range notes {
		var m map[string]any
		if json.Unmarshal([]byte(raw), &m) == nil {
			if op, ok := m["operation"].(string); ok {
				if _, tracked := expectedOps[op]; tracked {
					expectedOps[op] = true
				}
			}
		}
	}
	for op, seen := range expectedOps {
		if !seen {
			t.Fatalf("missing provenance record for operation %q (saw notes=%v)", op, notes)
		}
	}

	// 6. P1: Genuinely concurrent HTTP MCP requests targeting different Context Spaces.
	httpSrv := httptest.NewServer(mcpServer.HTTPHandler())
	defer httpSrv.Close()

	sessA, closeA := connectMCPClient(t, httpSrv.URL, agentA.Secret, "conc-a")
	defer closeA()
	sessB, closeB := connectMCPClient(t, httpSrv.URL, agentA.Secret, "conc-b")
	defer closeB()

	const callsPerSpace = 6
	var wg sync.WaitGroup
	errCh := make(chan error, callsPerSpace*2)
	for i := 0; i < callsPerSpace; i++ {
		wg.Add(2)
		go func() {
			defer wg.Done()
			res, body := callToolJSON(t, sessA, "referenzo_list_directives", map[string]any{"space_id": spaceA.ID})
			if res == nil || res.IsError {
				errCh <- errors.New("spaceA call failed: " + toJSONStr(body))
			}
		}()
		go func() {
			defer wg.Done()
			res, body := callToolJSON(t, sessB, "referenzo_list_directives", map[string]any{"space_id": spaceB.ID})
			if res == nil || res.IsError {
				errCh <- errors.New("spaceB call failed: " + toJSONStr(body))
			}
		}()
	}
	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Fatal(err)
	}

	var countA, countB int64
	_ = application.DB.Raw("SELECT COUNT(*) FROM mcp_request_events WHERE agent_id = ? AND tool_name = 'referenzo_list_directives' AND outcome = 'succeeded' AND context_space_id = ?", agentA.Agent.ID, spaceAID.String()).Scan(&countA).Error
	_ = application.DB.Raw("SELECT COUNT(*) FROM mcp_request_events WHERE agent_id = ? AND tool_name = 'referenzo_list_directives' AND outcome = 'succeeded' AND context_space_id = ?", agentA.Agent.ID, spaceBID.String()).Scan(&countB).Error
	if countA != callsPerSpace || countB != callsPerSpace {
		t.Fatalf("expected %d events for spaceA and %d for spaceB, got A=%d B=%d", callsPerSpace, callsPerSpace, countA, countB)
	}
}

func toJSONStr(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}
