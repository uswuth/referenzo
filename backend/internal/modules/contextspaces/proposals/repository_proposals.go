package proposals

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"referenzo/backend/internal/modules/contextspaces/access"
	"referenzo/backend/internal/modules/contextspaces/content"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

var (
	ErrNotFound            = errors.New("proposal not found")
	ErrAlreadyDecided      = errors.New("proposal is no longer pending")
	ErrExpired             = errors.New("proposal has expired")
	ErrVersionConflict     = errors.New("proposal base_version does not match current version")
	ErrIdempotencyConflict = errors.New("idempotency_key was already used with a different payload")
	ErrForbiddenTarget     = errors.New("approver is not authorized for proposal target")
	ErrInvalidPayload      = errors.New("invalid proposal payload")
	ErrMissingPayloadHash  = errors.New("proposal payload_hash is required")
)

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func samePayloadHash(existing *ContextChangeProposal, candidateHash *string) bool {
	if existing == nil || candidateHash == nil {
		return true
	}
	if existing.PayloadHash == nil || *existing.PayloadHash == "" {
		return true
	}
	return *existing.PayloadHash == *candidateHash
}

func (r *Repository) CreateIdempotent(ctx context.Context, p *ContextChangeProposal) (*ContextChangeProposal, error) {
	if p == nil || p.PayloadHash == nil || strings.TrimSpace(*p.PayloadHash) == "" {
		return nil, ErrMissingPayloadHash
	}
	var existing ContextChangeProposal
	err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND proposed_by = ? AND idempotency_key = ?", p.WorkspaceID.String(), p.ProposedBy.String(), p.IdempotencyKey).
		First(&existing).Error
	if err == nil {
		if !samePayloadHash(&existing, p.PayloadHash) {
			return nil, ErrIdempotencyConflict
		}
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if err := r.DB.WithContext(ctx).Create(p).Error; err != nil {
		if shared.IsUniqueViolation(err) {
			if fErr := r.DB.WithContext(ctx).
				Where("workspace_id = ? AND proposed_by = ? AND idempotency_key = ?", p.WorkspaceID.String(), p.ProposedBy.String(), p.IdempotencyKey).
				First(&existing).Error; fErr == nil {
				if !samePayloadHash(&existing, p.PayloadHash) {
					return nil, ErrIdempotencyConflict
				}
				return &existing, nil
			}
		}
		return nil, err
	}
	return p, nil
}

func (r *Repository) FindByID(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID) (*ContextChangeProposal, error) {
	var p ContextChangeProposal
	err := r.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ? AND context_space_id = ?", proposalID.String(), workspaceID.String(), spaceID.String()).
		First(&p).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrNotFound
		}
		return nil, err
	}
	return &p, nil
}

func (r *Repository) List(ctx context.Context, workspaceID, spaceID uuid.UUID, proposedBy *uuid.UUID, status string, limit, offset int) ([]ContextChangeProposal, int64, error) {
	if limit <= 0 {
		limit = DefaultListLimit
	}
	if limit > MaxListLimit {
		limit = MaxListLimit
	}
	if offset < 0 {
		offset = 0
	}
	q := r.DB.WithContext(ctx).Model(&ContextChangeProposal{}).
		Where("workspace_id = ? AND context_space_id = ?", workspaceID.String(), spaceID.String())
	if proposedBy != nil {
		q = q.Where("proposed_by = ?", proposedBy.String())
	}
	if status != "" {
		q = q.Where("status = ?", status)
	}
	var total int64
	if err := q.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var out []ContextChangeProposal
	err := q.Order("created_at DESC, id DESC").Limit(limit).Offset(offset).Find(&out).Error
	return out, total, err
}

func (r *Repository) RejectOrCancel(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID, newStatus string, actorID uuid.UUID, ownerOnly bool, reason string, now time.Time) (*ContextChangeProposal, error) {
	var p ContextChangeProposal
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("id = ? AND workspace_id = ? AND context_space_id = ?", proposalID.String(), workspaceID.String(), spaceID.String()).
			First(&p).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if ownerOnly && p.ProposedBy != actorID {
			return ErrNotFound
		}
		if p.Status != "pending" {
			return ErrAlreadyDecided
		}
		if err := tx.Model(&ContextChangeProposal{}).Where("id = ?", p.ID.String()).Updates(map[string]any{
			"status":         newStatus,
			"decided_by":     actorID.String(),
			"decided_reason": strings.TrimSpace(reason),
			"decided_at":     now,
		}).Error; err != nil {
			return err
		}
		p.Status = newStatus
		p.DecidedBy = &actorID
		p.DecidedReason = strings.TrimSpace(reason)
		p.DecidedAt = &now
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// Approve atomically locks the graph and proposal row, re-evaluates current
// authorization, expiry, active archive state (space, directive, target),
// optimistic base_version, and graph invariants, applies the mutation (entering
// needs_review — never auto-verified), and records audit fields.
func (r *Repository) Approve(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID, approver secid.Actor, reason string, now time.Time) (*ContextChangeProposal, error) {
	var p ContextChangeProposal
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("id = ? AND workspace_id = ? AND context_space_id = ?", proposalID.String(), workspaceID.String(), spaceID.String()).
			First(&p).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrNotFound
			}
			return err
		}
		if err := spaces.LockGraphTx(tx, p.GraphID); err != nil {
			return err
		}
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("id = ?", p.ID.String()).First(&p).Error; err != nil {
			return err
		}
		// Idempotent re-approval returns existing result.
		if p.Status == "approved" {
			return nil
		}
		if p.Status != "pending" {
			return ErrAlreadyDecided
		}
		if !now.Before(p.ExpiresAt) {
			_ = tx.Model(&ContextChangeProposal{}).Where("id = ?", p.ID.String()).Updates(map[string]any{"status": "expired", "decided_at": now}).Error
			return ErrExpired
		}
		if err := nodes.CheckSpaceActiveTx(tx, p.ContextSpaceID); err != nil {
			return err
		}
		if err := reevaluateApproverScopeTx(tx, &p, approver); err != nil {
			return err
		}

		appliedID, appliedVer, err := applyProposalTx(tx, &p, approver, now)
		if err != nil {
			return err
		}
		if err := tx.Model(&ContextChangeProposal{}).Where("id = ?", p.ID.String()).Updates(map[string]any{
			"status":            "approved",
			"decided_by":        approver.ID.String(),
			"decided_reason":    strings.TrimSpace(reason),
			"applied_entity_id": appliedID.String(),
			"applied_version":   appliedVer,
			"decided_at":        now,
			"applied_at":        now,
		}).Error; err != nil {
			return err
		}
		p.Status = "approved"
		p.DecidedBy = &approver.ID
		p.DecidedReason = strings.TrimSpace(reason)
		p.AppliedEntityID = &appliedID
		p.AppliedVersion = &appliedVer
		p.DecidedAt = &now
		p.AppliedAt = &now
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &p, nil
}

// reevaluateApproverScopeTx verifies current scoped access grants (deny-wins)
// and active owning Directive state for non-admin approvers at approval time.
func reevaluateApproverScopeTx(tx *gorm.DB, p *ContextChangeProposal, approver secid.Actor) error {
	if approver.Type == secid.ActorAgent {
		return ErrForbiddenTarget
	}
	if p.TargetDirectiveID != nil {
		if err := nodes.CheckDirectiveActiveTx(tx, p.TargetDirectiveID); err != nil {
			return err
		}
	}
	if approver.Type == secid.ActorAdmin {
		return nil
	}
	grants, err := access.ListForPrincipalTx(tx, p.WorkspaceID, p.ContextSpaceID, approver.Type, approver.ID, string(secauthz.CapVerifDecide))
	if err != nil {
		return err
	}
	baseAllow := approver.HasCapability(string(secauthz.CapVerifDecide))
	targetNode := uuid.Nil
	var dirID *uuid.UUID
	switch {
	case p.TargetNodeID != nil:
		targetNode = *p.TargetNodeID
		var n nodes.ContextNode
		if err := tx.Select("id, directive_id").Where("id = ? AND graph_id = ?", targetNode.String(), p.GraphID.String()).First(&n).Error; err == nil {
			dirID = n.DirectiveID
		}
	case p.TargetDirectiveID != nil:
		dirID = p.TargetDirectiveID
	case p.TargetKind == "node" && p.Operation == "create":
		var payload map[string]any
		_ = json.Unmarshal([]byte(p.Payload), &payload)
		if pStr, ok := payload["parent_id"].(string); ok && strings.TrimSpace(pStr) != "" {
			pid, pErr := uuid.Parse(strings.TrimSpace(pStr))
			if pErr != nil {
				return ErrInvalidPayload
			}
			var parent nodes.ContextNode
			if err := tx.Select("id, directive_id").Where("id = ? AND graph_id = ?", pid.String(), p.GraphID.String()).First(&parent).Error; err != nil {
				return err
			}
			if err := nodes.CheckDirectiveActiveTx(tx, parent.DirectiveID); err != nil {
				return err
			}
			targetNode = parent.ID
			dirID = parent.DirectiveID
		} else if dStr, ok := payload["directive_id"].(string); ok && strings.TrimSpace(dStr) != "" {
			did, dErr := uuid.Parse(strings.TrimSpace(dStr))
			if dErr != nil {
				return ErrInvalidPayload
			}
			if err := nodes.CheckDirectiveActiveTx(tx, &did); err != nil {
				return err
			}
			dirID = &did
		}
	}
	if !access.ResolveEffect(baseAllow, grants, p.ContextSpaceID, dirID, targetNode) {
		return ErrForbiddenTarget
	}
	return nil
}

// recordMutationProvenanceTx writes a structured provenance entry referencing
// the latest existing revision for (spaceID, nodeID) inside the caller's tx.
func recordMutationProvenanceTx(
	tx *gorm.DB,
	spaceID, nodeID uuid.UUID,
	nodeVersion int64,
	originType string,
	proposalID uuid.UUID,
	audit map[string]any,
	actorID uuid.UUID,
	actorType secid.ActorType,
	now time.Time,
) error {
	// Ensure we reference an existing revision row (fk_prov_revision).
	var revVersion int64
	if err := tx.Raw(`
		SELECT COALESCE(MAX(node_version), 0)
		FROM context_node_revisions
		WHERE context_space_id = ? AND node_id = ? AND node_version <= ?
	`, spaceID.String(), nodeID.String(), nodeVersion).Scan(&revVersion).Error; err != nil {
		return err
	}
	if revVersion < 1 {
		// Node predates revision tracking; skip FK-bound provenance insert rather than failing.
		return nil
	}
	noteBytes, _ := json.Marshal(audit)
	return tx.Exec(`
		INSERT INTO context_provenance_records (
			id, context_space_id, node_id, node_version, origin_type,
			source_ref, note, actor_id, actor_type, created_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`,
		shared.NewID().String(),
		spaceID.String(),
		nodeID.String(),
		revVersion,
		originType,
		"proposal:"+proposalID.String(),
		string(noteBytes),
		actorID.String(),
		string(actorType),
		now,
	).Error
}

// parseProposalContentDoc parses and validates a structured content_doc when
// provided, falling back to content.FromDescription only when content_doc is absent.
func parseProposalContentDoc(payload map[string]any) (content.Document, bool, error) {
	if rawDoc, hasDoc := payload["content_doc"]; hasDoc && rawDoc != nil {
		b, err := json.Marshal(rawDoc)
		if err != nil {
			return content.Document{}, true, ErrInvalidPayload
		}
		doc, err := content.Parse(b)
		if err != nil {
			return content.Document{}, true, err
		}
		if err := content.Validate(doc); err != nil {
			return content.Document{}, true, err
		}
		return doc, true, nil
	}
	if desc, hasDesc := payload["description"].(string); hasDesc {
		return content.FromDescription(desc), true, nil
	}
	return content.Document{Components: []content.Component{}}, false, nil
}

func wouldCreateRelCycleTx(tx *gorm.DB, graphID, srcID, dstID uuid.UUID, rt relationships.RelationshipType) (bool, error) {
	if !relationships.RequiresAcyclic(rt) {
		return false, nil
	}
	if srcID == dstID {
		return true, nil
	}
	var edges []struct {
		SourceNodeID uuid.UUID
		TargetNodeID uuid.UUID
	}
	if err := tx.Raw("SELECT source_node_id, target_node_id FROM context_relationships WHERE graph_id = ? AND relationship_type = ?",
		graphID.String(), string(rt)).Scan(&edges).Error; err != nil {
		return false, err
	}
	adj := make(map[uuid.UUID][]uuid.UUID)
	for _, e := range edges {
		adj[e.SourceNodeID] = append(adj[e.SourceNodeID], e.TargetNodeID)
	}
	visited := map[uuid.UUID]bool{dstID: true}
	stack := []uuid.UUID{dstID}
	for len(stack) > 0 {
		curr := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		for _, nxt := range adj[curr] {
			if nxt == srcID {
				return true, nil
			}
			if !visited[nxt] {
				visited[nxt] = true
				stack = append(stack, nxt)
			}
		}
	}
	return false, nil
}

func applyProposalTx(tx *gorm.DB, p *ContextChangeProposal, approver secid.Actor, now time.Time) (uuid.UUID, int64, error) {
	var payload map[string]any
	_ = json.Unmarshal([]byte(p.Payload), &payload)
	if payload == nil {
		payload = map[string]any{}
	}

	switch {
	case p.TargetKind == "node" && p.Operation == "create":
		name, _ := payload["name"].(string)
		if strings.TrimSpace(name) == "" {
			name = "Proposed Node"
		}
		ntStr, _ := payload["node_type"].(string)
		if ntStr == "" {
			ntStr = string(nodes.NodeTypeDocumentation)
		}
		if !nodes.IsValidNodeType(nodes.NodeType(ntStr)) {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		desc, _ := payload["description"].(string)
		doc, _, docErr := parseProposalContentDoc(payload)
		if docErr != nil {
			return uuid.Nil, 0, docErr
		}
		docBytes, _ := content.MarshalCanonical(doc)
		docHash, _ := content.Hash(doc)

		policy := "contextual"
		if polRaw, ok := payload["inheritance_policy"].(string); ok && strings.TrimSpace(polRaw) != "" {
			if !content.IsValidInheritancePolicy(polRaw) {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			policy = polRaw
		}

		var parentID *uuid.UUID
		var directiveID *uuid.UUID
		depth := 0
		path := ""
		nodeID := shared.NewID()

		if pStr, ok := payload["parent_id"].(string); ok && strings.TrimSpace(pStr) != "" {
			pid, err := uuid.Parse(strings.TrimSpace(pStr))
			if err != nil {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			var parent nodes.ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", pid.String(), p.GraphID.String()).First(&parent).Error; err != nil {
				return uuid.Nil, 0, err
			}
			if parent.Status == spaces.StatusArchived {
				return uuid.Nil, 0, nodes.ErrNodeArchived
			}
			if err := nodes.CheckDirectiveActiveTx(tx, parent.DirectiveID); err != nil {
				return uuid.Nil, 0, err
			}
			if parent.Depth+1 > 32 {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			parentID = &pid
			directiveID = parent.DirectiveID
			depth = parent.Depth + 1
			path = parent.Path + "/" + nodeID.String()
		} else {
			path = "/" + nodeID.String()
			if dStr, ok := payload["directive_id"].(string); ok && strings.TrimSpace(dStr) != "" {
				did, err := uuid.Parse(strings.TrimSpace(dStr))
				if err != nil {
					return uuid.Nil, 0, ErrInvalidPayload
				}
				if err := nodes.CheckDirectiveActiveTx(tx, &did); err != nil {
					return uuid.Nil, 0, err
				}
				directiveID = &did
			}
		}

		slug := shared.Slugify(name, "node") + "-" + nodeID.String()[len(nodeID.String())-6:]
		n := &nodes.ContextNode{
			ID:                   nodeID,
			GraphID:              p.GraphID,
			ContextSpaceID:       p.ContextSpaceID,
			ParentID:             parentID,
			DirectiveID:          directiveID,
			NodeType:             nodes.NodeType(ntStr),
			Name:                 strings.TrimSpace(name),
			Slug:                 slug,
			Description:          desc,
			Summary:              strings.TrimSpace(desc),
			ContentDoc:           string(docBytes),
			ContentSchemaVersion: content.CurrentSchemaVersion,
			ContentHash:          docHash,
			NodeVersion:          1,
			InheritancePolicy:    policy,
			VerificationState:    "needs_review", // Approval != verification
			Depth:                depth,
			Path:                 path,
			Metadata:             shared.JSONMap{},
			Status:               spaces.StatusActive,
			CreatedBy:            p.ProposedBy,
			CreatedByType:        p.ProposedByType,
			CreatedAt:            now,
			UpdatedAt:            now,
		}
		if err := tx.Create(n).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := nodes.SyncAssetReferencesTx(tx, p.ContextSpaceID, n.ID, doc, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := spaces.BumpGraphVersionTx(tx, p.GraphID, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := nodes.RecordRevisionTx(tx, n, nodes.ChangeSemantic, "Approved proposal "+p.ID.String(), approver.ID, approver.Type, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, n.ID, n.NodeVersion, "agent", p.ID, map[string]any{
			"operation":   "node.create",
			"proposal_id": p.ID.String(),
			"proposed_by": p.ProposedBy.String(),
			"approved_by": approver.ID.String(),
			"target_id":   n.ID.String(),
			"timestamp":   now.Format(time.RFC3339Nano),
			"before":      nil,
			"after": map[string]any{
				"node_version":       n.NodeVersion,
				"content_hash":       n.ContentHash,
				"verification_state": n.VerificationState,
				"parent_id":          optUUIDStr(n.ParentID),
				"directive_id":       optUUIDStr(n.DirectiveID),
			},
		}, p.ProposedBy, p.ProposedByType, now); err != nil {
			return uuid.Nil, 0, err
		}
		return nodeID, 1, nil

	case p.TargetKind == "node" && p.Operation == "update":
		if _, hasStatus := payload["status"]; hasStatus {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		var current nodes.ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", p.TargetNodeID.String(), p.GraphID.String()).First(&current).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if p.BaseVersion != nil && current.NodeVersion != *p.BaseVersion {
			return uuid.Nil, 0, ErrVersionConflict
		}
		if current.Status == spaces.StatusArchived {
			return uuid.Nil, 0, nodes.ErrNodeArchived
		}
		if err := nodes.CheckDirectiveActiveTx(tx, current.DirectiveID); err != nil {
			return uuid.Nil, 0, err
		}
		updates := map[string]any{
			"node_version":       gorm.Expr("node_version + 1"),
			"verification_state": "needs_review", // Approval != verification
			"updated_at":         now,
		}
		if name, ok := payload["name"].(string); ok && strings.TrimSpace(name) != "" {
			updates["name"] = strings.TrimSpace(name)
		}
		if summary, ok := payload["summary"].(string); ok {
			updates["summary"] = strings.TrimSpace(summary)
		}
		if polRaw, ok := payload["inheritance_policy"].(string); ok && strings.TrimSpace(polRaw) != "" {
			if !content.IsValidInheritancePolicy(polRaw) {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			updates["inheritance_policy"] = polRaw
		}
		if desc, ok := payload["description"].(string); ok {
			updates["description"] = desc
		}
		doc, hasDoc, docErr := parseProposalContentDoc(payload)
		if docErr != nil {
			return uuid.Nil, 0, docErr
		}
		if hasDoc {
			docBytes, _ := content.MarshalCanonical(doc)
			docHash, _ := content.Hash(doc)
			updates["content_doc"] = string(docBytes)
			updates["content_schema_version"] = content.CurrentSchemaVersion
			updates["content_hash"] = docHash
		}
		if err := tx.Model(&nodes.ContextNode{}).Where("id = ?", current.ID.String()).Updates(updates).Error; err != nil {
			return uuid.Nil, 0, err
		}
		var updated nodes.ContextNode
		if err := tx.Where("id = ?", current.ID.String()).First(&updated).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if hasDoc {
			if err := nodes.SyncAssetReferencesTx(tx, p.ContextSpaceID, updated.ID, doc, now); err != nil {
				return uuid.Nil, 0, err
			}
		}
		if err := spaces.BumpGraphVersionTx(tx, p.GraphID, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := nodes.RecordRevisionTx(tx, &updated, nodes.ChangeSemantic, "Approved proposal "+p.ID.String(), approver.ID, approver.Type, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, updated.ID, updated.NodeVersion, "agent", p.ID, map[string]any{
			"operation":   "node.update",
			"proposal_id": p.ID.String(),
			"proposed_by": p.ProposedBy.String(),
			"approved_by": approver.ID.String(),
			"target_id":   updated.ID.String(),
			"timestamp":   now.Format(time.RFC3339Nano),
			"before": map[string]any{
				"name":               current.Name,
				"node_version":       current.NodeVersion,
				"content_hash":       current.ContentHash,
				"verification_state": current.VerificationState,
			},
			"after": map[string]any{
				"name":               updated.Name,
				"node_version":       updated.NodeVersion,
				"content_hash":       updated.ContentHash,
				"verification_state": updated.VerificationState,
			},
		}, p.ProposedBy, p.ProposedByType, now); err != nil {
			return uuid.Nil, 0, err
		}
		return updated.ID, updated.NodeVersion, nil

	case p.TargetKind == "node" && p.Operation == "move":
		var current nodes.ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", p.TargetNodeID.String(), p.GraphID.String()).First(&current).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if p.BaseVersion != nil && current.NodeVersion != *p.BaseVersion {
			return uuid.Nil, 0, ErrVersionConflict
		}
		if current.IsMasterNode {
			return uuid.Nil, 0, nodes.ErrMasterNodeLifecycleLocked
		}
		if current.Status == spaces.StatusArchived {
			return uuid.Nil, 0, nodes.ErrNodeArchived
		}
		if err := nodes.CheckDirectiveActiveTx(tx, current.DirectiveID); err != nil {
			return uuid.Nil, 0, err
		}

		var newParentID *uuid.UUID
		newDepth := 0
		newPath := "/" + current.ID.String()
		if rawParent, ok := payload["new_parent_id"].(string); ok && strings.TrimSpace(rawParent) != "" {
			pid, err := uuid.Parse(strings.TrimSpace(rawParent))
			if err != nil {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			if pid == current.ID {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			var parent nodes.ContextNode
			if err := tx.Where("id = ? AND graph_id = ?", pid.String(), p.GraphID.String()).First(&parent).Error; err != nil {
				return uuid.Nil, 0, err
			}
			if parent.Status == spaces.StatusArchived {
				return uuid.Nil, 0, nodes.ErrNodeArchived
			}
			if strings.HasPrefix(parent.Path, current.Path+"/") {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			if (current.DirectiveID == nil) != (parent.DirectiveID == nil) ||
				(current.DirectiveID != nil && parent.DirectiveID != nil && *current.DirectiveID != *parent.DirectiveID) {
				return uuid.Nil, 0, ErrInvalidPayload
			}
			newParentID = &pid
			newDepth = parent.Depth + 1
			newPath = parent.Path + "/" + current.ID.String()
		}

		oldPathPrefix := current.Path + "/"
		depthDelta := newDepth - current.Depth
		var maxSubtreeDepth int
		if err := tx.Raw("SELECT COALESCE(MAX(depth), ?) FROM context_nodes WHERE graph_id = ? AND path LIKE ?",
			current.Depth, p.GraphID.String(), oldPathPrefix+"%").Scan(&maxSubtreeDepth).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if maxSubtreeDepth+depthDelta > 32 {
			return uuid.Nil, 0, ErrInvalidPayload
		}

		if err := tx.Model(&nodes.ContextNode{}).Where("id = ?", current.ID.String()).Updates(map[string]any{
			"parent_id":    newParentID,
			"depth":        newDepth,
			"path":         newPath,
			"node_version": gorm.Expr("node_version + 1"),
			"updated_at":   now,
		}).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := tx.Exec(`
			UPDATE context_nodes
			SET path = ? || substring(path from ?::int),
			    depth = depth + ?::int,
			    updated_at = ?
			WHERE graph_id = ? AND path LIKE ?
		`, newPath+"/", len(oldPathPrefix)+1, depthDelta, now, p.GraphID.String(), oldPathPrefix+"%").Error; err != nil {
			return uuid.Nil, 0, err
		}
		var updated nodes.ContextNode
		if err := tx.Where("id = ?", current.ID.String()).First(&updated).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := spaces.BumpGraphVersionTx(tx, p.GraphID, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := nodes.RecordRevisionTx(tx, &updated, nodes.ChangeStructural, "Approved move proposal "+p.ID.String(), approver.ID, approver.Type, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, updated.ID, updated.NodeVersion, "agent", p.ID, map[string]any{
			"operation":   "node.move",
			"proposal_id": p.ID.String(),
			"proposed_by": p.ProposedBy.String(),
			"approved_by": approver.ID.String(),
			"target_id":   updated.ID.String(),
			"timestamp":   now.Format(time.RFC3339Nano),
			"before": map[string]any{
				"parent_id":    optUUIDStr(current.ParentID),
				"path":         current.Path,
				"depth":        current.Depth,
				"node_version": current.NodeVersion,
			},
			"after": map[string]any{
				"parent_id":    optUUIDStr(updated.ParentID),
				"path":         updated.Path,
				"depth":        updated.Depth,
				"node_version": updated.NodeVersion,
			},
		}, p.ProposedBy, p.ProposedByType, now); err != nil {
			return uuid.Nil, 0, err
		}
		return updated.ID, updated.NodeVersion, nil

	case p.TargetKind == "node" && p.Operation == "archive":
		var current nodes.ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", p.TargetNodeID.String(), p.GraphID.String()).First(&current).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if p.BaseVersion != nil && current.NodeVersion != *p.BaseVersion {
			return uuid.Nil, 0, ErrVersionConflict
		}
		if current.IsMasterNode {
			return uuid.Nil, 0, nodes.ErrMasterNodeLifecycleLocked
		}
		if err := nodes.CheckDirectiveActiveTx(tx, current.DirectiveID); err != nil {
			return uuid.Nil, 0, err
		}
		if current.Status == spaces.StatusArchived {
			return uuid.Nil, 0, nodes.ErrNodeArchived
		}
		if err := tx.Model(&nodes.ContextNode{}).Where("id = ?", current.ID.String()).Updates(map[string]any{
			"status":       spaces.StatusArchived,
			"archived_at":  now,
			"node_version": gorm.Expr("node_version + 1"),
			"updated_at":   now,
		}).Error; err != nil {
			return uuid.Nil, 0, err
		}
		var archived nodes.ContextNode
		if err := tx.Where("id = ?", current.ID.String()).First(&archived).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := spaces.BumpGraphVersionTx(tx, p.GraphID, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := nodes.RecordRevisionTx(tx, &archived, nodes.ChangeLifecycle, "Approved archive proposal "+p.ID.String(), approver.ID, approver.Type, now); err != nil {
			return uuid.Nil, 0, err
		}
		if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, archived.ID, archived.NodeVersion, "agent", p.ID, map[string]any{
			"operation":   "node.archive",
			"proposal_id": p.ID.String(),
			"proposed_by": p.ProposedBy.String(),
			"approved_by": approver.ID.String(),
			"target_id":   archived.ID.String(),
			"timestamp":   now.Format(time.RFC3339Nano),
			"before": map[string]any{
				"status":       current.Status,
				"node_version": current.NodeVersion,
			},
			"after": map[string]any{
				"status":       archived.Status,
				"node_version": archived.NodeVersion,
			},
		}, p.ProposedBy, p.ProposedByType, now); err != nil {
			return uuid.Nil, 0, err
		}
		return archived.ID, archived.NodeVersion, nil

	case p.TargetKind == "verification" && p.Operation == "verify":
		var current nodes.ContextNode
		if err := tx.Where("id = ? AND graph_id = ?", p.TargetNodeID.String(), p.GraphID.String()).First(&current).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if p.BaseVersion != nil && current.NodeVersion != *p.BaseVersion {
			return uuid.Nil, 0, ErrVersionConflict
		}
		if current.Status == spaces.StatusArchived {
			return uuid.Nil, 0, nodes.ErrNodeArchived
		}
		fromState := current.VerificationState
		if fromState == "" {
			fromState = "draft"
		}
		if err := tx.Model(&nodes.ContextNode{}).Where("id = ?", current.ID.String()).Updates(map[string]any{
			"verification_state": "verified",
			"verified_version":   current.NodeVersion,
			"updated_at":         now,
		}).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := tx.Exec(`
			INSERT INTO context_verification_records (
				id, context_space_id, node_id, node_version, content_hash,
				from_state, to_state, action, reason, actor_id, actor_type, created_at
			) VALUES (?, ?, ?, ?, ?, ?, 'verified', 'decide', ?, ?, ?, ?)
		`, shared.NewID().String(), p.ContextSpaceID.String(), current.ID.String(), current.NodeVersion, current.ContentHash,
			fromState, "Approved verification proposal "+p.ID.String(), approver.ID.String(), string(approver.Type), now).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, current.ID, current.NodeVersion, "manual_verification", p.ID, map[string]any{
			"operation":   "verification.verify",
			"proposal_id": p.ID.String(),
			"proposed_by": p.ProposedBy.String(),
			"approved_by": approver.ID.String(),
			"target_id":   current.ID.String(),
			"timestamp":   now.Format(time.RFC3339Nano),
			"before": map[string]any{
				"verification_state": fromState,
				"node_version":       current.NodeVersion,
			},
			"after": map[string]any{
				"verification_state": "verified",
				"node_version":       current.NodeVersion,
			},
		}, approver.ID, approver.Type, now); err != nil {
			return uuid.Nil, 0, err
		}
		return current.ID, current.NodeVersion, nil

	case p.TargetKind == "relationship" && p.Operation == "create":
		srcStr, _ := payload["source_node_id"].(string)
		dstStr, _ := payload["target_node_id"].(string)
		rtStr, _ := payload["relationship_type"].(string)
		rt := relationships.RelationshipType(rtStr)
		if !relationships.IsValidType(rt) {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		srcID, err := uuid.Parse(srcStr)
		if err != nil {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		dstID, err := uuid.Parse(dstStr)
		if err != nil {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		if srcID == dstID {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		var cnt int64
		if err := tx.Raw("SELECT COUNT(*) FROM context_nodes WHERE graph_id = ? AND status = 'active' AND id IN (?, ?)",
			p.GraphID.String(), srcID.String(), dstID.String()).Scan(&cnt).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if cnt != 2 {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		hasCycle, err := wouldCreateRelCycleTx(tx, p.GraphID, srcID, dstID, rt)
		if err != nil {
			return uuid.Nil, 0, err
		}
		if hasCycle {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		label, _ := payload["label"].(string)
		metaStr := "{}"
		if metaRaw, ok := payload["metadata"]; ok && metaRaw != nil {
			if b, mErr := json.Marshal(metaRaw); mErr == nil {
				metaStr = string(b)
			}
		}
		rel := &relationships.ContextRelationship{
			ID:                  shared.NewID(),
			ContextSpaceID:      p.ContextSpaceID,
			GraphID:             p.GraphID,
			SourceNodeID:        srcID,
			TargetNodeID:        dstID,
			RelationshipType:    rt,
			Label:               strings.TrimSpace(label),
			Metadata:            metaStr,
			RelationshipVersion: 1,
			CreatedBy:           p.ProposedBy,
			CreatedByType:       p.ProposedByType,
			CreatedAt:           now,
			UpdatedAt:           now,
		}
		if err := tx.Create(rel).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := spaces.BumpGraphVersionTx(tx, p.GraphID, now); err != nil {
			return uuid.Nil, 0, err
		}
		var srcNode nodes.ContextNode
		if err := tx.Select("id, node_version").Where("id = ? AND graph_id = ?", srcID.String(), p.GraphID.String()).First(&srcNode).Error; err == nil {
			if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, srcNode.ID, srcNode.NodeVersion, "agent", p.ID, map[string]any{
				"operation":   "relationship.create",
				"proposal_id": p.ID.String(),
				"proposed_by": p.ProposedBy.String(),
				"approved_by": approver.ID.String(),
				"target_id":   rel.ID.String(),
				"timestamp":   now.Format(time.RFC3339Nano),
				"before":      nil,
				"after": map[string]any{
					"relationship_id":      rel.ID.String(),
					"source_node_id":       rel.SourceNodeID.String(),
					"target_node_id":       rel.TargetNodeID.String(),
					"relationship_type":    string(rel.RelationshipType),
					"label":                rel.Label,
					"relationship_version": rel.RelationshipVersion,
				},
			}, p.ProposedBy, p.ProposedByType, now); err != nil {
				return uuid.Nil, 0, err
			}
		}
		return rel.ID, 1, nil

	case p.TargetKind == "relationship" && p.Operation == "delete":
		if p.TargetRelationshipID == nil {
			return uuid.Nil, 0, ErrInvalidPayload
		}
		var rel relationships.ContextRelationship
		if err := tx.Where("id = ? AND graph_id = ?", p.TargetRelationshipID.String(), p.GraphID.String()).First(&rel).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if p.BaseVersion != nil && rel.RelationshipVersion != *p.BaseVersion {
			return uuid.Nil, 0, ErrVersionConflict
		}
		var relMeta map[string]any
		_ = json.Unmarshal([]byte(rel.Metadata), &relMeta)
		if relMeta == nil {
			relMeta = map[string]any{}
		}
		beforeSnap := map[string]any{
			"relationship_id":      rel.ID.String(),
			"source_node_id":       rel.SourceNodeID.String(),
			"target_node_id":       rel.TargetNodeID.String(),
			"relationship_type":    string(rel.RelationshipType),
			"label":                rel.Label,
			"metadata":             relMeta,
			"relationship_version": rel.RelationshipVersion,
		}
		// Persist deleted relationship metadata on the proposal row itself so it
		// remains recoverable even after the relationship (or endpoint node) is removed.
		var enrichedPayload map[string]any
		_ = json.Unmarshal([]byte(p.Payload), &enrichedPayload)
		if enrichedPayload == nil {
			enrichedPayload = map[string]any{}
		}
		enrichedPayload["_deleted_snapshot"] = beforeSnap
		enrichedBytes, _ := json.Marshal(enrichedPayload)
		// Mark approved and persist snapshot before deleting the relationship so
		// fk_prop_target_rel's ON DELETE SET NULL satisfies ck_prop_kind_op_target atomically.
		// Also cancel any competing pending proposals referencing the same relationship so
		// ON DELETE SET NULL does not leave them violating ck_prop_kind_op_target.
		if err := tx.Model(&ContextChangeProposal{}).Where("id = ?", p.ID.String()).Updates(map[string]any{
			"status":  "approved",
			"payload": string(enrichedBytes),
		}).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := tx.Model(&ContextChangeProposal{}).
			Where("graph_id = ? AND target_relationship_id = ? AND status = 'pending' AND id <> ?", p.GraphID.String(), rel.ID.String(), p.ID.String()).
			Updates(map[string]any{
				"status":         "cancelled",
				"decided_by":     approver.ID.String(),
				"decided_reason": "Target relationship deleted by approved proposal " + p.ID.String(),
				"decided_at":     now,
			}).Error; err != nil {
			return uuid.Nil, 0, err
		}
		p.Payload = string(enrichedBytes)
		var srcNode nodes.ContextNode
		if err := tx.Select("id, node_version").Where("id = ? AND graph_id = ?", rel.SourceNodeID.String(), p.GraphID.String()).First(&srcNode).Error; err == nil {
			if err := recordMutationProvenanceTx(tx, p.ContextSpaceID, srcNode.ID, srcNode.NodeVersion, "agent", p.ID, map[string]any{
				"operation":   "relationship.delete",
				"proposal_id": p.ID.String(),
				"proposed_by": p.ProposedBy.String(),
				"approved_by": approver.ID.String(),
				"target_id":   rel.ID.String(),
				"timestamp":   now.Format(time.RFC3339Nano),
				"before":      beforeSnap,
				"after":       nil,
			}, p.ProposedBy, p.ProposedByType, now); err != nil {
				return uuid.Nil, 0, err
			}
		}
		if err := tx.Where("id = ? AND graph_id = ?", rel.ID.String(), p.GraphID.String()).Delete(&relationships.ContextRelationship{}).Error; err != nil {
			return uuid.Nil, 0, err
		}
		if err := spaces.BumpGraphVersionTx(tx, p.GraphID, now); err != nil {
			return uuid.Nil, 0, err
		}
		return rel.ID, rel.RelationshipVersion, nil
	}

	return uuid.Nil, 0, errors.New("unsupported proposal target_kind/operation")
}
