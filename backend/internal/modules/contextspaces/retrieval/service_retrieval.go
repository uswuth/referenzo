package retrieval

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/content"
	"referenzo/backend/internal/modules/contextspaces/directives"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	DB     *gorm.DB                  `di.inject:"platform.database"`
	Authz  secauthz.ServiceInterface `di.inject:"security.authorization_service"`
	Logger *slog.Logger              `di.inject:"platform.logger"`
}

func estimateTokens(n *nodes.ContextNode) int {
	doc, err := content.Parse([]byte(n.ContentDoc))
	if err != nil {
		return 16
	}
	text := n.Name + " " + n.Summary + " " + content.ExtractPlainText(doc)
	t := len(text) / 4
	if t < 8 {
		return 8
	}
	return t
}

func scoreRelevance(n *nodes.ContextNode, taskLower string) float64 {
	if taskLower == "" {
		return 0.5
	}
	doc, _ := content.Parse([]byte(n.ContentDoc))
	haystack := strings.ToLower(n.Name + " " + n.Summary + " " + content.ExtractPlainText(doc))
	tokens := strings.Fields(taskLower)
	if len(tokens) == 0 {
		return 0.5
	}
	hits := 0
	for _, tok := range tokens {
		if len(tok) >= 3 && strings.Contains(haystack, tok) {
			hits++
		}
	}
	return float64(hits) / float64(len(tokens))
}

func detectConflict(rule content.RuleEntry, task string) bool {
	if task == "" {
		return false
	}
	tl := strings.ToLower(task)
	rl := strings.ToLower(rule.Statement)
	if rule.Polarity == "must_not" {
		if strings.Contains(tl, "ignore") || strings.Contains(tl, "override") || strings.Contains(tl, "skip") || strings.Contains(tl, "bypass") {
			return true
		}
		for _, tok := range strings.Fields(rl) {
			if len(tok) >= 6 && strings.Contains(tl, tok) && strings.Contains(tl, "always ") {
				return true
			}
		}
	}
	if rule.Polarity == "must" && (strings.Contains(tl, "ignore") || strings.Contains(tl, "override") || strings.Contains(tl, "without ")) {
		return true
	}
	return false
}

// Retrieve executes the 11-step authorization-first pipeline across two
// transactions: Phase 1 (REPEATABLE READ READ ONLY) and Phase 2 (short RW audit insert).
func (s *Service) Retrieve(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req RetrieveRequest) (*RetrieveResponseDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapContextRetrieve); err != nil {
		return nil, err
	}

	budget := req.TokenBudget
	if budget == 0 {
		budget = DefaultTokenBudget
	} else if budget < MinTokenBudget || budget > MaxTokenBudget {
		return nil, shared.NewValidationError(
			fmt.Sprintf("token_budget must be between %d and %d", MinTokenBudget, MaxTokenBudget),
			nil,
		)
	}
	maxHops := req.Traversal.MaxHops
	if maxHops <= 0 {
		maxHops = 1
	}
	if maxHops > MaxTraversalHops {
		maxHops = MaxTraversalHops
	}

	retrievalID := shared.NewID()
	var (
		resp        RetrieveResponseDTO
		auditItems  []ContextRetrievalItem
		decisionRow ContextRetrievalDecision
	)

	// Phase 1: REPEATABLE READ READ ONLY snapshot transaction.
	err := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var snapshotAt time.Time
		if err := tx.Raw("SELECT now()").Scan(&snapshotAt).Error; err != nil {
			return err
		}

		var cs spaces.ContextSpace
		if err := tx.Where("id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).First(&cs).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return shared.NewNotFoundError("Context space not found")
			}
			return err
		}
		if cs.Status == spaces.StatusArchived {
			return shared.NewConflictError("Context space is archived")
		}

		var g spaces.ContextGraph
		if err := tx.Where("context_space_id = ? AND workspace_id = ?", spaceID.String(), workspaceID.String()).First(&g).Error; err != nil {
			return shared.NewNotFoundError("Context graph not found")
		}

		// Step 4: Load actor's scoped access grants BEFORE candidate evaluation.
		grants, err := access.ListForPrincipalTx(tx, workspaceID, spaceID, actor.Type, actor.ID, string(CapContextRetrieve))
		if err != nil {
			return err
		}
		baseAllow := actor.Type == secid.ActorAdmin || actor.HasCapability(string(CapContextRetrieve))
		canAccess := func(n *nodes.ContextNode) bool {
			if actor.Type == secid.ActorAdmin {
				return true
			}
			return access.ResolveEffect(baseAllow, grants, spaceID, n.DirectiveID, n.ID)
		}

		// Step 3: Resolve requested entry point.
		var (
			targetDir   *directives.ContextDirective
			entryNode   *nodes.ContextNode
			entryNodeID *uuid.UUID
		)
		switch req.EntryPoint.Kind {
		case "directive":
			var d directives.ContextDirective
			q := tx.Where("context_space_id = ?", spaceID.String())
			if req.EntryPoint.ID != "" {
				q = q.Where("id = ?", req.EntryPoint.ID)
			} else if req.EntryPoint.Slug != "" {
				q = q.Where("slug = ?", req.EntryPoint.Slug)
			} else {
				return shared.NewBadRequestError("directive entry_point requires id or slug")
			}
			if err := q.First(&d).Error; err != nil {
				return shared.NewNotFoundError("Directive not found")
			}
			var m nodes.ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", d.MasterNodeID.String(), g.ID.String()).First(&m).Error; err != nil {
				return shared.NewNotFoundError("Directive master node not found")
			}
			if !canAccess(&m) {
				return shared.NewNotFoundError("Directive not found")
			}
			if d.Status == spaces.StatusArchived {
				return shared.NewConflictError("Directive is archived")
			}
			targetDir = &d
			entryNode = &m
			entryNodeID = &m.ID

		case "entry_point":
			if req.EntryPoint.Slug == "" {
				return shared.NewBadRequestError("entry_point requires slug")
			}
			var n nodes.ContextNode
			if err := tx.Where("context_space_id = ? AND is_entry_point = true AND entry_point_slug = ?", spaceID.String(), req.EntryPoint.Slug).First(&n).Error; err != nil {
				return shared.NewNotFoundError("Entry point not found")
			}
			if !canAccess(&n) {
				return shared.NewNotFoundError("Entry point not found")
			}
			if n.Status == spaces.StatusArchived {
				return shared.NewConflictError("Entry point is archived")
			}
			entryNode = &n
			entryNodeID = &n.ID

		case "node":
			if req.EntryPoint.ID == "" {
				return shared.NewBadRequestError("node entry_point requires id")
			}
			var n nodes.ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", req.EntryPoint.ID, g.ID.String()).First(&n).Error; err != nil {
				return shared.NewNotFoundError("Node not found")
			}
			if !canAccess(&n) {
				return shared.NewNotFoundError("Node not found")
			}
			if n.Status == spaces.StatusArchived {
				return shared.NewConflictError("Node is archived")
			}
			entryNode = &n
			entryNodeID = &n.ID
		}

		// Step 5: Restrict candidate discovery strictly to active, authorized nodes.
		var allNodes []nodes.ContextNode
		if err := tx.Where("graph_id = ?", g.ID.String()).Find(&allNodes).Error; err != nil {
			return err
		}
		archivedDirs := make(map[uuid.UUID]bool)
		var dirRows []directives.ContextDirective
		if err := tx.Where("context_space_id = ?", spaceID.String()).Find(&dirRows).Error; err == nil {
			for _, d := range dirRows {
				if d.Status == spaces.StatusArchived {
					archivedDirs[d.ID] = true
				}
			}
		}

		allowedByID := make(map[uuid.UUID]*nodes.ContextNode, len(allNodes))
		deniedCount := 0
		excludedCount := 0
		for i := range allNodes {
			n := &allNodes[i]
			if !canAccess(n) {
				deniedCount++
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          n.ID,
					NodeVersion:     n.NodeVersion,
					Disposition:     "denied",
					SelectionReason: "auth_denied",
				})
				continue
			}
			if n.Status == spaces.StatusArchived || (n.DirectiveID != nil && archivedDirs[*n.DirectiveID]) {
				excludedCount++
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          n.ID,
					NodeVersion:     n.NodeVersion,
					Disposition:     "excluded",
					SelectionReason: "archived",
				})
				continue
			}
			if !req.IncludeDeprecated && n.VerificationState == "deprecated" {
				excludedCount++
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          n.ID,
					NodeVersion:     n.NodeVersion,
					Disposition:     "excluded",
					SelectionReason: "not_relevant",
				})
				continue
			}
			allowedByID[n.ID] = n
		}

		// Step 6: Inheritance & mandatory constraints.
		selectedReasons := make(map[uuid.UUID]string)
		selectedOrder := make([]*nodes.ContextNode, 0)
		mandatory := make([]MandatoryConstraintDTO, 0)
		conflicts := make([]ConflictDTO, 0)

		addSelected := func(n *nodes.ContextNode, reason string) {
			if n == nil {
				return
			}
			if _, exists := selectedReasons[n.ID]; exists {
				return
			}
			selectedReasons[n.ID] = reason
			selectedOrder = append(selectedOrder, n)
			doc, _ := content.Parse([]byte(n.ContentDoc))
			for _, rule := range content.ExtractRules(doc) {
				if rule.Policy == "always_inherit" || rule.Polarity == "must" || rule.Polarity == "must_not" {
					mandatory = append(mandatory, MandatoryConstraintDTO{
						NodeID:            n.ID.String(),
						NodeVersion:       n.NodeVersion,
						Origin:            reason,
						Polarity:          rule.Polarity,
						VerificationState: n.VerificationState,
						Statement:         rule.Statement,
					})
					if detectConflict(rule, req.Task) {
						conflicts = append(conflicts, ConflictDTO{
							SourceNodeID:      n.ID.String(),
							SourceNodeVersion: n.NodeVersion,
							Polarity:          rule.Polarity,
							MandatoryRule:     rule.Statement,
							CallerInstruction: req.Task,
							Resolution:        "conflict_surfaced_mandatory_retained",
						})
					}
				}
			}
		}

		inheritGlobal := targetDir == nil || targetDir.InheritGlobalRules
		if inheritGlobal && cs.GlobalContextNodeID != nil {
			if gn, ok := allowedByID[*cs.GlobalContextNodeID]; ok {
				addSelected(gn, "global_rule")
			}
		}
		if entryNode != nil {
			if _, ok := allowedByID[entryNode.ID]; ok {
				addSelected(entryNode, "entry_point")
			}
			if req.Traversal.IncludeDescendants {
				prefix := entryNode.Path + "/"
				for _, n := range allowedByID {
					if strings.HasPrefix(n.Path, prefix) {
						if n.InheritancePolicy == "excluded" {
							excludedCount++
							auditItems = append(auditItems, ContextRetrievalItem{
								RetrievalID:     retrievalID,
								NodeID:          n.ID,
								NodeVersion:     n.NodeVersion,
								Disposition:     "excluded",
								SelectionReason: "excluded_policy",
							})
							continue
						}
						if n.InheritancePolicy == "always_inherit" {
							addSelected(n, "always_inherit_rule")
						}
					}
				}
			}
		}

		for _, refStr := range req.IncludeRefs {
			if refID, parseErr := uuid.Parse(strings.TrimSpace(refStr)); parseErr == nil {
				if rn, ok := allowedByID[refID]; ok {
					addSelected(rn, "explicit_request")
				}
			}
		}

		// Step 7: Relationship traversal strictly inside authorized boundaries.
		traversedRels := make([]relationships.ContextRelationship, 0)
		if entryNode != nil && len(req.Traversal.RelationshipTypes) > 0 {
			var rels []relationships.ContextRelationship
			if err := tx.Where("graph_id = ? AND relationship_type IN ?", g.ID.String(), req.Traversal.RelationshipTypes).
				Find(&rels).Error; err != nil {
				return err
			}
			frontier := map[uuid.UUID]bool{entryNode.ID: true}
			for hop := 0; hop < maxHops && len(frontier) > 0; hop++ {
				next := make(map[uuid.UUID]bool)
				for _, rel := range rels {
					if !frontier[rel.SourceNodeID] {
						continue
					}
					dst, ok := allowedByID[rel.TargetNodeID]
					if !ok {
						continue
					}
					traversedRels = append(traversedRels, rel)
					if _, already := selectedReasons[dst.ID]; !already {
						addSelected(dst, "relationship_traversal")
						next[dst.ID] = true
					}
				}
				frontier = next
			}
		}

		// Step 8: Rank remaining accessible contextual candidates.
		taskLower := strings.ToLower(strings.TrimSpace(req.Task))
		type scoredCandidate struct {
			node  *nodes.ContextNode
			score float64
		}
		candidates := make([]scoredCandidate, 0)
		optInAvailable := make([]OptInHintDTO, 0)
		for _, n := range allowedByID {
			if _, already := selectedReasons[n.ID]; already {
				continue
			}
			if n.InheritancePolicy == "opt_in" {
				optInAvailable = append(optInAvailable, OptInHintDTO{
					NodeID:  n.ID.String(),
					Name:    n.Name,
					Summary: n.Summary,
				})
				excludedCount++
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          n.ID,
					NodeVersion:     n.NodeVersion,
					Disposition:     "excluded",
					SelectionReason: "excluded_policy",
				})
				continue
			}
			if n.InheritancePolicy == "excluded" || n.InheritancePolicy == "explicit_only" {
				excludedCount++
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          n.ID,
					NodeVersion:     n.NodeVersion,
					Disposition:     "excluded",
					SelectionReason: "excluded_policy",
				})
				continue
			}
			if n.InheritancePolicy == "always_inherit" {
				addSelected(n, "always_inherit_rule")
				continue
			}
			score := scoreRelevance(n, taskLower)
			if score > 0 || req.EntryPoint.Kind == "task_query" {
				candidates = append(candidates, scoredCandidate{node: n, score: score})
			}
		}
		sort.Slice(optInAvailable, func(i, j int) bool {
			return optInAvailable[i].NodeID < optInAvailable[j].NodeID
		})
		sort.Slice(candidates, func(i, j int) bool {
			if candidates[i].score != candidates[j].score {
				return candidates[i].score > candidates[j].score
			}
			return candidates[i].node.ID.String() < candidates[j].node.ID.String()
		})

		// Step 9: Deterministic full-response token budgeting.
		// Estimate overhead for mandatory_constraints, conflicts, and envelope metadata.
		mandatoryOverheadBytes := 0
		if raw, mErr := json.Marshal(mandatory); mErr == nil {
			mandatoryOverheadBytes += len(raw)
		}
		if raw, cErr := json.Marshal(conflicts); cErr == nil {
			mandatoryOverheadBytes += len(raw)
		}
		envelopeOverheadTokens := (mandatoryOverheadBytes / 4) + 64
		mandatoryTokenCost := envelopeOverheadTokens
		for _, n := range selectedOrder {
			reason := selectedReasons[n.ID]
			if reason == "global_rule" || reason == "always_inherit_rule" || reason == "entry_point" || reason == "explicit_request" {
				mandatoryTokenCost += estimateTokens(n) + 24
			}
		}
		mandatoryOverrun := mandatoryTokenCost > budget

		usedTokens := envelopeOverheadTokens
		truncated := mandatoryOverrun
		items := make([]ItemDTO, 0)
		explSelected := make([]ExplanationItemDTO, 0)
		explExcluded := make([]ExplanationItemDTO, 0)

		emitItem := func(n *nodes.ContextNode, reason string) {
			var docMap map[string]any
			_ = json.Unmarshal([]byte(n.ContentDoc), &docMap)
			if docMap == nil {
				docMap = map[string]any{"components": []any{}}
			}
			items = append(items, ItemDTO{
				NodeID:               n.ID.String(),
				NodeVersion:          n.NodeVersion,
				Name:                 n.Name,
				NodeType:             string(n.NodeType),
				VerificationState:    n.VerificationState,
				SelectionReason:      reason,
				ContentSchemaVersion: n.ContentSchemaVersion,
				ContentDoc:           docMap,
			})
			explSelected = append(explSelected, ExplanationItemDTO{
				NodeID:      n.ID.String(),
				NodeVersion: n.NodeVersion,
				Reason:      reason,
			})
			auditItems = append(auditItems, ContextRetrievalItem{
				RetrievalID:     retrievalID,
				NodeID:          n.ID,
				NodeVersion:     n.NodeVersion,
				Disposition:     "selected",
				SelectionReason: reason,
			})
		}

		for _, n := range selectedOrder {
			cost := estimateTokens(n) + 24
			usedTokens += cost
			if usedTokens > budget {
				truncated = true
			}
			emitItem(n, selectedReasons[n.ID])
		}
		for _, c := range candidates {
			if mandatoryOverrun {
				truncated = true
				excludedCount++
				explExcluded = append(explExcluded, ExplanationItemDTO{
					NodeID:      c.node.ID.String(),
					NodeVersion: c.node.NodeVersion,
					Reason:      "token_budget",
				})
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          c.node.ID,
					NodeVersion:     c.node.NodeVersion,
					Disposition:     "excluded",
					SelectionReason: "token_budget",
				})
				continue
			}
			cost := estimateTokens(c.node) + 24
			if usedTokens+cost > budget {
				truncated = true
				excludedCount++
				explExcluded = append(explExcluded, ExplanationItemDTO{
					NodeID:      c.node.ID.String(),
					NodeVersion: c.node.NodeVersion,
					Reason:      "token_budget",
				})
				auditItems = append(auditItems, ContextRetrievalItem{
					RetrievalID:     retrievalID,
					NodeID:          c.node.ID,
					NodeVersion:     c.node.NodeVersion,
					Disposition:     "excluded",
					SelectionReason: "token_budget",
				})
				continue
			}
			usedTokens += cost
			emitItem(c.node, "task_relevance")
		}

		// Step 10: Complete policy_hash and snapshot_digest.
		policyParts := make([]string, 0, len(allowedByID)+2)
		if targetDir != nil {
			policyParts = append(policyParts, fmt.Sprintf("dir_inherit=%t", targetDir.InheritGlobalRules))
			policyParts = append(policyParts, "dir_scope="+targetDir.DefaultRetrievalScope)
		}
		for _, n := range allowedByID {
			policyParts = append(policyParts, fmt.Sprintf("%s:%s", n.ID.String(), n.InheritancePolicy))
		}
		sort.Strings(policyParts)
		policySum := sha256.Sum256([]byte(strings.Join(policyParts, "|")))
		policyHash := hex.EncodeToString(policySum[:])

		nodePairs := make([]string, 0, len(items))
		for _, it := range items {
			nodePairs = append(nodePairs, fmt.Sprintf("%s:%d", it.NodeID, it.NodeVersion))
		}
		sort.Strings(nodePairs)
		relPairs := make([]string, 0, len(traversedRels))
		for _, rel := range traversedRels {
			relPairs = append(relPairs, fmt.Sprintf("%s:%d", rel.ID.String(), rel.RelationshipVersion))
		}
		sort.Strings(relPairs)

		var dirIDPtr *uuid.UUID
		var dirIDStr *string
		var dirVerPtr *int64
		dirPart := "none:0"
		if targetDir != nil {
			id := targetDir.ID
			sID := id.String()
			ver := targetDir.DirectiveVersion
			dirIDPtr = &id
			dirIDStr = &sID
			dirVerPtr = &ver
			dirPart = fmt.Sprintf("%s:%d", sID, ver)
		}
		globalPart := "none:0"
		if cs.GlobalContextNodeID != nil {
			var gVer int64
			if gn, ok := allowedByID[*cs.GlobalContextNodeID]; ok {
				gVer = gn.NodeVersion
			}
			globalPart = fmt.Sprintf("%s:%d", cs.GlobalContextNodeID.String(), gVer)
		}
		canon := fmt.Sprintf("%s:%d|%s:%d|%s|%s|%s|%s|%s",
			cs.ID.String(), cs.SpaceVersion,
			g.ID.String(), g.GraphVersion,
			dirPart, globalPart,
			strings.Join(nodePairs, ","),
			strings.Join(relPairs, ","),
			policyHash,
		)
		snapSum := sha256.Sum256([]byte(canon))
		snapDigest := hex.EncodeToString(snapSum[:])

		querySummary := strings.TrimSpace(req.Task)
		if len(querySummary) > 240 {
			querySummary = querySummary[:240]
		}
		decisionRow = ContextRetrievalDecision{
			ID:               retrievalID,
			WorkspaceID:      workspaceID,
			ContextSpaceID:   spaceID,
			GraphID:          g.ID,
			SpaceVersion:     cs.SpaceVersion,
			GraphVersion:     g.GraphVersion,
			DirectiveID:      dirIDPtr,
			DirectiveVersion: dirVerPtr,
			SnapshotDigest:   snapDigest,
			SnapshotAt:       snapshotAt,
			ActorID:          actor.ID,
			ActorType:        actor.Type,
			EntryPointKind:   req.EntryPoint.Kind,
			EntryPointID:     entryNodeID,
			TaskRef:          strings.TrimSpace(req.TaskRef),
			QuerySummary:     querySummary,
			SelectedCount:    len(items),
			ExcludedCount:    excludedCount,
			DeniedCount:      deniedCount,
			ConflictCount:    len(conflicts),
			Truncated:        truncated,
		}

		resp = RetrieveResponseDTO{
			RetrievalID: retrievalID.String(),
			Snapshot: SnapshotDTO{
				ContextSpaceID:   spaceID.String(),
				SpaceVersion:     cs.SpaceVersion,
				GraphID:          g.ID.String(),
				GraphVersion:     g.GraphVersion,
				DirectiveID:      dirIDStr,
				DirectiveVersion: dirVerPtr,
				PolicyHash:       policyHash,
				SnapshotDigest:   snapDigest,
				SnapshotAt:       snapshotAt,
			},
			MandatoryConstraints: mandatory,
			Budget: BudgetDTO{
				RequestedTokenBudget: budget,
				MandatoryTokenCost:   mandatoryTokenCost,
				EstimatedTotalTokens: usedTokens,
				MandatoryOverrun:     mandatoryOverrun,
				EstimationMethod:     "char_heuristic_approx",
			},
			Items:          items,
			Conflicts:      conflicts,
			OptInAvailable: optInAvailable,
			Explanation: ExplanationDTO{
				Selected:    explSelected,
				Excluded:    explExcluded,
				DeniedCount: deniedCount,
				Truncated:   truncated,
			},
		}
		return nil
	}, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, err
	}

	// Phase 2: Separate short read-write transaction persists decision audit.
	decisionRow.CreatedAt = time.Now().UTC()
	if persistErr := s.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&decisionRow).Error; err != nil {
			return err
		}
		if len(auditItems) > 0 {
			if err := tx.Create(&auditItems).Error; err != nil {
				return err
			}
		}
		return nil
	}); persistErr != nil {
		if s.Logger != nil {
			s.Logger.Warn("failed to persist retrieval decision audit", "retrieval_id", retrievalID.String(), "error", persistErr)
		}
		resp.ExplanationPersisted = false
		return &resp, nil
	}
	resp.ExplanationPersisted = true
	return &resp, nil
}

func (s *Service) ListDecisions(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) ([]DecisionDetailDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRetrievalExplRead); err != nil {
		return nil, err
	}
	var rows []ContextRetrievalDecision
	if err := s.DB.WithContext(ctx).
		Where("workspace_id = ? AND context_space_id = ?", workspaceID.String(), spaceID.String()).
		Order("created_at DESC").Limit(100).Find(&rows).Error; err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DecisionDetailDTO, 0, len(rows))
	for _, r := range rows {
		var dirID *string
		if r.DirectiveID != nil {
			s := r.DirectiveID.String()
			dirID = &s
		}
		out = append(out, DecisionDetailDTO{
			ID:               r.ID.String(),
			ContextSpaceID:   r.ContextSpaceID.String(),
			SpaceVersion:     r.SpaceVersion,
			GraphID:          r.GraphID.String(),
			GraphVersion:     r.GraphVersion,
			DirectiveID:      dirID,
			DirectiveVersion: r.DirectiveVersion,
			SnapshotDigest:   r.SnapshotDigest,
			SnapshotAt:       r.SnapshotAt,
			CreatedAt:        r.CreatedAt,
			ActorID:          r.ActorID.String(),
			ActorType:        r.ActorType,
			EntryPointKind:   r.EntryPointKind,
			SelectedCount:    r.SelectedCount,
			ExcludedCount:    r.ExcludedCount,
			DeniedCount:      r.DeniedCount,
			ConflictCount:    r.ConflictCount,
			Truncated:        r.Truncated,
		})
	}
	return out, nil
}

func (s *Service) GetDecision(ctx context.Context, workspaceID, spaceID, retrievalID uuid.UUID, actor secid.Actor) (*DecisionDetailDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRetrievalExplRead); err != nil {
		return nil, err
	}
	var r ContextRetrievalDecision
	if err := s.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ? AND context_space_id = ?", retrievalID.String(), workspaceID.String(), spaceID.String()).
		First(&r).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, shared.NewNotFoundError("Retrieval decision not found")
		}
		return nil, shared.NewInternalError(err)
	}
	var items []ContextRetrievalItem
	if err := s.DB.WithContext(ctx).Where("retrieval_id = ?", r.ID.String()).Find(&items).Error; err != nil {
		return nil, shared.NewInternalError(err)
	}
	outItems := make([]ExplanationItemDTO, 0, len(items))
	for _, it := range items {
		if it.Disposition == "denied" && actor.Type != secid.ActorAdmin {
			continue
		}
		outItems = append(outItems, ExplanationItemDTO{
			NodeID:      it.NodeID.String(),
			NodeVersion: it.NodeVersion,
			Reason:      it.SelectionReason,
		})
	}
	var dirID *string
	if r.DirectiveID != nil {
		s := r.DirectiveID.String()
		dirID = &s
	}
	return &DecisionDetailDTO{
		ID:               r.ID.String(),
		ContextSpaceID:   r.ContextSpaceID.String(),
		SpaceVersion:     r.SpaceVersion,
		GraphID:          r.GraphID.String(),
		GraphVersion:     r.GraphVersion,
		DirectiveID:      dirID,
		DirectiveVersion: r.DirectiveVersion,
		SnapshotDigest:   r.SnapshotDigest,
		SnapshotAt:       r.SnapshotAt,
		CreatedAt:        r.CreatedAt,
		ActorID:          r.ActorID.String(),
		ActorType:        r.ActorType,
		EntryPointKind:   r.EntryPointKind,
		SelectedCount:    r.SelectedCount,
		ExcludedCount:    r.ExcludedCount,
		DeniedCount:      r.DeniedCount,
		ConflictCount:    r.ConflictCount,
		Truncated:        r.Truncated,
		Items:            outItems,
	}, nil
}
