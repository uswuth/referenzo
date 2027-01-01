package discovery

import (
	"context"
	"math"
	"sort"
	"strings"
	"unicode"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
)

// DeterministicDiscoverer implements v1.2 zero-LLM, offline-safe, reproducible
// candidate discovery strictly over the already-authorized DiscoveryInput.
// It performs zero database or network access.
type DeterministicDiscoverer struct{}

func NewDeterministicDiscoverer() *DeterministicDiscoverer {
	return &DeterministicDiscoverer{}
}

func (d *DeterministicDiscoverer) Discover(ctx context.Context, input DiscoveryInput) (DiscoveryResult, error) {
	if err := ctx.Err(); err != nil {
		return DiscoveryResult{}, err
	}
	resolvedProfile, err := ResolveProfile(input.Query.Profile, input.Query.Task)
	if err != nil {
		return DiscoveryResult{}, err
	}
	profileCfg, _ := LookupProfileConfig(resolvedProfile.ProfileUsed)

	if len(input.Spaces) == 0 {
		return DiscoveryResult{}, ErrNoConfidentContextMatch
	}

	minSpaceScore := input.Query.MinSpaceScore
	if minSpaceScore <= 0 {
		minSpaceScore = DefaultMinConfidentSpaceScore
	}
	minSep := input.Query.MinSpaceSeparation
	if minSep <= 0 {
		minSep = DefaultMinSpaceSeparation
	}

	taskNorm, taskTokens := normalizeText(input.Query.Task)
	explicitDirs := make(map[uuid.UUID]bool, len(input.Query.ExplicitDirectiveIDs))
	for _, id := range input.Query.ExplicitDirectiveIDs {
		explicitDirs[id] = true
	}
	explicitNodes := make(map[uuid.UUID]bool, len(input.Query.ExplicitNodeIDs))
	for _, id := range input.Query.ExplicitNodeIDs {
		explicitNodes[id] = true
	}
	queryTags := make(map[string]bool, len(input.Query.Tags))
	for _, t := range input.Query.Tags {
		nt := strings.ToLower(strings.TrimSpace(t))
		if nt != "" {
			queryTags[nt] = true
		}
	}

	type scoredSpace struct {
		space       UniverseSpace
		candidate   SpaceCandidate
		dirMatches  []CandidateMatch
		nodeMatches []CandidateMatch
	}

	evaluated := make([]scoredSpace, 0, len(input.Spaces))
	for _, sp := range input.Spaces {
		if err := ctx.Err(); err != nil {
			return DiscoveryResult{}, err
		}
		if sp.WorkspaceID != input.WorkspaceID {
			continue
		}
		if input.Query.SpaceID != nil && sp.ID != *input.Query.SpaceID {
			continue
		}

		dirMatches := scoreDirectives(sp, taskNorm, taskTokens, explicitDirs)
		nodeMatches, nodeScores := scoreNodes(sp, taskNorm, taskTokens, explicitNodes, queryTags, profileCfg)

		// Apply strictly intra-Space dependency neighbor bonus.
		nodeMatches = applyDependencyNeighborBonus(sp, nodeMatches, nodeScores)

		// Space score = aggregated max entity signal + secondary bonus from space metadata.
		spaceSignals := make([]float64, 0, 4)
		spaceReasons := make([]string, 0, 4)

		spNameNorm, spNameToks := normalizeText(sp.Name)
		spDescNorm, spDescToks := normalizeText(sp.Description)
		if taskNorm != "" && spNameNorm != "" && (strings.Contains(taskNorm, spNameNorm) || strings.Contains(spNameNorm, taskNorm)) {
			spaceSignals = append(spaceSignals, WeightExactDirectiveName)
			spaceReasons = append(spaceReasons, "space_name_match")
		} else if hasTokenOverlap(taskTokens, spNameToks) {
			spaceSignals = append(spaceSignals, WeightPartialTokenMatch)
			spaceReasons = append(spaceReasons, "space_name_token")
		}
		if taskNorm != "" && hasTokenOverlap(taskTokens, spDescToks) && spDescNorm != "" {
			spaceSignals = append(spaceSignals, WeightPartialTokenMatch)
			spaceReasons = append(spaceReasons, "space_description_token")
		}

		if len(dirMatches) > 0 {
			spaceSignals = append(spaceSignals, dirMatches[0].RawScore)
			spaceReasons = append(spaceReasons, "top_directive_match")
		}
		if len(nodeMatches) > 0 {
			spaceSignals = append(spaceSignals, nodeMatches[0].RawScore)
			spaceReasons = append(spaceReasons, "top_node_match")
		}

		rawSpace, normSpace := aggregateScores(spaceSignals)
		if normSpace <= 0 {
			continue
		}

		evaluated = append(evaluated, scoredSpace{
			space: sp,
			candidate: SpaceCandidate{
				SpaceID:  sp.ID.String(),
				Name:     sp.Name,
				RawScore: rawSpace,
				Score:    normSpace,
				Reasons:  spaceReasons,
			},
			dirMatches:  dirMatches,
			nodeMatches: nodeMatches,
		})
	}

	if len(evaluated) == 0 {
		return DiscoveryResult{}, ErrNoConfidentContextMatch
	}

	sort.Slice(evaluated, func(i, j int) bool {
		if evaluated[i].candidate.Score != evaluated[j].candidate.Score {
			return evaluated[i].candidate.Score > evaluated[j].candidate.Score
		}
		return evaluated[i].candidate.SpaceID < evaluated[j].candidate.SpaceID
	})

	top := evaluated[0]
	// Confidence policy: threshold first, separation second, UUID tie-break only after confidence.
	if input.Query.SpaceID == nil {
		if top.candidate.Score < minSpaceScore {
			return DiscoveryResult{}, ErrNoConfidentContextMatch
		}
		if len(evaluated) >= 2 && (top.candidate.Score-evaluated[1].candidate.Score) < minSep {
			return DiscoveryResult{}, ErrNoConfidentContextMatch
		}
	}

	rankings := make([]SpaceCandidate, 0, len(evaluated))
	for _, ev := range evaluated {
		rankings = append(rankings, ev.candidate)
	}

	dirIDs := make([]string, 0, len(top.dirMatches))
	for _, dm := range top.dirMatches {
		dirIDs = append(dirIDs, dm.ID)
	}
	nodeIDs := make([]string, 0, len(top.nodeMatches))
	for _, nm := range top.nodeMatches {
		nodeIDs = append(nodeIDs, nm.ID)
	}

	// Preserve structured Directive roots vs explicit node selections.
	scope := contextpacks.ScopeSelectedNodes
	if len(dirIDs) > 0 && len(nodeIDs) == 0 {
		scope = contextpacks.ScopeDirectives
	} else if len(dirIDs) > 0 && len(top.dirMatches) > 0 {
		topDirScore := top.dirMatches[0].Score
		var topNodeScore float64
		if len(top.nodeMatches) > 0 {
			topNodeScore = top.nodeMatches[0].Score
		}
		if topDirScore >= topNodeScore {
			scope = contextpacks.ScopeDirectives
		}
	}

	return DiscoveryResult{
		Method:             MethodDeterministicV1,
		WorkspaceID:        input.WorkspaceID.String(),
		ProfileUsed:        resolvedProfile.ProfileUsed,
		ProfileSource:      resolvedProfile.ProfileSource,
		SelectedSpaceID:    top.candidate.SpaceID,
		SelectedSpaceScore: top.candidate.Score,
		RecommendedScope:   scope,
		DirectiveIDs:       dirIDs,
		SelectedNodeIDs:    nodeIDs,
		FullSpace:          false,
		DirectiveMatches:   top.dirMatches,
		NodeMatches:        top.nodeMatches,
		SpaceRankings:      rankings,
	}, nil
}

func scoreDirectives(sp UniverseSpace, taskNorm string, taskTokens map[string]struct{}, explicitDirs map[uuid.UUID]bool) []CandidateMatch {
	out := make([]CandidateMatch, 0)
	for _, dir := range sp.Directives {
		signals := make([]float64, 0, 4)
		reasons := make([]string, 0, 4)

		if explicitDirs[dir.ID] {
			signals = append(signals, WeightExplicitDirectiveID)
			reasons = append(reasons, "explicit_directive_id")
		}
		nameNorm, nameToks := normalizeText(dir.Name)
		if taskNorm != "" && nameNorm != "" && (taskNorm == nameNorm || strings.Contains(taskNorm, nameNorm)) {
			signals = append(signals, WeightExactDirectiveName)
			reasons = append(reasons, "exact_directive_name")
		} else if hasTokenOverlap(taskTokens, nameToks) {
			signals = append(signals, WeightPartialTokenMatch)
			reasons = append(reasons, "directive_name_token")
		}
		descNorm, descToks := normalizeText(dir.Description)
		if taskNorm != "" && descNorm != "" && hasTokenOverlap(taskTokens, descToks) {
			signals = append(signals, WeightDirectiveDescription)
			reasons = append(reasons, "directive_description")
		}

		raw, normScore := aggregateScores(signals)
		if normScore <= 0 {
			continue
		}
		out = append(out, CandidateMatch{
			Kind:     "directive",
			ID:       dir.ID.String(),
			SpaceID:  sp.ID.String(),
			Name:     dir.Name,
			RawScore: raw,
			Score:    normScore,
			Reasons:  reasons,
		})
	}
	sortMatches(out)
	return out
}

func scoreNodes(sp UniverseSpace, taskNorm string, taskTokens map[string]struct{}, explicitNodes map[uuid.UUID]bool, queryTags map[string]bool, profileCfg ProfileConfig) ([]CandidateMatch, map[uuid.UUID][]float64) {
	out := make([]CandidateMatch, 0)
	rawSignalsByID := make(map[uuid.UUID][]float64, len(sp.Nodes))

	for _, n := range sp.Nodes {
		signals := make([]float64, 0, 5)
		reasons := make([]string, 0, 5)
		hasSummary := false
		hasDesc := false

		if explicitNodes[n.ID] {
			signals = append(signals, WeightExplicitNodeID)
			reasons = append(reasons, "explicit_node_id")
		}
		nameNorm, nameToks := normalizeText(n.Name)
		if taskNorm != "" && nameNorm != "" && (taskNorm == nameNorm || strings.Contains(taskNorm, nameNorm)) {
			signals = append(signals, WeightExactNodeTitle)
			reasons = append(reasons, "exact_node_title")
		} else if hasTokenOverlap(taskTokens, nameToks) {
			signals = append(signals, WeightPartialTokenMatch)
			reasons = append(reasons, "node_title_token")
		}
		sumNorm, sumToks := normalizeText(n.Summary)
		if taskNorm != "" && sumNorm != "" && hasTokenOverlap(taskTokens, sumToks) {
			signals = append(signals, WeightNodeSummary)
			reasons = append(reasons, "node_summary")
			hasSummary = true
		} else {
			descNorm, descToks := normalizeText(n.Description)
			if taskNorm != "" && descNorm != "" && hasTokenOverlap(taskTokens, descToks) {
				signals = append(signals, WeightPartialTokenMatch)
				reasons = append(reasons, "node_description_token")
				hasDesc = true
			}
		}
		for _, t := range n.Tags {
			nt := strings.ToLower(strings.TrimSpace(t))
			if nt == "" {
				continue
			}
			_, inTask := taskTokens[nt]
			if queryTags[nt] || inTask {
				signals = append(signals, WeightTagMatch)
				reasons = append(reasons, "tag_match")
				break
			}
		}

		rawSignalsByID[n.ID] = signals
		raw, normScore := aggregateScores(signals)
		if normScore <= 0 {
			continue
		}
		// Apply bounded profile weighting modifier (never creates a match from 0).
		if bonus := profileNodeBonus(profileCfg, n.NodeType, hasSummary, hasDesc); bonus > 0 {
			raw = math.Min(raw+bonus, MaxRawScore)
			normScore = math.Max(0, math.Min(raw/MaxRawScore, 1.0))
			reasons = append(reasons, "profile_weight_"+string(profileCfg.ID))
		}
		out = append(out, CandidateMatch{
			Kind:     "node",
			ID:       n.ID.String(),
			SpaceID:  sp.ID.String(),
			Name:     n.Name,
			RawScore: raw,
			Score:    normScore,
			Reasons:  reasons,
		})
	}
	sortMatches(out)
	return out, rawSignalsByID
}

func applyDependencyNeighborBonus(sp UniverseSpace, matches []CandidateMatch, rawSignalsByID map[uuid.UUID][]float64) []CandidateMatch {
	if len(matches) == 0 || len(sp.Relationships) == 0 {
		return matches
	}
	matchByID := make(map[uuid.UUID]int, len(matches))
	nodeByID := make(map[uuid.UUID]UniverseNode, len(sp.Nodes))
	for i, m := range matches {
		if id, err := uuid.Parse(m.ID); err == nil {
			matchByID[id] = i
		}
	}
	for _, n := range sp.Nodes {
		nodeByID[n.ID] = n
	}

	boosted := make(map[uuid.UUID]bool)
	for _, rel := range sp.Relationships {
		if rel.ContextSpaceID != sp.ID || rel.GraphID != sp.GraphID {
			continue
		}
		srcMatched := false
		if _, ok := matchByID[rel.SourceNodeID]; ok {
			srcMatched = true
		}
		tgtMatched := false
		if _, ok := matchByID[rel.TargetNodeID]; ok {
			tgtMatched = true
		}
		if srcMatched && !tgtMatched {
			if _, ok := nodeByID[rel.TargetNodeID]; ok {
				boosted[rel.TargetNodeID] = true
			}
		} else if tgtMatched && !srcMatched {
			if _, ok := nodeByID[rel.SourceNodeID]; ok {
				boosted[rel.SourceNodeID] = true
			}
		}
	}

	for id := range boosted {
		n := nodeByID[id]
		sigs := append([]float64(nil), rawSignalsByID[id]...)
		sigs = append(sigs, WeightDependencyNeighbor)
		raw, normScore := aggregateScores(sigs)
		if idx, exists := matchByID[id]; exists {
			matches[idx].RawScore = raw
			matches[idx].Score = normScore
			matches[idx].Reasons = append(matches[idx].Reasons, "dependency_neighbor")
		} else {
			matches = append(matches, CandidateMatch{
				Kind:     "node",
				ID:       n.ID.String(),
				SpaceID:  sp.ID.String(),
				Name:     n.Name,
				RawScore: raw,
				Score:    normScore,
				Reasons:  []string{"dependency_neighbor"},
			})
		}
	}
	sortMatches(matches)
	return matches
}

// aggregateScores applies the frozen v1.2 capped aggregation contract:
// raw = max(signal) + min(sum(other_signals) * 0.25, 20.0)
// normalized = clamp(raw / 120.0, 0.0, 1.0)
func aggregateScores(signals []float64) (float64, float64) {
	if len(signals) == 0 {
		return 0, 0
	}
	maxVal := 0.0
	sumAll := 0.0
	for _, s := range signals {
		if s > maxVal {
			maxVal = s
		}
		sumAll += s
	}
	otherSum := sumAll - maxVal
	bonus := math.Min(otherSum*SecondaryBonusRate, SecondaryBonusCap)
	raw := math.Min(maxVal+bonus, MaxRawScore)
	normScore := math.Max(0, math.Min(raw/MaxRawScore, 1.0))
	return raw, normScore
}

func sortMatches(matches []CandidateMatch) {
	sort.Slice(matches, func(i, j int) bool {
		if matches[i].Score != matches[j].Score {
			return matches[i].Score > matches[j].Score
		}
		return matches[i].ID < matches[j].ID
	})
}

func normalizeText(raw string) (string, map[string]struct{}) {
	nfkc := strings.ToLower(norm.NFKC.String(raw))
	var b strings.Builder
	for _, r := range nfkc {
		if r < 128 && unicode.IsPunct(r) {
			b.WriteByte(' ')
		} else {
			b.WriteRune(r)
		}
	}
	fields := strings.Fields(b.String())
	kept := make([]string, 0, len(fields))
	tokens := make(map[string]struct{}, len(fields))
	for _, f := range fields {
		if len(f) < 3 {
			continue
		}
		kept = append(kept, f)
		tokens[f] = struct{}{}
	}
	return strings.Join(kept, " "), tokens
}

func hasTokenOverlap(a, b map[string]struct{}) bool {
	if len(a) == 0 || len(b) == 0 {
		return false
	}
	for tok := range a {
		if _, ok := b[tok]; ok {
			return true
		}
	}
	return false
}
