package discovery_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/discovery"
)

func TestProfiles_PrecedenceInferenceAmbiguityAndInvalid(t *testing.T) {
	// 1. Valid explicit profile always takes precedence over task keywords.
	rp, err := discovery.ResolveProfile("review", "debug crash panic bug")
	if err != nil {
		t.Fatalf("explicit profile failed: %v", err)
	}
	if rp.ProfileUsed != discovery.ProfileReview || rp.ProfileSource != discovery.ProfileSourceExplicit {
		t.Fatalf("expected explicit review, got %+v", rp)
	}

	// 2. Unknown explicit profile returns VALIDATION_ERROR (ErrInvalidProfile).
	if _, err := discovery.ResolveProfile("nonexistent_profile", "implement endpoint"); !errors.Is(err, discovery.ErrInvalidProfile) {
		t.Fatalf("expected ErrInvalidProfile, got %v", err)
	}

	// 3. Deterministic inference when explicit profile is omitted.
	inf, err := discovery.ResolveProfile("", "debug crash trace regression")
	if err != nil {
		t.Fatalf("infer debugging: %v", err)
	}
	if inf.ProfileUsed != discovery.ProfileDebugging || inf.ProfileSource != discovery.ProfileSourceInferred {
		t.Fatalf("expected inferred debugging, got %+v", inf)
	}

	// 4. Ambiguous tie falls back to development default.
	ambig, err := discovery.ResolveProfile("", "debug security")
	if err != nil {
		t.Fatalf("ambiguous inference: %v", err)
	}
	if ambig.ProfileUsed != discovery.ProfileDevelopment || ambig.ProfileSource != discovery.ProfileSourceDefault {
		t.Fatalf("expected default development on tie, got %+v", ambig)
	}

	// 5. Digest differentiates distinct profile provenance deterministically.
	_, dExplicit := rp.Digest()
	_, dInferred := inf.Digest()
	_, dDefault := ambig.Digest()
	if dExplicit == dInferred || dInferred == dDefault || dExplicit == dDefault {
		t.Fatalf("expected distinct digests across profile provenance: %s %s %s", dExplicit, dInferred, dDefault)
	}
	_, dExplicitRepeat := rp.Digest()
	if dExplicitRepeat != dExplicit {
		t.Fatalf("profile digest unstable: %s vs %s", dExplicitRepeat, dExplicit)
	}
}

func TestProfiles_BoundedWeightingAndZeroMatchInvariance(t *testing.T) {
	wsID := uuid.New()
	spID := uuid.New()
	gID := uuid.New()
	nDoc := uuid.New()
	nRule := uuid.New()
	nZero := uuid.New()

	input := discovery.DiscoveryInput{
		WorkspaceID: wsID,
		Query: discovery.DiscoveryQuery{
			Task:    "token rotation",
			Profile: "research",
		},
		Spaces: []discovery.UniverseSpace{
			{
				ID: spID, WorkspaceID: wsID, GraphID: gID, Name: "Auth",
				Nodes: []discovery.UniverseNode{
					{ID: nDoc, ContextSpaceID: spID, GraphID: gID, Name: "Token Rotation", NodeType: "documentation", Summary: "Token rotation guide"},
					{ID: nRule, ContextSpaceID: spID, GraphID: gID, Name: "Token Rotation", NodeType: "rule", Summary: "Token rotation guide"},
					{ID: nZero, ContextSpaceID: spID, GraphID: gID, Name: "Billing PDF", NodeType: "documentation", Summary: "Invoice layout"},
				},
			},
		},
	}

	d := discovery.NewDeterministicDiscoverer()
	res, err := d.Discover(context.Background(), input)
	if err != nil {
		t.Fatalf("discover with research profile: %v", err)
	}
	if res.ProfileUsed != discovery.ProfileResearch || res.ProfileSource != discovery.ProfileSourceExplicit {
		t.Fatalf("unexpected profile metadata: %s / %s", res.ProfileUsed, res.ProfileSource)
	}
	if len(res.NodeMatches) != 2 {
		t.Fatalf("zero-match doc node must NOT be promoted by profile; expected 2 matches, got %d", len(res.NodeMatches))
	}
	// Under research profile, documentation ranks ahead of rule on identical base signals.
	if res.NodeMatches[0].ID != nDoc.String() {
		t.Fatalf("expected documentation node ranked first under research profile, got %+v", res.NodeMatches)
	}
	// Unknown explicit profile must fail inside Discover.
	bad := input
	bad.Query.Profile = "magic_mode"
	if _, err := d.Discover(context.Background(), bad); !errors.Is(err, discovery.ErrInvalidProfile) {
		t.Fatalf("expected ErrInvalidProfile from Discover, got %v", err)
	}
}
