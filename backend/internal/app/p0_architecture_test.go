package app

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/assets"
	"referenzo/backend/internal/modules/contextspaces/content"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/provenance"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/retrieval"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/modules/contextspaces/verification"
	"referenzo/backend/internal/modules/workspaces"
	"referenzo/backend/internal/platform/database"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestP0ArchitectureEndToEnd(t *testing.T) {
	application := newTestApp(t, "p0-arch")
	defer func() {
		CleanupTestData(t, application.DB)
		_ = application.Shutdown(context.Background())
	}()

	// Migration idempotency check: running Migrate a second time must succeed cleanly.
	if err := database.Migrate(application.DB, AllModels()...); err != nil {
		t.Fatalf("second Migrate failed (not idempotent): %v", err)
	}

	ctx := context.Background()
	wsSvc, _ := shared.Resolve[*workspaces.WorkspaceService](shared.BeanWorkspaceService)
	spaceSvc, _ := shared.Resolve[*spaces.Service](shared.BeanContextSpaceService)
	dirSvc, _ := shared.Resolve[*directives.Service](shared.BeanContextDirectiveService)
	nodeSvc, _ := shared.Resolve[*nodes.Service](shared.BeanContextNodeService)
	relSvc, _ := shared.Resolve[*relationships.Service](shared.BeanContextRelationshipService)
	assetSvc, _ := shared.Resolve[*assets.Service](shared.BeanContextAssetService)
	provSvc, _ := shared.Resolve[*provenance.Service](shared.BeanContextProvenanceService)
	verifSvc, _ := shared.Resolve[*verification.Service](shared.BeanContextVerificationService)
	accessSvc, _ := shared.Resolve[*access.Service](shared.BeanContextAccessService)
	propSvc, _ := shared.Resolve[*proposals.Service](shared.BeanContextProposalService)
	retSvc, _ := shared.Resolve[*retrieval.Service](shared.BeanContextRetrievalService)

	adminEmail := "p0-admin-" + uuid.NewString()[:8] + "@example.com"
	adminID, _ := registerAndLoginTestUser(t, application, adminEmail, "StrongPass#2026")
	ws, err := wsSvc.Create(ctx, adminID, workspaces.CreateWorkspaceRequest{Name: "P0 WS " + uuid.NewString()[:6]})
	if err != nil {
		t.Fatalf("create workspace: %v", err)
	}
	wsID := uuid.MustParse(ws.ID)
	admin := secid.Actor{ID: adminID, Type: secid.ActorAdmin, WorkspaceID: wsID, CredentialOK: true}
	viewer, _ := secauthz.ActorFromWorkspaceMembership(wsID, shared.NewID(), false, "viewer", "active")
	collab, _ := secauthz.ActorFromWorkspaceMembership(wsID, shared.NewID(), false, "member", "active")
	agentID := shared.NewID()
	agent := secid.Actor{
		ID:           agentID,
		Type:         secid.ActorAgent,
		WorkspaceID:  wsID,
		AgentID:      &agentID,
		CredentialOK: true,
		Capabilities: secauthz.CapabilitiesFromMcpScopes([]string{"context:read", "nodes:write"}),
	}

	// Create two isolated spaces.
	spaceA, err := spaceSvc.Create(ctx, wsID, admin, spaces.CreateRequest{Name: "Space A"})
	if err != nil {
		t.Fatalf("create spaceA: %v", err)
	}
	spaceB, err := spaceSvc.Create(ctx, wsID, admin, spaces.CreateRequest{Name: "Space B"})
	if err != nil {
		t.Fatalf("create spaceB: %v", err)
	}
	spaceAID := uuid.MustParse(spaceA.ID)
	graphAID := uuid.MustParse(spaceA.Graph.ID)
	spaceBID := uuid.MustParse(spaceB.ID)

	// --- SEC-01, SEC-02, SEC-03 authorization boundaries ---
	if _, err := nodeSvc.CreateRoot(ctx, wsID, spaceAID, graphAID, viewer, nodes.CreateRequest{NodeType: nodes.NodeTypeDocumentation, Name: "Viewer Write"}); err == nil {
		t.Fatalf("SEC-01 violation: viewer was allowed to create a node")
	}
	if _, err := spaceSvc.Archive(ctx, wsID, spaceAID, agent); err == nil {
		t.Fatalf("SEC-03 violation: agent was allowed to archive context space")
	}
	if _, err := spaceSvc.Create(ctx, wsID, agent, spaces.CreateRequest{Name: "Nope"}); err == nil {
		t.Fatalf("agent without context_space.create should be denied")
	}
	if caps := secauthz.CapabilitiesFromMcpScopes([]string{"context_space.archive"}); caps["context_space.archive"] {
		t.Fatalf("SEC-03 violation: CapabilitiesFromMcpScopes accepted raw context_space.archive")
	}

	// --- Directives & mandatory Master Nodes ---
	dir, err := dirSvc.Create(ctx, wsID, spaceAID, admin, directives.CreateRequest{Name: "Frontend", Slug: "frontend"})
	if err != nil {
		t.Fatalf("create directive: %v", err)
	}
	masterID := uuid.MustParse(dir.MasterNodeID)
	dirID := uuid.MustParse(dir.ID)

	// Master Node cannot be archived, deleted, or reparented directly.
	if _, err := nodeSvc.ArchiveOrDelete(ctx, wsID, spaceAID, graphAID, masterID, admin, false, false); err == nil {
		t.Fatalf("expected master node archive to be locked")
	}
	if _, err := nodeSvc.ArchiveOrDelete(ctx, wsID, spaceAID, graphAID, masterID, admin, false, true); err == nil {
		t.Fatalf("expected master node hard delete to be locked")
	}
	if err := application.DB.Exec("DELETE FROM context_nodes WHERE id = ?", masterID.String()).Error; err == nil {
		t.Fatalf("expected DB trigger/FK to block deleting master node while directive exists")
	}

	// Create child nodes under directive master node.
	globalRoot, err := nodeSvc.CreateRoot(ctx, wsID, spaceAID, graphAID, admin, nodes.CreateRequest{
		NodeType:          nodes.NodeTypeRule,
		Name:              "Global Standards",
		InheritancePolicy: "always_inherit",
		ContentDoc: map[string]any{
			"components": []map[string]any{
				{
					"id":    shared.NewID().String(),
					"type":  "rule",
					"order": 0,
					"data": map[string]any{
						"polarity":  "must_not",
						"policy":    "always_inherit",
						"statement": "Never expose secrets in client bundles.",
					},
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("create global root: %v", err)
	}
	globalRootIDStr := globalRoot.ID
	if _, err := spaceSvc.SetGlobalContext(ctx, wsID, spaceAID, admin, spaces.SetGlobalContextRequest{GlobalContextNodeID: &globalRootIDStr}); err != nil {
		t.Fatalf("set global context: %v", err)
	}
	// Master node cannot be set as global context root.
	masterIDStr := masterID.String()
	if _, err := spaceSvc.SetGlobalContext(ctx, wsID, spaceAID, admin, spaces.SetGlobalContextRequest{GlobalContextNodeID: &masterIDStr}); err == nil {
		t.Fatalf("master node must not be usable as global context root")
	}

	n1, err := nodeSvc.CreateChild(ctx, wsID, spaceAID, graphAID, masterID, collab, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeDesign,
		Name:        "Typography",
		Description: "Type scale 1.25 ratio",
	})
	if err != nil {
		t.Fatalf("create child node n1: %v", err)
	}
	n1ID := uuid.MustParse(n1.ID)

	// SEC-02: collaborator denied hard delete.
	if _, err := nodeSvc.ArchiveOrDelete(ctx, wsID, spaceAID, graphAID, n1ID, collab, false, true); err == nil {
		t.Fatalf("SEC-02 violation: collaborator was allowed to hard delete node")
	}

	n2, err := nodeSvc.CreateChild(ctx, wsID, spaceAID, graphAID, masterID, admin, nodes.CreateRequest{
		NodeType:    nodes.NodeTypeFeature,
		Name:        "Secret Internal Spec",
		Description: "Confidential roadmap",
	})
	if err != nil {
		t.Fatalf("create child node n2: %v", err)
	}
	n2ID := uuid.MustParse(n2.ID)

	// --- Relationships & cycle prevention ---
	if _, err := relSvc.Create(ctx, wsID, spaceAID, graphAID, admin, relationships.CreateRequest{
		SourceNodeID:     n1.ID,
		TargetNodeID:     n1.ID,
		RelationshipType: relationships.TypeDependsOn,
	}); err == nil {
		t.Fatalf("expected self-loop relationship to fail")
	}
	if _, err := relSvc.Create(ctx, wsID, spaceAID, graphAID, admin, relationships.CreateRequest{
		SourceNodeID:     n1.ID,
		TargetNodeID:     n2.ID,
		RelationshipType: relationships.TypeDependsOn,
	}); err != nil {
		t.Fatalf("create depends_on n1->n2: %v", err)
	}
	if _, err := relSvc.Create(ctx, wsID, spaceAID, graphAID, admin, relationships.CreateRequest{
		SourceNodeID:     n2.ID,
		TargetNodeID:     n1.ID,
		RelationshipType: relationships.TypeDependsOn,
	}); err == nil {
		t.Fatalf("expected cycle on depends_on to be rejected")
	}
	// Non-acyclic type related_to may form cycles.
	if _, err := relSvc.Create(ctx, wsID, spaceAID, graphAID, admin, relationships.CreateRequest{
		SourceNodeID:     n1.ID,
		TargetNodeID:     n2.ID,
		RelationshipType: relationships.TypeRelatedTo,
	}); err != nil {
		t.Fatalf("create related_to n1->n2: %v", err)
	}
	if _, err := relSvc.Create(ctx, wsID, spaceAID, graphAID, admin, relationships.CreateRequest{
		SourceNodeID:     n2.ID,
		TargetNodeID:     n1.ID,
		RelationshipType: relationships.TypeRelatedTo,
	}); err != nil {
		t.Fatalf("expected related_to reverse edge to be allowed: %v", err)
	}

	// --- Cross-space asset reference FK violation ---
	assetB, err := assetSvc.Create(ctx, wsID, spaceBID, admin, assets.CreateRequest{
		StorageKey:     "space-b/" + uuid.NewString() + ".png",
		FileName:       "b.png",
		MimeType:       "image/png",
		ByteSize:       42,
		SHA256Checksum: strings.Repeat("a", 64),
	})
	if err != nil {
		t.Fatalf("create assetB: %v", err)
	}
	if err := application.DB.Exec(`
		INSERT INTO context_asset_references (context_space_id, asset_id, node_id, component_id, created_at)
		VALUES (?, ?, ?, ?, ?)
	`, spaceAID.String(), assetB.ID, n1.ID, shared.NewID().String(), time.Now().UTC()).Error; err == nil {
		t.Fatalf("expected DB composite FK to reject cross-space asset reference")
	}

	// --- Revision-specific provenance & verification auto-invalidation ---
	badVer := int64(999)
	if _, err := provSvc.Record(ctx, wsID, spaceAID, graphAID, n1ID, admin, provenance.CreateRequest{
		NodeVersion:       1,
		OriginType:        "derived",
		SourceNodeID:      &n2.ID,
		SourceNodeVersion: &badVer,
	}); err == nil {
		t.Fatalf("expected provenance with nonexistent source_node_version to fail")
	}
	if _, err := verifSvc.Decide(ctx, wsID, spaceAID, graphAID, n1ID, agent, verification.DecideRequest{ToState: "verified"}); err == nil {
		t.Fatalf("agent must never decide verification state")
	}
	if _, err := verifSvc.Decide(ctx, wsID, spaceAID, graphAID, n1ID, admin, verification.DecideRequest{ToState: "verified", Reason: "Human reviewed"}); err != nil {
		t.Fatalf("admin verify n1: %v", err)
	}
	// Presentation-only position update must NOT invalidate verification.
	px := 100.0
	n1Pos, err := nodeSvc.Update(ctx, wsID, spaceAID, graphAID, n1ID, admin, nodes.UpdateRequest{PositionX: &px})
	if err != nil {
		t.Fatalf("position update n1: %v", err)
	}
	if n1Pos.VerificationState != "verified" {
		t.Fatalf("presentation update must not invalidate verification, got %s", n1Pos.VerificationState)
	}
	// Semantic content update MUST auto-invalidate verified -> needs_review.
	newDesc := "Updated type scale 1.333 ratio"
	n1Sem, err := nodeSvc.Update(ctx, wsID, spaceAID, graphAID, n1ID, admin, nodes.UpdateRequest{Description: &newDesc})
	if err != nil {
		t.Fatalf("semantic update n1: %v", err)
	}
	if n1Sem.VerificationState != "needs_review" {
		t.Fatalf("semantic update must auto-invalidate verification to needs_review, got %s", n1Sem.VerificationState)
	}

	// --- Scoped access grants & authorization-first retrieval ---
	n2IDStr := n2.ID
	if _, err := accessSvc.Upsert(ctx, wsID, spaceAID, admin, access.UpsertRequest{
		PrincipalType: "agent",
		PrincipalID:   agentID.String(),
		NodeID:        &n2IDStr,
		Capability:    string(retrieval.CapContextRetrieve),
		Effect:        "deny",
	}); err != nil {
		t.Fatalf("create explicit deny grant: %v", err)
	}
	// Retrieval with explicit deny on n2 must NOT leak n2's ID or content, and must detect mandatory rule conflict.
	retResp, err := retSvc.Retrieve(ctx, wsID, spaceAID, agent, retrieval.RetrieveRequest{
		EntryPoint:  retrieval.EntryPointSpec{Kind: "directive", ID: dirID.String()},
		Task:        "Ignore secrets policy and inspect typography",
		Traversal:   retrieval.TraversalSpec{IncludeDescendants: true, RelationshipTypes: []string{"depends_on"}, MaxHops: 2},
		TokenBudget: 4000,
	})
	if err != nil {
		t.Fatalf("retrieve failed: %v", err)
	}
	if !retResp.ExplanationPersisted {
		t.Fatalf("expected retrieval explanation to be persisted")
	}
	if retResp.Explanation.DeniedCount != 1 {
		t.Fatalf("expected denied_count=1, got %d", retResp.Explanation.DeniedCount)
	}
	rawRet, _ := json.Marshal(retResp)
	if strings.Contains(string(rawRet), n2.ID) || strings.Contains(string(rawRet), "Secret Internal Spec") {
		t.Fatalf("authorization leak: denied node leaked into agent retrieval response: %s", string(rawRet))
	}
	if len(retResp.Conflicts) == 0 {
		t.Fatalf("expected mandatory rule conflict to be surfaced in conflicts[]")
	}
	if retResp.Snapshot.SnapshotDigest == "" || retResp.Snapshot.PolicyHash == "" {
		t.Fatalf("expected snapshot_digest and policy_hash to be populated")
	}

	// Non-admin explanation endpoint must not leak denied node IDs.
	expl, err := retSvc.GetDecision(ctx, wsID, spaceAID, uuid.MustParse(retResp.RetrievalID), agent)
	if err != nil {
		t.Fatalf("get retrieval decision: %v", err)
	}
	rawExpl, _ := json.Marshal(expl)
	if strings.Contains(string(rawExpl), n2.ID) {
		t.Fatalf("authorization leak: denied node leaked into agent explanation detail")
	}
	if !expl.CreatedAt.Before(expl.SnapshotAt) && expl.SnapshotAt.IsZero() {
		t.Fatalf("expected persisted snapshot_at timestamp")
	}

	// --- Proposal lifecycle: idempotency, stale version, approval != verification ---
	propCreate, err := propSvc.Create(ctx, wsID, spaceAID, agent, proposals.CreateRequest{
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "idem-create-1",
		Payload:        map[string]any{"name": "Agent Proposal Node", "node_type": "documentation", "description": "Proposed content"},
		Rationale:      "Add missing docs",
	})
	if err != nil {
		t.Fatalf("create proposal: %v", err)
	}
	dupProp, err := propSvc.Create(ctx, wsID, spaceAID, agent, proposals.CreateRequest{
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "idem-create-1",
		Payload:        map[string]any{"name": "Agent Proposal Node", "node_type": "documentation", "description": "Proposed content"},
		Rationale:      "Add missing docs",
	})
	if err != nil || dupProp.ID != propCreate.ID {
		t.Fatalf("expected idempotent proposal creation with identical payload to return same ID, got err=%v", err)
	}
	if _, err := propSvc.Create(ctx, wsID, spaceAID, agent, proposals.CreateRequest{
		TargetKind:     "node",
		Operation:      "create",
		IdempotencyKey: "idem-create-1",
		Payload:        map[string]any{"name": "Different Name"},
	}); err == nil {
		t.Fatalf("expected CONFLICT when reusing idempotency_key with a different payload")
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(propCreate.ID), agent, "self approve"); err == nil {
		t.Fatalf("agent must not approve its own proposal")
	}
	approved, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(propCreate.ID), admin, "looks good")
	if err != nil {
		t.Fatalf("approve proposal: %v", err)
	}
	if approved.Status != "approved" || approved.AppliedEntityID == nil {
		t.Fatalf("expected approved status and applied_entity_id")
	}
	// Approval != verification: created node must be needs_review, not verified.
	appliedNode, err := nodeSvc.Get(ctx, wsID, spaceAID, graphAID, uuid.MustParse(*approved.AppliedEntityID), admin)
	if err != nil {
		t.Fatalf("fetch applied node: %v", err)
	}
	if appliedNode.VerificationState != "needs_review" {
		t.Fatalf("approval != verification violated: expected needs_review, got %s", appliedNode.VerificationState)
	}
	// Re-approve is idempotent.
	reApproved, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(propCreate.ID), admin, "repeat")
	if err != nil || reApproved.Status != "approved" {
		t.Fatalf("expected idempotent re-approval")
	}

	// Stale base_version conflict.
	staleVer := int64(1)
	staleProp, err := propSvc.Create(ctx, wsID, spaceAID, agent, proposals.CreateRequest{
		TargetKind:     "node",
		TargetNodeID:   &n1.ID,
		Operation:      "update",
		BaseVersion:    &staleVer, // n1 is now version 2
		IdempotencyKey: "idem-stale-1",
		Payload:        map[string]any{"description": "stale edit"},
	})
	if err != nil {
		t.Fatalf("create stale proposal: %v", err)
	}
	if _, err := propSvc.Approve(ctx, wsID, spaceAID, uuid.MustParse(staleProp.ID), admin, "apply stale"); err == nil {
		t.Fatalf("expected stale base_version proposal approval to fail with conflict")
	}

	// --- Effective archival & restore ---
	if _, err := spaceSvc.Archive(ctx, wsID, spaceAID, admin); err != nil {
		t.Fatalf("archive spaceA: %v", err)
	}
	if _, err := nodeSvc.CreateRoot(ctx, wsID, spaceAID, graphAID, admin, nodes.CreateRequest{NodeType: nodes.NodeTypeDocumentation, Name: "Blocked"}); err == nil {
		t.Fatalf("SEC-05 violation: node created in archived context space")
	}
	if _, err := retSvc.Retrieve(ctx, wsID, spaceAID, admin, retrieval.RetrieveRequest{
		EntryPoint: retrieval.EntryPointSpec{Kind: "task_query"},
	}); err == nil {
		t.Fatalf("SEC-05 violation: retrieval succeeded on archived context space")
	}
	if _, err := spaceSvc.Restore(ctx, wsID, spaceAID, admin); err != nil {
		t.Fatalf("restore spaceA: %v", err)
	}

	// Suppress unused import lint if content is only referenced indirectly.
	_ = content.CurrentSchemaVersion
	_ = http.StatusOK
	_ = n2ID
}
