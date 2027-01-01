package prioritization_test

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
	"referenzo/backend/internal/modules/contextspaces/prioritization"
)

func makeItem(id, reason string, mandatory bool, charLen int, viaPar, viaRel *string) contextpacks.ResolvedItemDTO {
	if charLen < 40 {
		charLen = 40
	}
	text := strings.Repeat("a", charLen)
	return contextpacks.ResolvedItemDTO{
		NodeID:            id,
		NodeVersion:       1,
		DirectiveID:       "dir-1",
		DirectiveName:     "Auth",
		Name:              "Node " + id,
		NodeType:          "rule",
		VerificationState: "verified",
		SelectionReason:   reason,
		ViaParentID:       viaPar,
		ViaRelationshipID: viaRel,
		Mandatory:         mandatory,
		ContentDoc:        map[string]any{"text": text},
	}
}

func itemTokens(it contextpacks.ResolvedItemDTO) int {
	b, _ := json.Marshal(it.ContentDoc)
	return len(b) / 4
}

func TestPrioritize_IndependentTargetsAndSharedDependency(t *testing.T) {
	// A -> C, D -> C (shared dep C counted ONCE).
	a := makeItem("node-a", "optional_included", false, 80, nil, nil)
	c := makeItem("node-c", "optional_included", false, 80, nil, nil)
	d := makeItem("node-d", "optional_included", false, 80, nil, nil)

	payload := contextpacks.CanonicalPayload{
		CompletenessState: contextpacks.CompletenessComplete,
		Items:             []contextpacks.ResolvedItemDTO{a, c, d},
		Relationships: []contextpacks.ResolvedRelDTO{
			{RelationshipID: "rel-ac", SourceNodeID: "node-a", TargetNodeID: "node-c", RelationshipType: "depends_on"},
			{RelationshipID: "rel-dc", SourceNodeID: "node-d", TargetNodeID: "node-c", RelationshipType: "depends_on"},
		},
	}

	tokA, tokC, tokD := itemTokens(a), itemTokens(c), itemTokens(d)
	// Budget fits A + C + D exactly (C counted ONCE, not twice!).
	exactBudget := tokA + tokC + tokD
	res, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:         payload,
		TokenBudget:     exactBudget,
		DiscoveryScores: map[string]float64{"node-a": 0.9, "node-d": 0.8},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Payload.Items) != 3 || res.Budget.Trimmed || res.Budget.Exceeded {
		t.Fatalf("expected all 3 items retained with shared dep counted once; got items=%d budget=%+v", len(res.Payload.Items), res.Budget)
	}
	if res.Budget.Estimated != exactBudget {
		t.Fatalf("expected estimated=%d, got %d", exactBudget, res.Budget.Estimated)
	}

	// Narrow budget fits A + C only; D is trimmed cleanly without breaking A or C.
	resTrim, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:         payload,
		TokenBudget:     tokA + tokC,
		DiscoveryScores: map[string]float64{"node-a": 0.9, "node-d": 0.8},
	})
	if err != nil {
		t.Fatalf("unexpected error on trim: %v", err)
	}
	if !resTrim.Budget.Trimmed || len(resTrim.Payload.Items) != 2 {
		t.Fatalf("expected trimmed=true with 2 items (A+C), got trimmed=%v items=%d", resTrim.Budget.Trimmed, len(resTrim.Payload.Items))
	}
	if len(resTrim.Payload.Relationships) != 1 || resTrim.Payload.Relationships[0].RelationshipID != "rel-ac" {
		t.Fatalf("expected only rel-ac surviving, got %+v", resTrim.Payload.Relationships)
	}
}

func TestPrioritize_OptionalDepNotPromotedToMandatory(t *testing.T) {
	master := makeItem("master", "directive_master", true, 80, nil, nil)
	opt := makeItem("opt", "optional_included", false, 80, nil, nil)
	optDep := makeItem("opt-dep", "optional_included", false, 80, nil, nil)

	payload := contextpacks.CanonicalPayload{
		CompletenessState: contextpacks.CompletenessComplete,
		Items:             []contextpacks.ResolvedItemDTO{master, opt, optDep},
		Relationships: []contextpacks.ResolvedRelDTO{
			{RelationshipID: "rel-opt", SourceNodeID: "opt", TargetNodeID: "opt-dep", RelationshipType: "depends_on"},
		},
	}

	res, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:     payload,
		TokenBudget: itemTokens(master),
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(res.Payload.Items) != 1 || res.Payload.Items[0].NodeID != "master" {
		t.Fatalf("expected only master retained (opt-dep must not be promoted to mandatory), got %+v", res.Payload.Items)
	}
	if !res.Budget.Trimmed || res.Budget.Exceeded {
		t.Fatalf("expected trimmed=true exceeded=false, got %+v", res.Budget)
	}
}

func TestPrioritize_MandatoryOverflowAndStructuralIntegrity(t *testing.T) {
	parID := "opt-parent"
	relID := "rel-opt-child"
	master := makeItem("master", "directive_master", true, 400, nil, nil)
	optPar := makeItem("opt-parent", "optional_included", false, 80, nil, nil)
	optChild := makeItem("opt-child", "optional_included", false, 80, &parID, &relID)

	payload := contextpacks.CanonicalPayload{
		CompletenessState: contextpacks.CompletenessIncompleteAcknowledged,
		Items:             []contextpacks.ResolvedItemDTO{master, optPar, optChild},
		MandatoryConstraints: []contextpacks.ConstraintDTO{
			{NodeID: "master", Polarity: "must", Policy: "required", Statement: "Always validate"},
			{NodeID: "opt-parent", Polarity: "should", Policy: "recommended", Statement: "Optional note"},
		},
		Relationships: []contextpacks.ResolvedRelDTO{
			{RelationshipID: "rel-opt-child", SourceNodeID: "opt-parent", TargetNodeID: "opt-child", RelationshipType: "related_to"},
		},
		Assets: []contextpacks.ResolvedAssetDTO{
			{AssetID: "asset-m", NodeID: "master"},
			{AssetID: "asset-o", NodeID: "opt-parent"},
		},
		Conflicts: []contextpacks.ConflictDTO{
			{NodeAID: "master", NodeBID: "opt-parent", Severity: "potential_conflict"},
		},
		Warnings: []string{"warning referencing opt-parent"},
	}

	// Budget smaller than mandatory master alone -> keep master, exceeded=true, trim optionals.
	res, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:     payload,
		TokenBudget: 10,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.Budget.Exceeded || !res.Budget.Trimmed {
		t.Fatalf("expected exceeded=true and trimmed=true, got %+v", res.Budget)
	}
	if res.Payload.CompletenessState != contextpacks.CompletenessIncompleteAcknowledged {
		t.Fatalf("completeness_state must stay independent of budget, got %s", res.Payload.CompletenessState)
	}
	if len(res.Payload.Items) != 1 || res.Payload.Items[0].NodeID != "master" {
		t.Fatalf("expected master retained, got %+v", res.Payload.Items)
	}
	if len(res.Payload.Relationships) != 0 || len(res.Payload.Conflicts) != 0 {
		t.Fatalf("expected dropped rels and conflicts stripped, got rels=%d conflicts=%d", len(res.Payload.Relationships), len(res.Payload.Conflicts))
	}
	if len(res.Payload.Assets) != 1 || res.Payload.Assets[0].AssetID != "asset-m" {
		t.Fatalf("expected only asset-m retained, got %+v", res.Payload.Assets)
	}
	raw, _ := json.Marshal(res.Payload)
	if strings.Contains(string(raw), "opt-parent") || strings.Contains(string(raw), "rel-opt-child") {
		t.Fatalf("structural leak: trimmed ID appeared in prioritized payload: %s", string(raw))
	}
	if res.PostTrimDigest == "" {
		t.Fatal("expected non-empty post-trimming digest")
	}
}

func TestPrioritize_ZeroNegativeTieBreakAndDigestDiff(t *testing.T) {
	n1 := makeItem("node-1", "optional_included", false, 80, nil, nil)
	n2 := makeItem("node-2", "optional_included", false, 80, nil, nil)
	payload := contextpacks.CanonicalPayload{
		CompletenessState: contextpacks.CompletenessComplete,
		Items:             []contextpacks.ResolvedItemDTO{n2, n1},
	}

	// Negative budget -> ErrNegativeBudget.
	if _, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:     payload,
		TokenBudget: -5,
	}); !errors.Is(err, prioritization.ErrNegativeBudget) {
		t.Fatalf("expected ErrNegativeBudget, got %v", err)
	}

	// Zero budget -> unlimited, all retained.
	resZero, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:     payload,
		TokenBudget: 0,
	})
	if err != nil {
		t.Fatalf("zero budget failed: %v", err)
	}
	if len(resZero.Payload.Items) != 2 || resZero.Budget.Trimmed || resZero.Budget.Exceeded {
		t.Fatalf("expected unlimited retention on zero budget, got %+v", resZero.Budget)
	}

	// Tie-break deterministically selects node-1 over node-2.
	resTie, err := prioritization.Prioritize(prioritization.PrioritizeInput{
		Payload:         payload,
		TokenBudget:     itemTokens(n1),
		DiscoveryScores: map[string]float64{"node-1": 0.5, "node-2": 0.5},
	})
	if err != nil {
		t.Fatalf("tie-break failed: %v", err)
	}
	if len(resTie.Payload.Items) != 1 || resTie.Payload.Items[0].NodeID != "node-1" {
		t.Fatalf("expected deterministic UUID tie-break to keep node-1, got %+v", resTie.Payload.Items)
	}
	if resTie.PostTrimDigest == resZero.PostTrimDigest {
		t.Fatal("expected post-trimming digest to differ from untrimmed digest")
	}
	if resTie.Budget.EstimatorVersion != "v1" || resTie.Budget.IsExact {
		t.Fatalf("expected heuristic v1 estimator metadata, got %+v", resTie.Budget)
	}
}
