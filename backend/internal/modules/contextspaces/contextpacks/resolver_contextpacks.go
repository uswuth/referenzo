package contextpacks

import (
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"
	"unicode"

	"github.com/google/uuid"
	"golang.org/x/text/unicode/norm"

	"referenzo/backend/internal/modules/contextspaces/content"
	"referenzo/backend/internal/shared"
)

const (
	DefaultMaxHops      = 2
	HardCapMaxHops      = 3
	ConflictAlgoVersion = "v1"
	EstimatorMethod     = "char_div_4"
	EstimatorVersion    = "v1"
	JaccardThreshold    = 0.60
)

var (
	ErrArchivedNodeSelected      = errors.New("cannot select archived node as starting node")
	ErrStartingNodeNotFound      = errors.New("starting node not found or not accessible in context space")
	ErrDependencyDepthExceeded   = errors.New("mandatory depends_on chain exceeded max_hops")
	ErrInvalidSelectionScope     = errors.New("invalid selection_scope")
	ErrDirectiveNotFound         = errors.New("directive not found in context space")
	ErrArchivedDirectiveSelected = errors.New("cannot select archived directive")
)

// SelectionScope controls how starting roots are derived for the single Resolve engine.
// Empty string defaults to ScopeSelectedNodes for full backward compatibility.
type SelectionScope string

const (
	ScopeSelectedNodes SelectionScope = "selected_node_ids"
	ScopeDirectives    SelectionScope = "directive_ids"
	ScopeFullSpace     SelectionScope = "full_space"
)

// Recipe is the saved selection & resolution configuration for a Context Pack.
type Recipe struct {
	SelectionScope      SelectionScope `json:"selection_scope,omitempty"`
	SelectedNodeIDs     []string       `json:"selected_node_ids,omitempty"`
	DirectiveIDs        []string       `json:"directive_ids,omitempty"`
	IncludedOptionalIDs []string       `json:"included_optional_ids,omitempty"`
	ExcludedOptionalIDs []string       `json:"excluded_optional_ids,omitempty"`
	MaxHops             int            `json:"max_hops,omitempty"`
	IncludeDeprecated   bool           `json:"include_deprecated,omitempty"`
}

// ResolveInput is a pure, in-memory snapshot of one Context Space graph.
// Keeping resolution pure lets both Preview and Snapshot creation reuse it cleanly.
type ResolveInput struct {
	WorkspaceID        uuid.UUID
	ContextSpaceID     uuid.UUID
	GraphID            uuid.UUID
	GraphVersion       int64
	SpaceVersion       int64
	AuthorityEpoch     int64
	SyncRevision       int64
	Recipe             Recipe
	AcknowledgeTrunc   bool
	Nodes              []SnapshotNodeInput
	Relationships      []SnapshotRelInput
	Directives         []SnapshotDirInput
	Assets             []SnapshotAssetInput
	AssetLinks         []SnapshotAssetLinkInput
	AuthorizedNodeIDs  map[uuid.UUID]bool // nil = unrestricted (human admin)
}

type SnapshotNodeInput struct {
	ID                uuid.UUID
	ContextSpaceID    uuid.UUID
	GraphID           uuid.UUID
	DirectiveID       uuid.UUID
	ParentID          *uuid.UUID
	Name              string
	NodeType          string
	Summary           string
	ContentDoc        string
	ContentSchemaVer  int
	ContentHash       string
	IsMasterNode      bool
	VerificationState string
	Status            string
	NodeVersion       int64
}

type SnapshotRelInput struct {
	ID                  uuid.UUID
	ContextSpaceID      uuid.UUID
	GraphID             uuid.UUID
	SourceNodeID        uuid.UUID
	TargetNodeID        uuid.UUID
	RelationshipType    string
	Label               string
	RelationshipVersion int64
}

type SnapshotDirInput struct {
	ID               uuid.UUID
	ContextSpaceID   uuid.UUID
	GraphID          uuid.UUID
	MasterNodeID     uuid.UUID
	Name             string
	Status           string
	DirectiveVersion int64
}

type SnapshotAssetInput struct {
	ID             uuid.UUID
	ContextSpaceID uuid.UUID
	FileName       string
	MimeType       string
	ByteSize       int64
	SHA256Checksum string
	AssetVersion   int64
	Status         string
}

type SnapshotAssetLinkInput struct {
	ContextSpaceID uuid.UUID
	AssetID        uuid.UUID
	NodeID         uuid.UUID
	ComponentID    uuid.UUID
}

type ResolvedItemDTO struct {
	NodeID               string         `json:"node_id"`
	NodeVersion          int64          `json:"node_version"`
	DirectiveID          string         `json:"directive_id"`
	DirectiveName        string         `json:"directive_name"`
	Name                 string         `json:"name"`
	NodeType             string         `json:"node_type"`
	VerificationState    string         `json:"verification_state"`
	SelectionReason      string         `json:"selection_reason"`
	ViaRelationshipID    *string        `json:"via_relationship_id,omitempty"`
	ViaParentID          *string        `json:"via_parent_id,omitempty"`
	Depth                int            `json:"depth"`
	Mandatory            bool           `json:"mandatory"`
	ExclusionImpact      string         `json:"exclusion_impact"`
	ContentSchemaVersion int            `json:"content_schema_version"`
	ContentDoc           map[string]any `json:"content_doc"`
}

type ResolvedRelDTO struct {
	RelationshipID      string `json:"relationship_id"`
	SourceNodeID        string `json:"source_node_id"`
	TargetNodeID        string `json:"target_node_id"`
	RelationshipType    string `json:"relationship_type"`
	Label               string `json:"label,omitempty"`
	RelationshipVersion int64  `json:"relationship_version"`
}

type ResolvedAssetDTO struct {
	AssetID        string `json:"asset_id"`
	NodeID         string `json:"node_id"`
	ComponentID    string `json:"component_id"`
	FileName       string `json:"file_name"`
	MimeType       string `json:"mime_type"`
	ByteSize       int64  `json:"byte_size"`
	SHA256Checksum string `json:"sha256_checksum"`
	AssetVersion   int64  `json:"asset_version"`
}

type BlockerDTO struct {
	SourceNodeID string `json:"source_node_id"`
	TargetNodeID string `json:"target_node_id"`
	Label        string `json:"label,omitempty"`
}

type OptionalCandidateDTO struct {
	NodeID           string `json:"node_id"`
	DirectiveID      string `json:"directive_id"`
	Name             string `json:"name"`
	RelationshipType string `json:"relationship_type"`
	ViaNodeID        string `json:"via_node_id"`
	Included         bool   `json:"included"`
}

type ConstraintDTO struct {
	NodeID            string `json:"node_id"`
	NodeVersion       int64  `json:"node_version"`
	ComponentID       string `json:"component_id"`
	Polarity          string `json:"polarity"`
	Policy            string `json:"policy"`
	VerificationState string `json:"verification_state"`
	Statement         string `json:"statement"`
}

type ConflictDTO struct {
	Severity      string  `json:"severity"` // definite_conflict | potential_conflict
	AlgoVersion   string  `json:"algo_version"`
	NodeAID       string  `json:"node_a_id"`
	ComponentAID  string  `json:"component_a_id"`
	PolarityA     string  `json:"polarity_a"`
	StatementA    string  `json:"statement_a"`
	NodeBID       string  `json:"node_b_id"`
	ComponentBID  string  `json:"component_b_id"`
	PolarityB     string  `json:"polarity_b"`
	StatementB    string  `json:"statement_b"`
	TokenJaccard  float64 `json:"token_jaccard"`
}

type TruncatedFrontierDTO struct {
	StartingNodeID string `json:"starting_node_id"`
	FrontierNodeID string `json:"frontier_node_id"`
	TargetNodeID   string `json:"target_node_id"`
	MinDepth       int    `json:"min_depth"`
}

type TokenEstimateDTO struct {
	EstimatedTotalTokens  int    `json:"estimated_total_tokens"`
	MandatoryTokenEstimate int   `json:"mandatory_token_estimate"`
	OptionalTokenEstimate int    `json:"optional_token_estimate"`
	EstimationMethod      string `json:"estimation_method"`
	EstimatorVersion      string `json:"estimator_version"`
	IsExact               bool   `json:"is_exact"`
}

// CanonicalPayload is the exact deterministic structure hashed into
// canonical_snapshot_digest (excludes request-time timestamps & UI annotations).
type CanonicalPayload struct {
	CompletenessState    CompletenessState `json:"completeness_state"`
	MandatoryConstraints []ConstraintDTO   `json:"mandatory_constraints"`
	Items                []ResolvedItemDTO `json:"items"`
	Relationships        []ResolvedRelDTO  `json:"relationships"`
	Assets               []ResolvedAssetDTO `json:"assets"`
	Blockers             []BlockerDTO      `json:"blockers"`
	Conflicts            []ConflictDTO     `json:"conflicts"`
	Warnings             []string          `json:"warnings"`
}

// ResolveResult holds the preview DTO, canonical JSON/digest, and normalized ref rows.
type ResolveResult struct {
	CompletenessState       CompletenessState
	CanonicalSnapshotDigest string
	PayloadJSON             string
	TokenEstimate           TokenEstimateDTO
	TokenEstimateJSON       string
	Payload                 CanonicalPayload
	OptionalCandidates      []OptionalCandidateDTO
	TruncatedFrontiers      []TruncatedFrontierDTO
	NodeRefs                []ContextPackNodeRef
	RelationshipRefs        []ContextPackRelationshipRef
	AssetRefs               []ContextPackAssetRef
	DirectiveRefs           []ContextPackDirectiveRef
}

type pickedNode struct {
	node      SnapshotNodeInput
	reason    string
	viaRelID  *uuid.UUID
	viaParID  *uuid.UUID
	depth     int
	mandatory bool
}

func Resolve(in ResolveInput) (*ResolveResult, error) {
	maxHops := in.Recipe.MaxHops
	if maxHops <= 0 {
		maxHops = DefaultMaxHops
	}
	if maxHops > HardCapMaxHops {
		maxHops = HardCapMaxHops
	}

	canAccess := func(id uuid.UUID) bool {
		if in.AuthorizedNodeIDs == nil {
			return true
		}
		return in.AuthorizedNodeIDs[id]
	}

	nodeMap := make(map[uuid.UUID]SnapshotNodeInput, len(in.Nodes))
	for _, n := range in.Nodes {
		if n.ContextSpaceID == in.ContextSpaceID && n.GraphID == in.GraphID {
			nodeMap[n.ID] = n
		}
	}
	dirMap := make(map[uuid.UUID]SnapshotDirInput, len(in.Directives))
	for _, d := range in.Directives {
		if d.ContextSpaceID == in.ContextSpaceID && d.GraphID == in.GraphID {
			dirMap[d.ID] = d
		}
	}
	assetMap := make(map[uuid.UUID]SnapshotAssetInput, len(in.Assets))
	for _, a := range in.Assets {
		if a.ContextSpaceID == in.ContextSpaceID {
			assetMap[a.ID] = a
		}
	}

	// Outgoing edges indexed by source node (strictly intra-graph).
	outgoing := make(map[uuid.UUID][]SnapshotRelInput)
	for _, r := range in.Relationships {
		if r.ContextSpaceID != in.ContextSpaceID || r.GraphID != in.GraphID {
			continue
		}
		if _, ok1 := nodeMap[r.SourceNodeID]; !ok1 {
			continue
		}
		if _, ok2 := nodeMap[r.TargetNodeID]; !ok2 {
			continue
		}
		outgoing[r.SourceNodeID] = append(outgoing[r.SourceNodeID], r)
	}
	for src := range outgoing {
		sort.Slice(outgoing[src], func(i, j int) bool {
			if outgoing[src][i].RelationshipType != outgoing[src][j].RelationshipType {
				return outgoing[src][i].RelationshipType < outgoing[src][j].RelationshipType
			}
			if outgoing[src][i].TargetNodeID != outgoing[src][j].TargetNodeID {
				return outgoing[src][i].TargetNodeID.String() < outgoing[src][j].TargetNodeID.String()
			}
			return outgoing[src][i].ID.String() < outgoing[src][j].ID.String()
		})
	}

	// Derive normalized starting roots and hierarchy children according to SelectionScope.
	// Empty scope defaults to ScopeSelectedNodes for exact backward compatibility.
	roots, err := deriveSelectionRoots(in.Recipe, nodeMap, dirMap, canAccess)
	if err != nil {
		return nil, err
	}
	startingIDs := roots.startingIDs

	includedOpt := parseUUIDSet(in.Recipe.IncludedOptionalIDs)
	excludedOpt := parseUUIDSet(in.Recipe.ExcludedOptionalIDs)

	picked := make(map[uuid.UUID]*pickedNode)
	warnings := make([]string, 0)
	warnSeen := make(map[string]bool)
	addWarning := func(w string) {
		if !warnSeen[w] {
			warnSeen[w] = true
			warnings = append(warnings, w)
		}
	}

	recordPick := func(n SnapshotNodeInput, reason string, viaRel, viaPar *uuid.UUID, depth int, mandatory bool) {
		existing, ok := picked[n.ID]
		if !ok {
			picked[n.ID] = &pickedNode{
				node:      n,
				reason:    reason,
				viaRelID:  viaRel,
				viaParID:  viaPar,
				depth:     depth,
				mandatory: mandatory,
			}
			return
		}
		if depth < existing.depth {
			existing.depth = depth
			existing.viaRelID = viaRel
			existing.viaParID = viaPar
		}
		if mandatory {
			existing.mandatory = true
		}
		if (reason == "selected" && existing.reason != "selected") ||
			(reason == "directive_master" && existing.reason != "selected" && existing.reason != "directive_master") {
			existing.reason = reason
		}
	}

	// 1. Add starting roots at depth 0, owning Directive Master Nodes, and mandatory ancestors.
	for _, startID := range startingIDs {
		startNode := nodeMap[startID]
		rootReason := roots.rootReasons[startID]
		if rootReason == "" {
			rootReason = "selected"
		}
		recordPick(startNode, rootReason, nil, nil, 0, true)

		if d, ok := dirMap[startNode.DirectiveID]; ok {
			if master, mok := nodeMap[d.MasterNodeID]; mok && canAccess(master.ID) && master.ID != startID && master.Status != "archived" {
				recordPick(master, "mandatory_master", nil, nil, 1, true)
			}
		}

		// Walk ancestors for mandatory must/must_not rules.
		cur := startNode
		ancestorVisited := map[uuid.UUID]bool{cur.ID: true}
		for cur.ParentID != nil {
			pid := *cur.ParentID
			if ancestorVisited[pid] {
				break
			}
			ancestorVisited[pid] = true
			par, pok := nodeMap[pid]
			if !pok || !canAccess(pid) || par.Status == "archived" {
				break
			}
			if par.IsMasterNode || hasMandatoryRule(par.ContentDoc) {
				childID := cur.ID
				reason := "mandatory_rule"
				if par.IsMasterNode {
					reason = "mandatory_master"
				}
				recordPick(par, reason, nil, &childID, 1, true)
			}
			cur = par
		}
	}

	// 1b. For directive_ids / full_space, attach active hierarchy children at depth >= 1
	// so Master Nodes remain distinguishable from subordinate hierarchy nodes.
	traversalSeeds := make([]uuid.UUID, 0, len(startingIDs)+len(roots.hierarchyChildren))
	traversalSeeds = append(traversalSeeds, startingIDs...)
	for _, hc := range roots.hierarchyChildren {
		recordPick(hc.node, "hierarchy_child", nil, hc.viaParID, hc.depth, false)
		traversalSeeds = append(traversalSeeds, hc.node.ID)
	}

	// 2. Per-starting-node depends_on traversal + independent overflow check.
	frontiers := make([]TruncatedFrontierDTO, 0)
	frontierSeen := make(map[string]bool)

	for _, startID := range traversalSeeds {
		type qItem struct {
			id    uuid.UUID
			depth int
		}
		queue := []qItem{{id: startID, depth: 0}}
		localDepth := map[uuid.UUID]int{startID: 0}

		for len(queue) > 0 {
			cur := queue[0]
			queue = queue[1:]

			for _, rel := range outgoing[cur.id] {
				if rel.RelationshipType != "depends_on" {
					continue
				}
				tgt, ok := nodeMap[rel.TargetNodeID]
				if !ok || !canAccess(tgt.ID) || tgt.Status == "archived" {
					continue
				}
				nextDepth := cur.depth + 1
				if nextDepth > maxHops {
					key := fmt.Sprintf("%s:%s:%s", startID, cur.id, tgt.ID)
					if !frontierSeen[key] {
						frontierSeen[key] = true
						frontiers = append(frontiers, TruncatedFrontierDTO{
							StartingNodeID: startID.String(),
							FrontierNodeID: cur.id.String(),
							TargetNodeID:   tgt.ID.String(),
							MinDepth:       nextDepth,
						})
					}
					continue
				}
				if prev, seen := localDepth[tgt.ID]; seen && prev <= nextDepth {
					continue
				}
				localDepth[tgt.ID] = nextDepth
				relID := rel.ID
				recordPick(tgt, "dependency_depends_on", &relID, nil, nextDepth, true)
				if tgt.VerificationState == "deprecated" {
					addWarning(fmt.Sprintf("mandatory dependency %s (%s) is deprecated", tgt.Name, tgt.ID))
				}
				queue = append(queue, qItem{id: tgt.ID, depth: nextDepth})
			}
		}
	}

	completeness := CompletenessComplete
	if len(frontiers) > 0 {
		if in.AcknowledgeTrunc {
			completeness = CompletenessIncompleteAcknowledged
			addWarning("mandatory depends_on resolution truncated at max_hops and acknowledged by creator")
		} else {
			completeness = CompletenessIncompleteDependencyDepth
		}
	}

	// 3. Optional candidates (implements / references / related_to) from currently picked nodes.
	optCandidates := make([]OptionalCandidateDTO, 0)
	optSeen := make(map[uuid.UUID]bool)
	snapshotKeys := sortedNodeIDs(picked)
	for _, srcID := range snapshotKeys {
		for _, rel := range outgoing[srcID] {
			if rel.RelationshipType == "depends_on" || rel.RelationshipType == "blocks" {
				continue
			}
			tgt, ok := nodeMap[rel.TargetNodeID]
			if !ok || !canAccess(tgt.ID) || tgt.Status == "archived" {
				continue
			}
			if _, already := picked[tgt.ID]; already {
				continue
			}
			if tgt.VerificationState == "deprecated" && !in.Recipe.IncludeDeprecated {
				continue
			}
			shouldInclude := includedOpt[tgt.ID] && !excludedOpt[tgt.ID]
			if !optSeen[tgt.ID] {
				optSeen[tgt.ID] = true
				optCandidates = append(optCandidates, OptionalCandidateDTO{
					NodeID:           tgt.ID.String(),
					DirectiveID:      tgt.DirectiveID.String(),
					Name:             tgt.Name,
					RelationshipType: rel.RelationshipType,
					ViaNodeID:        srcID.String(),
					Included:         shouldInclude,
				})
			}
			if shouldInclude {
				relID := rel.ID
				recordPick(tgt, "optional_included", &relID, nil, picked[srcID].depth+1, false)
			}
		}
	}

	// 4. Build deterministically sorted items, constraints, node refs, directive refs.
	items := make([]ResolvedItemDTO, 0, len(picked))
	constraints := make([]ConstraintDTO, 0)
	nodeRefs := make([]ContextPackNodeRef, 0, len(picked))
	dirUsed := make(map[uuid.UUID]bool)
	mandatoryChars := 0
	optionalChars := 0

	pickedList := make([]*pickedNode, 0, len(picked))
	for _, p := range picked {
		pickedList = append(pickedList, p)
	}
	sort.Slice(pickedList, func(i, j int) bool {
		if pickedList[i].depth != pickedList[j].depth {
			return pickedList[i].depth < pickedList[j].depth
		}
		if pickedList[i].node.DirectiveID != pickedList[j].node.DirectiveID {
			return pickedList[i].node.DirectiveID.String() < pickedList[j].node.DirectiveID.String()
		}
		return pickedList[i].node.ID.String() < pickedList[j].node.ID.String()
	})

	for _, p := range pickedList {
		n := p.node
		dir := dirMap[n.DirectiveID]
		dirUsed[n.DirectiveID] = true

		doc, _ := content.Parse([]byte(n.ContentDoc))
		var docMap map[string]any
		_ = json.Unmarshal([]byte(n.ContentDoc), &docMap)
		if docMap == nil {
			docMap = map[string]any{"components": []any{}}
		}

		var viaRelStr, viaParStr *string
		if p.viaRelID != nil {
			s := p.viaRelID.String()
			viaRelStr = &s
		}
		if p.viaParID != nil {
			s := p.viaParID.String()
			viaParStr = &s
		}

		impact := "optional_safe_to_exclude"
		if p.reason == "selected" || p.reason == "directive_master" {
			impact = "starting_selection"
		} else if p.mandatory {
			impact = "mandatory_required"
		}

		items = append(items, ResolvedItemDTO{
			NodeID:               n.ID.String(),
			NodeVersion:          n.NodeVersion,
			DirectiveID:          n.DirectiveID.String(),
			DirectiveName:        dir.Name,
			Name:                 n.Name,
			NodeType:             n.NodeType,
			VerificationState:    n.VerificationState,
			SelectionReason:      p.reason,
			ViaRelationshipID:    viaRelStr,
			ViaParentID:          viaParStr,
			Depth:                p.depth,
			Mandatory:            p.mandatory,
			ExclusionImpact:      impact,
			ContentSchemaVersion: n.ContentSchemaVer,
			ContentDoc:           docMap,
		})

		nodeRefs = append(nodeRefs, ContextPackNodeRef{
			ContextSpaceID:         in.ContextSpaceID,
			GraphID:                in.GraphID,
			DirectiveID:            n.DirectiveID,
			NodeID:                 n.ID,
			SavedNodeVersion:       n.NodeVersion,
			SavedContentHash:       n.ContentHash,
			SavedStatus:            n.Status,
			SavedVerificationState: n.VerificationState,
			SelectionReason:        p.reason,
			ViaRelationshipID:      p.viaRelID,
			Depth:                  p.depth,
		})

		plainLen := len(n.Name) + len(n.Summary) + len(content.ExtractPlainText(doc))
		if p.mandatory {
			mandatoryChars += plainLen
		} else {
			optionalChars += plainLen
		}

		for _, rule := range content.ExtractRules(doc) {
			if rule.Policy == "excluded" {
				continue
			}
			constraints = append(constraints, ConstraintDTO{
				NodeID:            n.ID.String(),
				NodeVersion:       n.NodeVersion,
				ComponentID:       rule.ComponentID,
				Polarity:          rule.Polarity,
				Policy:            rule.Policy,
				VerificationState: n.VerificationState,
				Statement:         rule.Statement,
			})
		}
	}

	sort.Slice(constraints, func(i, j int) bool {
		if constraints[i].NodeID != constraints[j].NodeID {
			return constraints[i].NodeID < constraints[j].NodeID
		}
		return constraints[i].ComponentID < constraints[j].ComponentID
	})

	// 5. Intra-pack relationships & blockers (strictly both endpoints authorized & picked).
	rels := make([]ResolvedRelDTO, 0)
	relRefs := make([]ContextPackRelationshipRef, 0)
	blockers := make([]BlockerDTO, 0)
	for _, r := range in.Relationships {
		if r.ContextSpaceID != in.ContextSpaceID || r.GraphID != in.GraphID {
			continue
		}
		_, srcPicked := picked[r.SourceNodeID]
		_, tgtPicked := picked[r.TargetNodeID]
		if !srcPicked || !tgtPicked {
			if r.RelationshipType == "blocks" && (srcPicked || tgtPicked) && canAccess(r.SourceNodeID) && canAccess(r.TargetNodeID) {
				blockers = append(blockers, BlockerDTO{
					SourceNodeID: r.SourceNodeID.String(),
					TargetNodeID: r.TargetNodeID.String(),
					Label:        r.Label,
				})
			}
			continue
		}
		rels = append(rels, ResolvedRelDTO{
			RelationshipID:      r.ID.String(),
			SourceNodeID:        r.SourceNodeID.String(),
			TargetNodeID:        r.TargetNodeID.String(),
			RelationshipType:    r.RelationshipType,
			Label:               r.Label,
			RelationshipVersion: r.RelationshipVersion,
		})
		relRefs = append(relRefs, ContextPackRelationshipRef{
			ContextSpaceID:           in.ContextSpaceID,
			GraphID:                  in.GraphID,
			RelationshipID:           r.ID,
			SourceNodeID:             r.SourceNodeID,
			TargetNodeID:             r.TargetNodeID,
			RelationshipType:         r.RelationshipType,
			SavedRelationshipVersion: r.RelationshipVersion,
			SavedStatus:              "active",
		})
		if r.RelationshipType == "blocks" {
			blockers = append(blockers, BlockerDTO{
				SourceNodeID: r.SourceNodeID.String(),
				TargetNodeID: r.TargetNodeID.String(),
				Label:        r.Label,
			})
		}
	}
	sort.Slice(rels, func(i, j int) bool {
		if rels[i].RelationshipType != rels[j].RelationshipType {
			return rels[i].RelationshipType < rels[j].RelationshipType
		}
		if rels[i].SourceNodeID != rels[j].SourceNodeID {
			return rels[i].SourceNodeID < rels[j].SourceNodeID
		}
		if rels[i].TargetNodeID != rels[j].TargetNodeID {
			return rels[i].TargetNodeID < rels[j].TargetNodeID
		}
		return rels[i].RelationshipID < rels[j].RelationshipID
	})
	sort.Slice(blockers, func(i, j int) bool {
		if blockers[i].SourceNodeID != blockers[j].SourceNodeID {
			return blockers[i].SourceNodeID < blockers[j].SourceNodeID
		}
		return blockers[i].TargetNodeID < blockers[j].TargetNodeID
	})

	// 6. Asset references (metadata only, strictly Space-owned & Node-linked to picked nodes).
	assetsOut := make([]ResolvedAssetDTO, 0)
	assetRefs := make([]ContextPackAssetRef, 0)
	for _, link := range in.AssetLinks {
		if link.ContextSpaceID != in.ContextSpaceID {
			continue
		}
		if _, ok := picked[link.NodeID]; !ok {
			continue
		}
		a, ok := assetMap[link.AssetID]
		if !ok {
			continue
		}
		assetsOut = append(assetsOut, ResolvedAssetDTO{
			AssetID:        a.ID.String(),
			NodeID:         link.NodeID.String(),
			ComponentID:    link.ComponentID.String(),
			FileName:       a.FileName,
			MimeType:       a.MimeType,
			ByteSize:       a.ByteSize,
			SHA256Checksum: a.SHA256Checksum,
			AssetVersion:   a.AssetVersion,
		})
		assetRefs = append(assetRefs, ContextPackAssetRef{
			ContextSpaceID:      in.ContextSpaceID,
			GraphID:             in.GraphID,
			AssetID:             a.ID,
			NodeID:              link.NodeID,
			ComponentID:         link.ComponentID,
			SavedAssetVersion:   a.AssetVersion,
			SavedSHA256Checksum: a.SHA256Checksum,
			SavedStatus:         a.Status,
		})
	}
	sort.Slice(assetsOut, func(i, j int) bool {
		if assetsOut[i].AssetID != assetsOut[j].AssetID {
			return assetsOut[i].AssetID < assetsOut[j].AssetID
		}
		if assetsOut[i].NodeID != assetsOut[j].NodeID {
			return assetsOut[i].NodeID < assetsOut[j].NodeID
		}
		return assetsOut[i].ComponentID < assetsOut[j].ComponentID
	})

	// 7. Directive refs.
	dirRefs := make([]ContextPackDirectiveRef, 0, len(dirUsed))
	for dirID := range dirUsed {
		d, ok := dirMap[dirID]
		if !ok {
			continue
		}
		dirRefs = append(dirRefs, ContextPackDirectiveRef{
			ContextSpaceID:        in.ContextSpaceID,
			GraphID:               in.GraphID,
			DirectiveID:           d.ID,
			SavedDirectiveVersion: d.DirectiveVersion,
			SavedDirectiveStatus:  d.Status,
		})
	}
	sort.Slice(dirRefs, func(i, j int) bool {
		return dirRefs[i].DirectiveID.String() < dirRefs[j].DirectiveID.String()
	})

	// 8. Deterministic conflict detection (conflict_algo_version: v1, zero LLM).
	conflicts := detectConflicts(constraints)
	sort.Strings(warnings)

	payload := CanonicalPayload{
		CompletenessState:    completeness,
		MandatoryConstraints: constraints,
		Items:                items,
		Relationships:        rels,
		Assets:               assetsOut,
		Blockers:             blockers,
		Conflicts:            conflicts,
		Warnings:             warnings,
	}

	payloadJSON, digest := CanonicalDigest(payload)

	manTokens := mandatoryChars / 4
	optTokens := optionalChars / 4
	tok := TokenEstimateDTO{
		EstimatedTotalTokens:   manTokens + optTokens,
		MandatoryTokenEstimate: manTokens,
		OptionalTokenEstimate:  optTokens,
		EstimationMethod:       EstimatorMethod,
		EstimatorVersion:       EstimatorVersion,
		IsExact:                false,
	}
	tokBytes, _ := json.Marshal(tok)

	return &ResolveResult{
		CompletenessState:       completeness,
		CanonicalSnapshotDigest: digest,
		PayloadJSON:             payloadJSON,
		TokenEstimate:           tok,
		TokenEstimateJSON:       string(tokBytes),
		Payload:                 payload,
		OptionalCandidates:      optCandidates,
		TruncatedFrontiers:      frontiers,
		NodeRefs:                nodeRefs,
		RelationshipRefs:        relRefs,
		AssetRefs:               assetRefs,
		DirectiveRefs:           dirRefs,
	}, nil
}

// CanonicalDigest produces strict sorted-key canonical JSON (RFC 8785-style:
// UTF-8, lexicographically sorted object keys across both structs and nested maps,
// no insignificant whitespace, empty arrays preserved as []) and its sha256: digest.
// Delegates to shared.CanonicalDigest so receipts remains an acyclic leaf package.
func CanonicalDigest(payload any) (string, string) {
	return shared.CanonicalDigest(payload)
}

func hasMandatoryRule(contentDoc string) bool {
	doc, err := content.Parse([]byte(contentDoc))
	if err != nil {
		return false
	}
	for _, r := range content.ExtractRules(doc) {
		if r.Policy != "excluded" && (r.Polarity == "must" || r.Polarity == "must_not") {
			return true
		}
	}
	return false
}

func isOppositePolarity(a, b string) bool {
	return (a == "must" && b == "must_not") ||
		(a == "must_not" && b == "must") ||
		(a == "should" && b == "should_not") ||
		(a == "should_not" && b == "should")
}

func normalizeStatement(raw string) (string, map[string]struct{}) {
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
		if len(f) < 4 {
			continue
		}
		kept = append(kept, f)
		tokens[f] = struct{}{}
	}
	return strings.Join(kept, " "), tokens
}

func jaccard(a, b map[string]struct{}) float64 {
	if len(a) == 0 && len(b) == 0 {
		return 0
	}
	inter := 0
	for k := range a {
		if _, ok := b[k]; ok {
			inter++
		}
	}
	union := len(a) + len(b) - inter
	if union == 0 {
		return 0
	}
	return float64(inter) / float64(union)
}

func detectConflicts(constraints []ConstraintDTO) []ConflictDTO {
	out := make([]ConflictDTO, 0)
	type normRule struct {
		c      ConstraintDTO
		norm   string
		tokens map[string]struct{}
	}
	normed := make([]normRule, 0, len(constraints))
	for _, c := range constraints {
		if c.Policy == "excluded" {
			continue
		}
		ns, toks := normalizeStatement(c.Statement)
		normed = append(normed, normRule{c: c, norm: ns, tokens: toks})
	}
	for i := 0; i < len(normed); i++ {
		for j := i + 1; j < len(normed); j++ {
			a, b := normed[i], normed[j]
			if !isOppositePolarity(a.c.Polarity, b.c.Polarity) {
				continue
			}
			jScore := jaccard(a.tokens, b.tokens)
			severity := ""
			if a.norm != "" && a.norm == b.norm {
				severity = "definite_conflict"
			} else if jScore >= JaccardThreshold {
				severity = "potential_conflict"
			}
			if severity == "" {
				continue
			}
			out = append(out, ConflictDTO{
				Severity:     severity,
				AlgoVersion:  ConflictAlgoVersion,
				NodeAID:      a.c.NodeID,
				ComponentAID: a.c.ComponentID,
				PolarityA:    a.c.Polarity,
				StatementA:   a.c.Statement,
				NodeBID:      b.c.NodeID,
				ComponentBID: b.c.ComponentID,
				PolarityB:    b.c.Polarity,
				StatementB:   b.c.Statement,
				TokenJaccard: jScore,
			})
		}
	}
	return out
}

func parseUUIDSet(raw []string) map[uuid.UUID]bool {
	out := make(map[uuid.UUID]bool, len(raw))
	for _, s := range raw {
		if id, err := uuid.Parse(strings.TrimSpace(s)); err == nil {
			out[id] = true
		}
	}
	return out
}

func sortedNodeIDs(m map[uuid.UUID]*pickedNode) []uuid.UUID {
	out := make([]uuid.UUID, 0, len(m))
	for id := range m {
		out = append(out, id)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].String() < out[j].String() })
	return out
}
