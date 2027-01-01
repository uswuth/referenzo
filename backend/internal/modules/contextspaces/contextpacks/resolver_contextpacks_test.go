package contextpacks_test

import (
	"errors"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/shared"
)

func TestResolver_DeterministicCrossDirectiveAndDigest(t *testing.T) {
	ws := shared.NewID()
	sp := shared.NewID()
	g := shared.NewID()
	dir1, dir2 := shared.NewID(), shared.NewID()
	m1, m2 := shared.NewID(), shared.NewID()
	nStart := shared.NewID()
	nOpt := shared.NewID()
	nBlock := shared.NewID()
	relDep := shared.NewID()
	relOpt := shared.NewID()
	relBlk := shared.NewID()

	in := contextpacks.ResolveInput{
		WorkspaceID:    ws,
		ContextSpaceID: sp,
		GraphID:        g,
		GraphVersion:   3,
		SpaceVersion:   1,
		Recipe: contextpacks.Recipe{
			SelectedNodeIDs: []string{nStart.String()},
			MaxHops:         2,
		},
		Directives: []contextpacks.SnapshotDirInput{
			{ID: dir1, ContextSpaceID: sp, GraphID: g, MasterNodeID: m1, Name: "UI & UX", Status: "active", DirectiveVersion: 1},
			{ID: dir2, ContextSpaceID: sp, GraphID: g, MasterNodeID: m2, Name: "API", Status: "active", DirectiveVersion: 1},
		},
		Nodes: []contextpacks.SnapshotNodeInput{
			{ID: m1, ContextSpaceID: sp, GraphID: g, DirectiveID: dir1, Name: "UI Master", NodeType: "documentation", ContentDoc: `{"components":[{"id":"c1","type":"rule","order":1,"data":{"polarity":"must","policy":"always_inherit","statement":"Always use semantic design tokens for buttons"}}]}`, ContentSchemaVer: 1, ContentHash: "h1", IsMasterNode: true, VerificationState: "verified", Status: "active", NodeVersion: 1},
			{ID: nStart, ContextSpaceID: sp, GraphID: g, DirectiveID: dir1, ParentID: &m1, Name: "Login Form", NodeType: "design", ContentDoc: `{"components":[{"id":"c2","type":"rule","order":1,"data":{"polarity":"must_not","policy":"always_inherit","statement":"Always use semantic design tokens for buttons"}}]}`, ContentSchemaVer: 1, ContentHash: "h2", VerificationState: "draft", Status: "active", NodeVersion: 2},
			{ID: m2, ContextSpaceID: sp, GraphID: g, DirectiveID: dir2, Name: "API Master", NodeType: "documentation", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "h3", IsMasterNode: true, VerificationState: "deprecated", Status: "active", NodeVersion: 1},
			{ID: nOpt, ContextSpaceID: sp, GraphID: g, DirectiveID: dir2, ParentID: &m2, Name: "Error Codes", NodeType: "reference", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "h4", VerificationState: "verified", Status: "active", NodeVersion: 1},
			{ID: nBlock, ContextSpaceID: sp, GraphID: g, DirectiveID: dir2, ParentID: &m2, Name: "OAuth Deploy", NodeType: "feature", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "h5", VerificationState: "verified", Status: "active", NodeVersion: 1},
		},
		Relationships: []contextpacks.SnapshotRelInput{
			{ID: relDep, ContextSpaceID: sp, GraphID: g, SourceNodeID: nStart, TargetNodeID: m2, RelationshipType: "depends_on", RelationshipVersion: 1},
			{ID: relOpt, ContextSpaceID: sp, GraphID: g, SourceNodeID: nStart, TargetNodeID: nOpt, RelationshipType: "references", RelationshipVersion: 1},
			{ID: relBlk, ContextSpaceID: sp, GraphID: g, SourceNodeID: nStart, TargetNodeID: nBlock, RelationshipType: "blocks", Label: "blocks deploy", RelationshipVersion: 1},
		},
	}

	res1, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve 1: %v", err)
	}
	res2, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve 2: %v", err)
	}
	if res1.CanonicalSnapshotDigest != res2.CanonicalSnapshotDigest {
		t.Fatalf("expected deterministic digest, got %s vs %s", res1.CanonicalSnapshotDigest, res2.CanonicalSnapshotDigest)
	}
	if res1.CompletenessState != contextpacks.CompletenessComplete {
		t.Fatalf("expected complete, got %s", res1.CompletenessState)
	}
	// Expect nStart, m1 (mandatory_master), m2 (dependency_depends_on); NOT nOpt or nBlock.
	if len(res1.Payload.Items) != 3 {
		t.Fatalf("expected 3 resolved items, got %d", len(res1.Payload.Items))
	}
	if len(res1.OptionalCandidates) != 1 || res1.OptionalCandidates[0].NodeID != nOpt.String() {
		t.Fatalf("expected nOpt as optional candidate, got %+v", res1.OptionalCandidates)
	}
	if len(res1.Payload.Blockers) != 1 || res1.Payload.Blockers[0].TargetNodeID != nBlock.String() {
		t.Fatalf("expected blocks warning for nBlock without auto-inclusion, got %+v", res1.Payload.Blockers)
	}
	if len(res1.Payload.Conflicts) != 1 || res1.Payload.Conflicts[0].Severity != "definite_conflict" {
		t.Fatalf("expected 1 definite_conflict, got %+v", res1.Payload.Conflicts)
	}
	if len(res1.Payload.Warnings) == 0 {
		t.Fatalf("expected warning for deprecated mandatory dependency m2")
	}
	if res1.TokenEstimate.IsExact || res1.TokenEstimate.EstimationMethod != contextpacks.EstimatorMethod {
		t.Fatalf("expected heuristic token metadata, got %+v", res1.TokenEstimate)
	}
}

func TestResolver_PerStartingNodeDepthOverflowAndAck(t *testing.T) {
	ws, sp, g, dir := shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()
	ids := [4]uuid.UUID{shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()}

	nodes := make([]contextpacks.SnapshotNodeInput, 0, 4)
	for i, id := range ids {
		nodes = append(nodes, contextpacks.SnapshotNodeInput{
			ID: id, ContextSpaceID: sp, GraphID: g, DirectiveID: dir,
			Name: "N", NodeType: "requirement", ContentDoc: `{"components":[]}`,
			ContentSchemaVer: 1, ContentHash: "h", IsMasterNode: i == 0,
			VerificationState: "verified", Status: "active", NodeVersion: 1,
		})
	}
	rels := []contextpacks.SnapshotRelInput{
		{ID: shared.NewID(), ContextSpaceID: sp, GraphID: g, SourceNodeID: ids[0], TargetNodeID: ids[1], RelationshipType: "depends_on", RelationshipVersion: 1},
		{ID: shared.NewID(), ContextSpaceID: sp, GraphID: g, SourceNodeID: ids[1], TargetNodeID: ids[2], RelationshipType: "depends_on", RelationshipVersion: 1},
		{ID: shared.NewID(), ContextSpaceID: sp, GraphID: g, SourceNodeID: ids[2], TargetNodeID: ids[3], RelationshipType: "depends_on", RelationshipVersion: 1},
	}

	in := contextpacks.ResolveInput{
		WorkspaceID: ws, ContextSpaceID: sp, GraphID: g, GraphVersion: 1, SpaceVersion: 1,
		Recipe: contextpacks.Recipe{
			SelectedNodeIDs: []string{ids[0].String(), ids[2].String()}, // ids[3] reachable from ids[2], MUST still report overflow from ids[0]!
			MaxHops:         2,
		},
		Directives:    []contextpacks.SnapshotDirInput{{ID: dir, ContextSpaceID: sp, GraphID: g, MasterNodeID: ids[0], Name: "D", Status: "active", DirectiveVersion: 1}},
		Nodes:         nodes,
		Relationships: rels,
	}

	res, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve overflow: %v", err)
	}
	if res.CompletenessState != contextpacks.CompletenessIncompleteDependencyDepth {
		t.Fatalf("expected incomplete_dependency_depth, got %s", res.CompletenessState)
	}
	if len(res.TruncatedFrontiers) != 1 || res.TruncatedFrontiers[0].StartingNodeID != ids[0].String() {
		t.Fatalf("expected overflow reported from starting node ids[0], got %+v", res.TruncatedFrontiers)
	}

	in.AcknowledgeTrunc = true
	resAck, err := contextpacks.Resolve(in)
	if err != nil {
		t.Fatalf("resolve acknowledged: %v", err)
	}
	if resAck.CompletenessState != contextpacks.CompletenessIncompleteAcknowledged {
		t.Fatalf("expected incomplete_acknowledged, got %s", resAck.CompletenessState)
	}
}

func TestResolver_RejectsArchivedAndMissingStartingNodes(t *testing.T) {
	ws, sp, g, dir, arch := shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID(), shared.NewID()
	base := contextpacks.ResolveInput{
		WorkspaceID: ws, ContextSpaceID: sp, GraphID: g,
		Directives: []contextpacks.SnapshotDirInput{{ID: dir, ContextSpaceID: sp, GraphID: g, MasterNodeID: arch, Name: "D", Status: "active", DirectiveVersion: 1}},
		Nodes:      []contextpacks.SnapshotNodeInput{{ID: arch, ContextSpaceID: sp, GraphID: g, DirectiveID: dir, Name: "Old", NodeType: "rule", ContentDoc: `{"components":[]}`, ContentSchemaVer: 1, ContentHash: "h", IsMasterNode: true, Status: "archived", NodeVersion: 1}},
	}

	base.Recipe = contextpacks.Recipe{SelectedNodeIDs: []string{arch.String()}}
	if _, err := contextpacks.Resolve(base); !errors.Is(err, contextpacks.ErrArchivedNodeSelected) {
		t.Fatalf("expected ErrArchivedNodeSelected, got %v", err)
	}

	base.Recipe = contextpacks.Recipe{SelectedNodeIDs: []string{shared.NewID().String()}}
	if _, err := contextpacks.Resolve(base); !errors.Is(err, contextpacks.ErrStartingNodeNotFound) {
		t.Fatalf("expected ErrStartingNodeNotFound, got %v", err)
	}
}
