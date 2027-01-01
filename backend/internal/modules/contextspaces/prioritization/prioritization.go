package prioritization

import (
	"encoding/json"
	"errors"
	"sort"
	"strings"

	"referenzo/backend/internal/modules/contextspaces/contextpacks"
)

// ErrNegativeBudget is returned when a caller passes a negative token budget.
var ErrNegativeBudget = errors.New("VALIDATION_ERROR: token_budget cannot be negative")

// Priority tiers (lower number = higher priority).
const (
	TierMandatory = 1
	TierTarget    = 2
	TierOptional  = 3
)

// BudgetMetadata reports token-budget state independently of dependency
// completeness_state. char_div_4 is explicitly documented as a heuristic.
type BudgetMetadata struct {
	Requested        int    `json:"requested"`
	Estimated        int    `json:"estimated"`
	Exceeded         bool   `json:"exceeded"`
	Trimmed          bool   `json:"trimmed"`
	EstimatorVersion string `json:"estimator_version"`
	IsExact          bool   `json:"is_exact"`
}

// DependencyUnit represents one target node and its required depends_on closure.
// Units are included or excluded as a whole. Shared dependencies are counted
// once when computing cumulative token estimates.
type DependencyUnit struct {
	OriginTarget     string            `json:"origin_target"`
	RequiredClosure  []string          `json:"required_closure"`
	MaxDepDepth      int               `json:"max_dep_depth"`
	PriorityTier     int               `json:"priority_tier"`
	DiscoveryScore   float64           `json:"discovery_score"`
	InclusionReasons map[string]string `json:"inclusion_reasons"`
	EstimatedTokens  int               `json:"estimated_tokens"`
}

// PrioritizeInput is an assembled, authorized candidate payload.
// P1-D performs zero database, network, MCP, or authorization calls.
type PrioritizeInput struct {
	Payload         contextpacks.CanonicalPayload
	TokenBudget     int                // 0 = unlimited; < 0 = ErrNegativeBudget
	DiscoveryScores map[string]float64 // optional node_id -> normalized [0,1] score
}

// PrioritizeResult contains the structurally valid prioritized payload,
// independent budget metadata, unit breakdown, internally tracked removed node
// IDs (distinguished from authorization filtering), and post-trimming digest.
type PrioritizeResult struct {
	Payload          contextpacks.CanonicalPayload `json:"payload"`
	Budget           BudgetMetadata                `json:"budget"`
	Units            []DependencyUnit              `json:"units"`
	RemovedByBudget  []string                      `json:"-"` // internal; never expose raw denied/trimmed counts indiscriminately
	PostTrimDigest   string                        `json:"post_trim_digest"`
	TokenEstimateDTO contextpacks.TokenEstimateDTO `json:"token_estimate"`
}

// Prioritize enforces indivisible per-target dependency-unit selection within
// TokenBudget while preserving mandatory rules and full graph structural integrity.
func Prioritize(in PrioritizeInput) (PrioritizeResult, error) {
	if in.TokenBudget < 0 {
		return PrioritizeResult{}, ErrNegativeBudget
	}

	itemByID := make(map[string]contextpacks.ResolvedItemDTO, len(in.Payload.Items))
	nodeTokens := make(map[string]int, len(in.Payload.Items))
	for _, it := range in.Payload.Items {
		itemByID[it.NodeID] = it
		nodeTokens[it.NodeID] = estimateItemTokens(it)
	}

	// Nodes referenced by must / must_not mandatory constraints are always Tier 1.
	mandatoryConstraintNodes := make(map[string]bool, len(in.Payload.MandatoryConstraints))
	for _, c := range in.Payload.MandatoryConstraints {
		if c.Policy != "excluded" && (c.Polarity == "must" || c.Polarity == "must_not") {
			mandatoryConstraintNodes[c.NodeID] = true
		}
	}

	// Outgoing depends_on adjacency strictly inside the candidate payload.
	dependsOut := make(map[string][]string)
	for _, r := range in.Payload.Relationships {
		if r.RelationshipType != "depends_on" {
			continue
		}
		if _, ok1 := itemByID[r.SourceNodeID]; !ok1 {
			continue
		}
		if _, ok2 := itemByID[r.TargetNodeID]; !ok2 {
			continue
		}
		dependsOut[r.SourceNodeID] = append(dependsOut[r.SourceNodeID], r.TargetNodeID)
	}
	for src := range dependsOut {
		sort.Strings(dependsOut[src])
	}

	// Build one independent dependency closure per candidate target node.
	// Optional targets do NOT promote their dependencies into globally mandatory units.
	units := buildDependencyUnits(in.Payload.Items, itemByID, dependsOut, mandatoryConstraintNodes, in.DiscoveryScores, nodeTokens)

	// Sort units deterministically:
	//   1. PriorityTier ASC (mandatory -> target -> optional)
	//   2. MaxDepDepth ASC
	//   3. DiscoveryScore DESC
	//   4. OriginTarget ASC (UUID tie-break)
	sort.Slice(units, func(i, j int) bool {
		if units[i].PriorityTier != units[j].PriorityTier {
			return units[i].PriorityTier < units[j].PriorityTier
		}
		if units[i].MaxDepDepth != units[j].MaxDepDepth {
			return units[i].MaxDepDepth < units[j].MaxDepDepth
		}
		if units[i].DiscoveryScore != units[j].DiscoveryScore {
			return units[i].DiscoveryScore > units[j].DiscoveryScore
		}
		return units[i].OriginTarget < units[j].OriginTarget
	})

	surviving := make(map[string]bool, len(in.Payload.Items))
	usedTokens := 0
	exceeded := false
	trimmed := false

	// 0 budget = unlimited: include every unit cleanly.
	if in.TokenBudget == 0 {
		for _, u := range units {
			for _, nid := range u.RequiredClosure {
				if !surviving[nid] {
					surviving[nid] = true
					usedTokens += nodeTokens[nid]
				}
			}
		}
	} else {
		// Pass 1: Always retain ALL Tier 1 (mandatory) units + their required closures.
		for _, u := range units {
			if u.PriorityTier != TierMandatory {
				continue
			}
			for _, nid := range u.RequiredClosure {
				if !surviving[nid] {
					surviving[nid] = true
					usedTokens += nodeTokens[nid]
				}
			}
		}
		if usedTokens > in.TokenBudget {
			exceeded = true
		}

		// Pass 2: Evaluate Tier 2 & Tier 3 units as indivisible wholes.
		// Shared dependencies already in surviving cost 0 incremental tokens.
		if !exceeded {
			for _, u := range units {
				if u.PriorityTier == TierMandatory {
					continue
				}
				incremental := 0
				for _, nid := range u.RequiredClosure {
					if !surviving[nid] {
						incremental += nodeTokens[nid]
					}
				}
				if usedTokens+incremental <= in.TokenBudget {
					for _, nid := range u.RequiredClosure {
						if !surviving[nid] {
							surviving[nid] = true
							usedTokens += nodeTokens[nid]
						}
					}
				} else {
					trimmed = true
				}
			}
		} else {
			for _, it := range in.Payload.Items {
				if !surviving[it.NodeID] {
					trimmed = true
					break
				}
			}
		}
	}

	removed := make([]string, 0)
	for _, it := range in.Payload.Items {
		if !surviving[it.NodeID] {
			removed = append(removed, it.NodeID)
		}
	}
	sort.Strings(removed)
	if len(removed) > 0 {
		trimmed = true
	}

	projected := projectStructuralIntegrity(in.Payload, surviving, removed, exceeded)

	// Recompute token estimate strictly AFTER trimming.
	estimatedTotal, mandatoryEst, optionalEst := 0, 0, 0
	for _, it := range projected.Items {
		tok := estimateItemTokens(it)
		estimatedTotal += tok
		if it.Mandatory {
			mandatoryEst += tok
		} else {
			optionalEst += tok
		}
	}

	budget := BudgetMetadata{
		Requested:        in.TokenBudget,
		Estimated:        estimatedTotal,
		Exceeded:         in.TokenBudget > 0 && estimatedTotal > in.TokenBudget,
		Trimmed:          trimmed,
		EstimatorVersion: contextpacks.EstimatorVersion,
		IsExact:          false,
	}

	tokDTO := contextpacks.TokenEstimateDTO{
		EstimatedTotalTokens:   estimatedTotal,
		MandatoryTokenEstimate: mandatoryEst,
		OptionalTokenEstimate:  optionalEst,
		EstimationMethod:       contextpacks.EstimatorMethod,
		EstimatorVersion:       contextpacks.EstimatorVersion,
		IsExact:                false,
	}

	// Compute delivery digest strictly AFTER prioritization & structural projection.
	type postTrimDigestInput struct {
		CompletenessState contextpacks.CompletenessState `json:"completeness_state"`
		Budget            BudgetMetadata                 `json:"budget"`
		Payload           contextpacks.CanonicalPayload  `json:"payload"`
	}
	_, digest := contextpacks.CanonicalDigest(postTrimDigestInput{
		CompletenessState: projected.CompletenessState,
		Budget:            budget,
		Payload:           projected,
	})

	return PrioritizeResult{
		Payload:          projected,
		Budget:           budget,
		Units:            units,
		RemovedByBudget:  removed,
		PostTrimDigest:   digest,
		TokenEstimateDTO: tokDTO,
	}, nil
}

func buildDependencyUnits(
	items []contextpacks.ResolvedItemDTO,
	itemByID map[string]contextpacks.ResolvedItemDTO,
	dependsOut map[string][]string,
	mandatoryConstraintNodes map[string]bool,
	discoveryScores map[string]float64,
	nodeTokens map[string]int,
) []DependencyUnit {
	units := make([]DependencyUnit, 0, len(items))
	for _, it := range items {
		tier := classifyTier(it, mandatoryConstraintNodes, discoveryScores)
		closure, maxDepth, reasons := computeDependsClosure(it.NodeID, it.SelectionReason, dependsOut)
		est := 0
		for _, nid := range closure {
			est += nodeTokens[nid]
		}
		score := 0.0
		if discoveryScores != nil {
			score = discoveryScores[it.NodeID]
		}
		// Keep unit only for nodes that exist in itemByID (already guaranteed).
		if _, ok := itemByID[it.NodeID]; !ok {
			continue
		}
		units = append(units, DependencyUnit{
			OriginTarget:     it.NodeID,
			RequiredClosure:  closure,
			MaxDepDepth:      maxDepth,
			PriorityTier:     tier,
			DiscoveryScore:   score,
			InclusionReasons: reasons,
			EstimatedTokens:  est,
		})
	}
	return units
}

func classifyTier(it contextpacks.ResolvedItemDTO, mandatoryConstraintNodes map[string]bool, discoveryScores map[string]float64) int {
	if it.Mandatory ||
		mandatoryConstraintNodes[it.NodeID] ||
		it.SelectionReason == "directive_master" ||
		it.SelectionReason == "mandatory_master" ||
		it.SelectionReason == "mandatory_rule" {
		return TierMandatory
	}
	if it.SelectionReason == "selected" {
		return TierTarget
	}
	if discoveryScores != nil && discoveryScores[it.NodeID] > 0 {
		return TierTarget
	}
	return TierOptional
}

func computeDependsClosure(rootID, rootReason string, dependsOut map[string][]string) ([]string, int, map[string]string) {
	type qEntry struct {
		id    string
		depth int
	}
	visited := map[string]bool{rootID: true}
	reasons := map[string]string{rootID: rootReason}
	queue := []qEntry{{id: rootID, depth: 0}}
	maxDepth := 0

	for len(queue) > 0 {
		cur := queue[0]
		queue = queue[1:]
		if cur.depth > maxDepth {
			maxDepth = cur.depth
		}
		for _, next := range dependsOut[cur.id] {
			if visited[next] {
				continue
			}
			visited[next] = true
			reasons[next] = "dependency_depends_on"
			queue = append(queue, qEntry{id: next, depth: cur.depth + 1})
		}
	}

	closure := make([]string, 0, len(visited))
	for id := range visited {
		closure = append(closure, id)
	}
	sort.Strings(closure)
	return closure, maxDepth, reasons
}

func projectStructuralIntegrity(
	src contextpacks.CanonicalPayload,
	surviving map[string]bool,
	removed []string,
	budgetExceeded bool,
) contextpacks.CanonicalPayload {
	// 1. Relationships: BOTH endpoints must survive.
	rels := make([]contextpacks.ResolvedRelDTO, 0, len(src.Relationships))
	survivingRelIDs := make(map[string]bool, len(src.Relationships))
	for _, r := range src.Relationships {
		if surviving[r.SourceNodeID] && surviving[r.TargetNodeID] {
			rels = append(rels, r)
			survivingRelIDs[r.RelationshipID] = true
		}
	}

	// 2. Items: surviving nodes only, with ViaParentID and ViaRelationshipID verified.
	items := make([]contextpacks.ResolvedItemDTO, 0, len(src.Items))
	for _, it := range src.Items {
		if !surviving[it.NodeID] {
			continue
		}
		if it.ViaParentID != nil && !surviving[*it.ViaParentID] {
			it.ViaParentID = nil
		}
		if it.ViaRelationshipID != nil && !survivingRelIDs[*it.ViaRelationshipID] {
			it.ViaRelationshipID = nil
		}
		items = append(items, it)
	}

	// 3. Mandatory constraints: owning node must survive.
	constraints := make([]contextpacks.ConstraintDTO, 0, len(src.MandatoryConstraints))
	for _, c := range src.MandatoryConstraints {
		if surviving[c.NodeID] {
			constraints = append(constraints, c)
		}
	}

	// 4. Assets: owning node must survive.
	assets := make([]contextpacks.ResolvedAssetDTO, 0, len(src.Assets))
	for _, a := range src.Assets {
		if surviving[a.NodeID] {
			assets = append(assets, a)
		}
	}

	// 5. Blockers: BOTH endpoints must survive.
	blockers := make([]contextpacks.BlockerDTO, 0, len(src.Blockers))
	for _, b := range src.Blockers {
		if surviving[b.SourceNodeID] && surviving[b.TargetNodeID] {
			blockers = append(blockers, b)
		}
	}

	// 6. Conflicts: BOTH referenced nodes must survive.
	conflicts := make([]contextpacks.ConflictDTO, 0, len(src.Conflicts))
	for _, cf := range src.Conflicts {
		if surviving[cf.NodeAID] && surviving[cf.NodeBID] {
			conflicts = append(conflicts, cf)
		}
	}

	// 7. Warnings: drop warnings referencing trimmed node IDs; add explicit overflow warning.
	warnings := make([]string, 0, len(src.Warnings)+1)
	for _, w := range src.Warnings {
		mentionsRemoved := false
		for _, badID := range removed {
			if badID != "" && strings.Contains(w, badID) {
				mentionsRemoved = true
				break
			}
		}
		if !mentionsRemoved {
			warnings = append(warnings, w)
		}
	}
	if budgetExceeded {
		warnings = append(warnings, "mandatory context exceeded requested token_budget; all mandatory units were preserved")
	}

	return contextpacks.CanonicalPayload{
		CompletenessState:    src.CompletenessState,
		MandatoryConstraints: constraints,
		Items:                items,
		Relationships:        rels,
		Assets:               assets,
		Blockers:             blockers,
		Conflicts:            conflicts,
		Warnings:             warnings,
	}
}

func estimateItemTokens(it contextpacks.ResolvedItemDTO) int {
	b, _ := json.Marshal(it.ContentDoc)
	return len(b) / 4
}
