package contextpacks_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestScopes_Unit_DirectiveIDsFullSpaceAndBackwardCompat(t *testing.T) {
	wsID := uuid.New()
	spaceID := uuid.New()
	otherSpaceID := uuid.New()
	graphID := uuid.New()

	dirA := uuid.New()
	dirB := uuid.New()
	dirArchived := uuid.New()

	masterA := uuid.New()
	childA := uuid.New()
	childAArchived := uuid.New()
	masterB := uuid.New()
	childB := uuid.New()
	masterArch := uuid.New()
	foreignNode := uuid.New()

	in := contextpacks.ResolveInput{
		WorkspaceID:    wsID,
		ContextSpaceID: spaceID,
		GraphID:        graphID,
		GraphVersion:   1,
		SpaceVersion:   1,
		Directives: []contextpacks.SnapshotDirInput{
			{ID: dirA, ContextSpaceID: spaceID, GraphID: graphID, MasterNodeID: masterA, Name: "Auth", Status: "active", DirectiveVersion: 1},
			{ID: dirB, ContextSpaceID: spaceID, GraphID: graphID, MasterNodeID: masterB, Name: "API", Status: "active", DirectiveVersion: 1},
			{ID: dirArchived, ContextSpaceID: spaceID, GraphID: graphID, MasterNodeID: masterArch, Name: "Old", Status: "archived", DirectiveVersion: 1},
		},
		Nodes: []contextpacks.SnapshotNodeInput{
			{ID: masterA, ContextSpaceID: spaceID, GraphID: graphID, DirectiveID: dirA, Name: "Auth Master", IsMasterNode: true, Status: "active", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
			{ID: childA, ContextSpaceID: spaceID, GraphID: graphID, DirectiveID: dirA, ParentID: &masterA, Name: "JWT Rules", Status: "active", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
			{ID: childAArchived, ContextSpaceID: spaceID, GraphID: graphID, DirectiveID: dirA, ParentID: &masterA, Name: "Old JWT", Status: "archived", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
			{ID: masterB, ContextSpaceID: spaceID, GraphID: graphID, DirectiveID: dirB, Name: "API Master", IsMasterNode: true, Status: "active", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
			{ID: childB, ContextSpaceID: spaceID, GraphID: graphID, DirectiveID: dirB, ParentID: &masterB, Name: "Token Endpoint", Status: "active", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
			{ID: masterArch, ContextSpaceID: spaceID, GraphID: graphID, DirectiveID: dirArchived, Name: "Archived Master", IsMasterNode: true, Status: "active", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
			{ID: foreignNode, ContextSpaceID: otherSpaceID, GraphID: uuid.New(), DirectiveID: dirA, Name: "Foreign", Status: "active", VerificationState: "verified", ContentDoc: `{"components":[]}`, NodeVersion: 1},
		},
		Relationships: []contextpacks.SnapshotRelInput{
			// Cross-Directive depends_on within the same Space.
			{ID: uuid.New(), ContextSpaceID: spaceID, GraphID: graphID, SourceNodeID: childA, TargetNodeID: childB, RelationshipType: "depends_on", RelationshipVersion: 1},
			// Cross-Space relationship must be ignored.
			{ID: uuid.New(), ContextSpaceID: spaceID, GraphID: graphID, SourceNodeID: childA, TargetNodeID: foreignNode, RelationshipType: "depends_on", RelationshipVersion: 1},
		},
	}

	// 1. Empty SelectionScope produces identical canonical digest to explicit selected_node_ids.
	inDefault := in
	inDefault.Recipe = contextpacks.Recipe{SelectedNodeIDs: []string{childA.String()}}
	resDefault, err := contextpacks.Resolve(inDefault)
	if err != nil {
		t.Fatalf("default scope resolve: %v", err)
	}
	inExplicit := in
	inExplicit.Recipe = contextpacks.Recipe{
		SelectionScope:  contextpacks.ScopeSelectedNodes,
		SelectedNodeIDs: []string{childA.String()},
	}
	resExplicit, err := contextpacks.Resolve(inExplicit)
	if err != nil {
		t.Fatalf("explicit selected_node_ids resolve: %v", err)
	}
	if resDefault.CanonicalSnapshotDigest != resExplicit.CanonicalSnapshotDigest {
		t.Fatalf("empty scope digest mismatch: %s vs %s", resDefault.CanonicalSnapshotDigest, resExplicit.CanonicalSnapshotDigest)
	}

	// 2. directive_ids selects Directive A master as directive_master (depth 0),
	//    childA as hierarchy_child (depth 1), excludes archived childAArchived,
	//    and pulls childB via cross-Directive depends_on + its owning masterB!
	inDir := in
	inDir.Recipe = contextpacks.Recipe{
		SelectionScope: contextpacks.ScopeDirectives,
		DirectiveIDs:   []string{dirA.String()},
	}
	resDir, err := contextpacks.Resolve(inDir)
	if err != nil {
		t.Fatalf("directive_ids resolve: %v", err)
	}
	reasonByID := map[string]string{}
	depthByID := map[string]int{}
	for _, it := range resDir.Payload.Items {
		reasonByID[it.NodeID] = it.SelectionReason
		depthByID[it.NodeID] = it.Depth
	}
	if reasonByID[masterA.String()] != "directive_master" || depthByID[masterA.String()] != 0 {
		t.Fatalf("expected masterA as directive_master depth 0, got reason=%q depth=%d", reasonByID[masterA.String()], depthByID[masterA.String()])
	}
	if reasonByID[childA.String()] != "hierarchy_child" || depthByID[childA.String()] != 1 {
		t.Fatalf("expected childA as hierarchy_child depth 1, got reason=%q depth=%d", reasonByID[childA.String()], depthByID[childA.String()])
	}
	if reasonByID[childB.String()] != "dependency_depends_on" {
		t.Fatalf("expected childB resolved via cross-Directive depends_on, got reason=%q", reasonByID[childB.String()])
	}
	if _, leaked := reasonByID[childAArchived.String()]; leaked {
		t.Fatal("archived child node must be excluded")
	}
	if _, leaked := reasonByID[foreignNode.String()]; leaked {
		t.Fatal("cross-Space node must be excluded")
	}

	// 3. full_space selects all active Directives (A & B), excludes archived Directive C and archived nodes.
	inFull := in
	inFull.Recipe = contextpacks.Recipe{SelectionScope: contextpacks.ScopeFullSpace}
	resFull, err := contextpacks.Resolve(inFull)
	if err != nil {
		t.Fatalf("full_space resolve: %v", err)
	}
	fullMap := map[string]string{}
	for _, it := range resFull.Payload.Items {
		fullMap[it.NodeID] = it.SelectionReason
	}
	if fullMap[masterA.String()] != "directive_master" || fullMap[masterB.String()] != "directive_master" {
		t.Fatalf("expected both active masters as directive_master, got %+v", fullMap)
	}
	if fullMap[childA.String()] != "hierarchy_child" || fullMap[childB.String()] != "hierarchy_child" {
		t.Fatalf("expected active children as hierarchy_child, got %+v", fullMap)
	}
	if _, leaked := fullMap[masterArch.String()]; leaked {
		t.Fatal("archived Directive master must be excluded from full_space")
	}
	if _, leaked := fullMap[foreignNode.String()]; leaked {
		t.Fatal("cross-Space node must be excluded from full_space")
	}

	// 4. Reject invalid scope & archived Directive.
	inBadScope := in
	inBadScope.Recipe = contextpacks.Recipe{SelectionScope: "unknown_scope"}
	if _, err := contextpacks.Resolve(inBadScope); !errors.Is(err, contextpacks.ErrInvalidSelectionScope) {
		t.Fatalf("expected ErrInvalidSelectionScope, got %v", err)
	}
	inArchDir := in
	inArchDir.Recipe = contextpacks.Recipe{
		SelectionScope: contextpacks.ScopeDirectives,
		DirectiveIDs:   []string{dirArchived.String()},
	}
	if _, err := contextpacks.Resolve(inArchDir); !errors.Is(err, contextpacks.ErrArchivedDirectiveSelected) {
		t.Fatalf("expected ErrArchivedDirectiveSelected, got %v", err)
	}
}

func TestScopes_PostgresIntegration_AllThreeScopes(t *testing.T) {
	f := setupFixture(t)
	ctx := context.Background()
	svc := &contextpacks.Service{
		DB:         f.db,
		Repository: f.repo,
		Authz:      secauthz.NewService(),
	}
	admin := secid.Actor{
		ID:           f.userID,
		Type:         secid.ActorAdmin,
		WorkspaceID:  f.wsA,
		CredentialOK: true,
	}

	// 1. selected_node_ids (default empty scope)
	pSel, err := svc.Preview(ctx, f.wsA, f.spaceA1, admin, contextpacks.PreviewRequest{
		Recipe: contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("selected_node_ids preview: %v", err)
	}
	if len(pSel.Payload.Items) != 2 {
		t.Fatalf("expected 2 items in selected_node_ids preview, got %d", len(pSel.Payload.Items))
	}

	// 2. directive_ids (single Directive A -> includes cross-Directive depends_on nodeA1b in Directive B)
	pDir, err := svc.Preview(ctx, f.wsA, f.spaceA1, admin, contextpacks.PreviewRequest{
		Recipe: contextpacks.Recipe{
			SelectionScope: contextpacks.ScopeDirectives,
			DirectiveIDs:   []string{f.dirA1a.String()},
		},
	})
	if err != nil {
		t.Fatalf("directive_ids preview: %v", err)
	}
	if len(pDir.Payload.Items) < 2 {
		t.Fatalf("expected >= 2 items in directive_ids preview, got %d", len(pDir.Payload.Items))
	}
	foundMaster := false
	for _, it := range pDir.Payload.Items {
		if it.NodeID == f.nodeA1a.String() && it.SelectionReason == "directive_master" {
			foundMaster = true
		}
	}
	if !foundMaster {
		t.Fatalf("expected nodeA1a as directive_master in directive_ids preview, got %+v", pDir.Payload.Items)
	}

	// 3. full_space -> aggregates all active Directives in spaceA1 cleanly.
	pFull, err := svc.Preview(ctx, f.wsA, f.spaceA1, admin, contextpacks.PreviewRequest{
		Recipe: contextpacks.Recipe{SelectionScope: contextpacks.ScopeFullSpace},
	})
	if err != nil {
		t.Fatalf("full_space preview: %v", err)
	}
	if len(pFull.Payload.Items) < 2 {
		t.Fatalf("expected >= 2 items in full_space preview, got %d", len(pFull.Payload.Items))
	}
	pack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_fullspace_" + shared.NewID().String()[24:],
		Name:    "Full Space Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectionScope: contextpacks.ScopeFullSpace},
	})
	if err != nil {
		t.Fatalf("create full_space snapshot pack: %v", err)
	}
	if pack.LatestSnapshot == nil || pack.LatestSnapshot.SnapshotVersion != 1 {
		t.Fatalf("expected full_space snapshot v1, got %+v", pack.LatestSnapshot)
	}
}
