package discovery

import (
	"errors"
	"fmt"
	"strings"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
)

// ProfileID identifies one of the five canonical Context Profiles.
type ProfileID string

const (
	ProfileDevelopment ProfileID = "development"
	ProfileDebugging   ProfileID = "debugging"
	ProfilePlanning    ProfileID = "planning"
	ProfileReview      ProfileID = "review"
	ProfileResearch    ProfileID = "research"
)

// ProfileSource reports how ResolvedProfile was determined.
type ProfileSource string

const (
	ProfileSourceExplicit ProfileSource = "explicit"
	ProfileSourceInferred ProfileSource = "inferred"
	ProfileSourceDefault  ProfileSource = "default"
)

// ErrInvalidProfile is returned when an explicit profile parameter is unknown.
// Unknown explicit profiles never silently fall back.
var ErrInvalidProfile = errors.New("VALIDATION_ERROR: unknown context profile")

// ProfileConfig defines immutable, bounded weighting modifiers for discovery
// ranking. Profiles cannot alter authorization or mandatory inclusion.
type ProfileConfig struct {
	ID              ProfileID
	PreferredTypes  map[string]float64 // additive raw bonus (bounded <= MaxProfileBonus)
	SummaryBoost    float64
	DescBoost       float64
	MaxProfileBonus float64
}

// ResolvedProfile is the canonical provenance record for profile selection.
type ResolvedProfile struct {
	ProfileUsed   ProfileID     `json:"profile_used"`
	ProfileSource ProfileSource `json:"profile_source"`
}

// ProfileDigestPayload produces the deterministic canonical JSON and sha256
// digest contribution for profile provenance.
func (rp ResolvedProfile) Digest() (string, string) {
	return contextpacks.CanonicalDigest(rp)
}

var canonicalProfiles = map[ProfileID]ProfileConfig{
	ProfileDevelopment: {
		ID: ProfileDevelopment,
		PreferredTypes: map[string]float64{
			"rule":        4.0,
			"requirement": 3.0,
			"design":      2.0,
		},
		SummaryBoost:    1.0,
		DescBoost:       1.0,
		MaxProfileBonus: 6.0,
	},
	ProfileDebugging: {
		ID: ProfileDebugging,
		PreferredTypes: map[string]float64{
			"rule":          3.0,
			"reference":     4.0,
			"documentation": 2.0,
		},
		SummaryBoost:    2.0,
		DescBoost:       1.0,
		MaxProfileBonus: 6.0,
	},
	ProfilePlanning: {
		ID: ProfilePlanning,
		PreferredTypes: map[string]float64{
			"requirement": 5.0,
			"feature":     4.0,
			"design":      3.0,
			"rule":        3.0,
		},
		SummaryBoost:    1.0,
		DescBoost:       2.0,
		MaxProfileBonus: 6.0,
	},
	ProfileReview: {
		ID: ProfileReview,
		PreferredTypes: map[string]float64{
			"rule":          5.0,
			"requirement":   3.0,
			"documentation": 2.0,
		},
		SummaryBoost:    1.0,
		DescBoost:       1.0,
		MaxProfileBonus: 6.0,
	},
	ProfileResearch: {
		ID: ProfileResearch,
		PreferredTypes: map[string]float64{
			"documentation": 5.0,
			"reference":     5.0,
		},
		SummaryBoost:    2.0,
		DescBoost:       2.0,
		MaxProfileBonus: 6.0,
	},
}

// LookupProfileConfig returns a copy of the immutable config for a canonical profile.
func LookupProfileConfig(id ProfileID) (ProfileConfig, bool) {
	cfg, ok := canonicalProfiles[id]
	if !ok {
		return ProfileConfig{}, false
	}
	typesCopy := make(map[string]float64, len(cfg.PreferredTypes))
	for k, v := range cfg.PreferredTypes {
		typesCopy[k] = v
	}
	cfg.PreferredTypes = typesCopy
	return cfg, true
}

// ResolveProfile enforces the strict v1.2 precedence order:
//  1. Valid explicit profile   -> profile_source = "explicit"
//  2. Invalid explicit profile -> ErrInvalidProfile (VALIDATION_ERROR)
//  3. Missing explicit profile -> deterministic task inference ("inferred")
//  4. No confident inference   -> ProfileDevelopment ("default")
func ResolveProfile(explicit string, task string) (ResolvedProfile, error) {
	trimmed := strings.ToLower(strings.TrimSpace(explicit))
	if trimmed != "" {
		pid := ProfileID(trimmed)
		if _, ok := canonicalProfiles[pid]; !ok {
			return ResolvedProfile{}, fmt.Errorf("%w: %q", ErrInvalidProfile, explicit)
		}
		return ResolvedProfile{
			ProfileUsed:   pid,
			ProfileSource: ProfileSourceExplicit,
		}, nil
	}

	if inferred, ok := inferProfileFromTask(task); ok {
		return ResolvedProfile{
			ProfileUsed:   inferred,
			ProfileSource: ProfileSourceInferred,
		}, nil
	}
	return ResolvedProfile{
		ProfileUsed:   ProfileDevelopment,
		ProfileSource: ProfileSourceDefault,
	}, nil
}

// inferProfileFromTask performs deterministic, zero-LLM keyword classification
// with explicit signal precedence. Ambiguous ties fall back to default (false).
func inferProfileFromTask(task string) (ProfileID, bool) {
	_, tokens := normalizeText(task)
	if len(tokens) == 0 {
		return "", false
	}

	profileKeywords := []struct {
		id    ProfileID
		words []string
	}{
		{ProfileDebugging, []string{"debug", "debugging", "fix", "bug", "error", "crash", "failure", "troubleshoot", "trace", "regression", "panic"}},
		{ProfileReview, []string{"review", "audit", "security", "lint", "verify", "verification", "compliance", "vulnerability", "leak", "quality"}},
		{ProfilePlanning, []string{"plan", "planning", "design", "architect", "architecture", "roadmap", "spec", "specification", "proposal", "requirement"}},
		{ProfileResearch, []string{"research", "investigate", "explore", "compare", "evaluate", "benchmark", "docs", "documentation", "reference"}},
		{ProfileDevelopment, []string{"implement", "build", "create", "add", "develop", "refactor", "endpoint", "migration", "code", "feature"}},
	}

	bestID := ProfileID("")
	bestScore := 0
	secondScore := 0

	for _, pk := range profileKeywords {
		score := 0
		for _, w := range pk.words {
			if _, ok := tokens[w]; ok {
				score++
			}
		}
		if score > bestScore {
			secondScore = bestScore
			bestScore = score
			bestID = pk.id
		} else if score > secondScore {
			secondScore = score
		}
	}

	// Require at least one match and strict lead (no ambiguous tie).
	if bestScore == 0 || bestScore == secondScore {
		return "", false
	}
	return bestID, true
}

// profileNodeBonus computes the bounded additive raw bonus for a matched node.
// Never creates a match out of a zero-match node (caller checks baseRaw > 0).
func profileNodeBonus(cfg ProfileConfig, nodeType string, hasSummary, hasDesc bool) float64 {
	bonus := 0.0
	if w, ok := cfg.PreferredTypes[strings.ToLower(strings.TrimSpace(nodeType))]; ok {
		bonus += w
	}
	if hasSummary {
		bonus += cfg.SummaryBoost
	}
	if hasDesc {
		bonus += cfg.DescBoost
	}
	if bonus > cfg.MaxProfileBonus {
		return cfg.MaxProfileBonus
	}
	return bonus
}
