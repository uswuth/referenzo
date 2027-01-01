package contextpacks_test

import (
	"context"
	"encoding/json"
	"errors"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

func TestAudit_ConflictDetection_DefinitePotentialAndExcluded(t *testing.T) {
	ws, sp, g, dir, m := shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()
	n1, n2, n3 := shared.NewID(), shared.NewID(), shared.NewID()

	in := contextpacks.ResolveInput{
		WorkspaceID: ws, ContextSpaceID: sp, GraphID: g, GraphVersion: 1, SpaceVersion: 1,
		Recipe: contextpacks.Recipe{
			SelectedNodeIDs: []string{n1.String(), n2.String(), n3.String()},
		},
		Directives: []contextpacks.SnapshotDirInput{
			{ID: dir, ContextSpaceID: sp, GraphID: g, MasterNodeID: m, Name: "Rules", Status: "active", DirectiveVersion: 1},
		},
		Nodes: []contextpacks.SnapshotNodeInput{
			{ID: m, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "Master", NodeType: "documentation", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "hm", IsMasterNode: true, Status: "active", NodeVersion: 1},
			{ID: n1, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "N1", NodeType: "rule",
				ContentDoc: `{"components":[
					{"id":"c-must","type":"rule","order":1,"data":{"polarity":"must","policy":"always_inherit","statement":"Always validate request payloads strictly"}},
					{"id":"c-excl","type":"rule","order":2,"data":{"polarity":"must_not","policy":"excluded","statement":"Always validate request payloads strictly"}},
					{"id":"c-should","type":"rule","order":3,"data":{"polarity":"should","policy":"contextual","statement":"Prefer semantic design tokens across shared components"}}
				]}`, ContentSchemaVer: 1, ContentHash: "h1", Status: "active", NodeVersion: 1},
			{ID: n2, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "N2", NodeType: "rule",
				ContentDoc: `{"components":[
					{"id":"c-must-not","type":"rule","order":1,"data":{"polarity":"must_not","policy":"always_inherit","statement":"Always validate request payloads strictly."}}
				]}`, ContentSchemaVer: 1, ContentHash: "h2", Status: "active", NodeVersion: 1},
			{ID: n3, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "N3", NodeType: "rule",
				ContentDoc: `{"components":[
					{"id":"c-should-not","type":"rule","order":1,"data":{"polarity":"should_not","policy":"contextual","statement":"Prefer semantic design tokens across buttons components"}}
				]}`, ContentSchemaVer: 1, ContentHash: "h3", Status: "active", NodeVersion: 1},
		},
	}

	res, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve failed: %v", err)
	}
	// Expect exactly 2 conflicts:
	// 1. c-must vs c-must-not (definite_conflict) — c-excl MUST be ignored!
	// 2. c-should vs c-should-not (potential_conflict, Jaccard >= 0.60)
	if len(res.Payload.Conflicts) != 2 {
		t.Fatalf("expected 2 conflicts (1 definite, 1 potential; excluded ignored), got %d: %+v", len(res.Payload.Conflicts), res.Payload.Conflicts)
	}
	var gotDef, gotPot bool
	for _, c := range res.Payload.Conflicts {
		if c.AlgoVersion != contextpacks.ConflictAlgoVersion {
			t.Fatalf("expected algo version %s, got %s", contextpacks.ConflictAlgoVersion, c.AlgoVersion)
		}
		if c.ComponentAID == "c-excl" || c.ComponentBID == "c-excl" {
			t.Fatalf("excluded rule leaked into conflicts: %+v", c)
		}
		if c.Severity == "definite_conflict" {
			gotDef = true
		}
		if c.Severity == "potential_conflict" {
			gotPot = true
		}
	}
	if !gotDef || !gotPot {
		t.Fatalf("expected both definite and potential conflicts, got %+v", res.Payload.Conflicts)
	}
}

func TestAudit_MandatoryAncestorAndOptionalPrecedence(t *testing.T) {
	ws, sp, g, dir, m := shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()
	ancRule, ancPlain, ancExcl, child, opt := shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()

	in := contextpacks.ResolveInput{
		WorkspaceID: ws, ContextSpaceID: sp, GraphID: g, GraphVersion: 1, SpaceVersion: 1,
		Recipe: contextpacks.Recipe{
			SelectedNodeIDs:     []string{child.String()},
			IncludedOptionalIDs: []string{opt.String()},
			ExcludedOptionalIDs: []string{opt.String()}, // exclude wins over include
		},
		Directives: []contextpacks.SnapshotDirInput{
			{ID: dir, ContextSpaceID: sp, GraphID: g, MasterNodeID: m, Name: "Dir", Status: "active", DirectiveVersion: 1},
		},
		Nodes: []contextpacks.SnapshotNodeInput{
			{ID: m, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "Master", NodeType: "documentation", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "hm", IsMasterNode: true, Status: "active", NodeVersion: 1},
			{ID: ancRule, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &m, Name: "Mandatory Ancestor", NodeType: "rule",
				ContentDoc: `{"components":[{"id":"r1","type":"rule","order":1,"data":{"polarity":"must","policy":"always_inherit","statement":"Keep handlers thin"}}]}`, ContentSchemaVer: 1, ContentHash: "hr", Status: "active", NodeVersion: 1},
			{ID: ancPlain, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &ancRule, Name: "Plain Ancestor", NodeType: "documentation",
				ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "hp", Status: "active", NodeVersion: 1},
			{ID: ancExcl, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &ancPlain, Name: "Excluded Rule Ancestor", NodeType: "rule",
				ContentDoc: `{"components":[{"id":"r2","type":"rule","order":1,"data":{"polarity":"must","policy":"excluded","statement":"Should not trigger mandatory include"}}]}`, ContentSchemaVer: 1, ContentHash: "he", Status: "active", NodeVersion: 1},
			{ID: child, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &ancExcl, Name: "Child", NodeType: "feature",
				ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "hc", Status: "active", NodeVersion: 1},
			{ID: opt, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &m, Name: "Opt", NodeType: "reference",
				ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "ho", Status: "active", NodeVersion: 1},
		},
		Relationships: []contextpacks.SnapshotRelInput{
			{ID: shared.NewID(), ContextSpaceID: sp, GraphID: g, SourceNodeID: child, TargetNodeID: opt, RelationshipType: "references", RelationshipVersion: 1},
		},
	}

	res, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve failed: %v", err)
	}

	included := map[string]contextpacks.ResolvedItemDTO{}
	for _, item := range res.Payload.Items {
		included[item.NodeID] = item
	}
	if _, ok := included[m.String()]; !ok {
		t.Fatal("expected Master Node included")
	}
	if item, ok := included[ancRule.String()]; !ok || item.SelectionReason != "mandatory_rule" {
		t.Fatalf("expected ancRule included as mandatory_rule, got %+v", included[ancRule.String()])
	}
	if _, ok := included[ancPlain.String()]; ok {
		t.Fatal("plain ancestor without mandatory rule must NOT be auto-included")
	}
	if _, ok := included[ancExcl.String()]; ok {
		t.Fatal("ancestor with ONLY excluded rule must NOT be auto-included")
	}
	if _, ok := included[opt.String()]; ok {
		t.Fatal("excluded optional node must override included_optional_ids")
	}
	if len(res.NodeRefs) != len(res.Payload.Items) {
		t.Fatalf("node_refs count (%d) != payload.items count (%d)", len(res.NodeRefs), len(res.Payload.Items))
	}
}

func TestAudit_UnauthorizedNestedFieldFiltering(t *testing.T) {
	ws, sp, g, dir, m := shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()
	allowed, secret := shared.NewID(), shared.NewID()

	in := contextpacks.ResolveInput{
		WorkspaceID: ws, ContextSpaceID: sp, GraphID: g, GraphVersion: 1, SpaceVersion: 1,
		Recipe:            contextpacks.Recipe{SelectedNodeIDs: []string{allowed.String()}, MaxHops: 1},
		AuthorizedNodeIDs: map[uuid.UUID]bool{allowed: true, m: true, secret: false},
		Directives:        []contextpacks.SnapshotDirInput{{ID: dir, ContextSpaceID: sp, GraphID: g, MasterNodeID: m, Name: "Dir", Status: "active", DirectiveVersion: 1}},
		Nodes: []contextpacks.SnapshotNodeInput{
			{ID: m, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "Master", NodeType: "documentation", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "hm", IsMasterNode: true, Status: "active", NodeVersion: 1},
			{ID: allowed, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &m, Name: "Allowed", NodeType: "design", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "ha", Status: "active", NodeVersion: 1},
			{ID: secret, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, ParentID: &m, Name: "TOP_SECRET_NODE", NodeType: "rule", ContentDoc: `{"components":[{"id":"s1","type":"rule","order":1,"data":{"polarity":"must","policy":"always_inherit","statement":"SECRET_RULE"}}]}`, ContentSchemaVer: 1, ContentHash: "hs", Status: "active", NodeVersion: 1},
		},
		Relationships: []contextpacks.SnapshotRelInput{
			{ID: shared.NewID(), ContextSpaceID: sp, GraphID: g, SourceNodeID: allowed, TargetNodeID: secret, RelationshipType: "blocks", Label: "secret blocker", RelationshipVersion: 1},
			{ID: shared.NewID(), ContextSpaceID: sp, GraphID: g, SourceNodeID: allowed, TargetNodeID: secret, RelationshipType: "depends_on", RelationshipVersion: 1},
		},
	}

	res, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve failed: %v", err)
	}
	raw, _ := json.Marshal(res)
	if len(res.Payload.Blockers) != 0 || len(res.TruncatedFrontiers) != 0 || len(res.OptionalCandidates) != 0 {
		t.Fatalf("unauthorized node leaked into blockers/frontiers/candidates: %s", string(raw))
	}

	// Unauthorized starting node returns ErrStartingNodeNotFound (indistinguishable 404).
	in.Recipe.SelectedNodeIDs = []string{secret.String()}
	if _, err := contextpacks.Resolve(in); !errors.Is(err, contextpacks.ErrStartingNodeNotFound) {
		t.Fatalf("expected ErrStartingNodeNotFound for unauthorized starting node, got %v", err)
	}
}

func TestAudit_AssetStalenessAndAllMutationAgentRejections(t *testing.T) {
	f := setupFixture(t)
	ctx := context.Background()
	svc := &contextpacks.Service{
		DB:         f.db,
		Repository: f.repo,
		Authz:      secauthz.NewService(),
	}
	admin := secid.Actor{ID: f.userID, Type: secid.ActorAdmin, WorkspaceID: f.wsA, CredentialOK: true}
	agent := secid.Actor{
		ID: shared.NewID(), Type: secid.ActorAgent, WorkspaceID: f.wsA, CredentialOK: true,
		Capabilities: map[string]bool{string(contextpacks.CapPackRead): true, string(contextpacks.CapPackWrite): true},
	}

	// Link assetA1 to nodeA1a so snapshot captures it in context_pack_asset_refs.
	if err := f.db.Exec(`INSERT INTO context_asset_references (context_space_id, asset_id, node_id, component_id, created_at)
		VALUES (?, ?, ?, ?, now())`, f.spaceA1, f.assetA1, f.nodeA1a, shared.NewID()).Error; err != nil {
		t.Fatalf("link asset: %v", err)
	}

	pack, err := svc.CreatePack(ctx, f.wsA, f.spaceA1, admin, contextpacks.CreatePackRequest{
		PackKey: "cp_asset_" + shared.NewID().String()[:6],
		Name:    "Asset Staleness Pack",
		Mode:    contextpacks.ModeSnapshot,
		Recipe:  contextpacks.Recipe{SelectedNodeIDs: []string{f.nodeA1a.String()}},
	})
	if err != nil {
		t.Fatalf("create pack: %v", err)
	}
	packID := uuid.MustParse(pack.ID)

	// Verify agent is rejected on ALL mutating operations.
	for name, call := range map[string]func() error{
		"UpdateConfig":   func() error { _, e := svc.UpdateConfig(ctx, f.wsA, f.spaceA1, packID, agent, contextpacks.UpdatePackRequest{BaseConfigVersion: 1}); return e },
		"CreateSnapshot": func() error { _, e := svc.CreateSnapshot(ctx, f.wsA, f.spaceA1, packID, agent, contextpacks.SaveSnapshotRequest{}); return e },
		"ArchivePack":    func() error { _, e := svc.ArchivePack(ctx, f.wsA, f.spaceA1, packID, agent); return e },
		"RestorePack":    func() error { _, e := svc.RestorePack(ctx, f.wsA, f.spaceA1, packID, agent); return e },
	} {
		err := call()
		var appErr *shared.AppError
		if !errors.As(err, &appErr) || appErr.Code != shared.CodeForbidden {
			t.Fatalf("%s: expected 403 Forbidden for agent, got %v", name, err)
		}
	}

	// Mutate asset checksum + version + status -> asset drift MUST flip is_stale=true!
	if err := f.db.Exec(`UPDATE context_assets SET asset_version = asset_version + 1, sha256_checksum = 'sha256:changed', status = 'archived' WHERE id = ?`, f.assetA1).Error; err != nil {
		t.Fatalf("update asset: %v", err)
	}
	after, err := svc.GetPack(ctx, f.wsA, f.spaceA1, packID, admin)
	if err != nil {
		t.Fatalf("get pack after asset drift: %v", err)
	}
	if !after.Staleness.IsStale || after.Staleness.DriftedAssetCount != 1 {
		t.Fatalf("expected asset drift count 1 and is_stale=true, got %+v", after.Staleness)
	}
}
