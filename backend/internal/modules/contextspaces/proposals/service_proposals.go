package proposals

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/relationships"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository                `di.inject:"contextspaces.proposal_repository"`
	Spaces     spaces.RepositoryInterface `di.inject:"contextspaces.repository"`
	Authz      secauthz.ServiceInterface  `di.inject:"security.authorization_service"`
}

func requiresBaseVersion(targetKind, operation string) bool {
	if targetKind == "node" && (operation == "update" || operation == "move" || operation == "archive") {
		return true
	}
	if targetKind == "relationship" && operation == "delete" {
		return true
	}
	if targetKind == "verification" && operation == "verify" {
		return true
	}
	return false
}

func (s *Service) Create(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if actor.Type == secid.ActorAdmin {
		return nil, shared.NewBadRequestError("Admins apply changes directly; proposals are for agents and collaborators")
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProposalCreate); err != nil {
		return nil, err
	}
	if req.TargetKind == "directive" {
		return nil, shared.NewForbiddenError("Directive lifecycle proposals are not supported via this endpoint")
	}
	if requiresBaseVersion(req.TargetKind, req.Operation) && req.BaseVersion == nil {
		return nil, shared.NewValidationError("base_version is required for this proposal operation", nil)
	}
	if req.TargetKind == "node" && req.Operation == "update" {
		if _, hasStatus := req.Payload["status"]; hasStatus {
			return nil, shared.NewValidationError("status cannot be modified via node update proposal", nil)
		}
	}
	if req.TargetKind == "node" && (req.Operation == "create" || req.Operation == "update") {
		if _, _, err := parseProposalContentDoc(req.Payload); err != nil {
			return nil, shared.NewValidationError("Invalid content_doc payload: "+err.Error(), nil)
		}
	}

	cs, graph, err := s.Spaces.FindByID(ctx, workspaceID, spaceID)
	if err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space not found")
	}
	if cs.Status == spaces.StatusArchived {
		return nil, shared.NewConflictError("Context space is archived")
	}
	var targetNode, targetRel, targetDir *uuid.UUID
	parseOpt := func(raw *string) (*uuid.UUID, error) {
		if raw == nil || strings.TrimSpace(*raw) == "" {
			return nil, nil
		}
		id, pErr := uuid.Parse(strings.TrimSpace(*raw))
		return &id, pErr
	}
	if targetNode, err = parseOpt(req.TargetNodeID); err != nil {
		return nil, shared.NewBadRequestError("Invalid target_node_id")
	}
	if targetRel, err = parseOpt(req.TargetRelationshipID); err != nil {
		return nil, shared.NewBadRequestError("Invalid target_relationship_id")
	}
	if targetDir, err = parseOpt(req.TargetDirectiveID); err != nil {
		return nil, shared.NewBadRequestError("Invalid target_directive_id")
	}

	// Pre-check target existence, active archive state, and Master Node protection.
	if targetNode != nil {
		var n nodes.ContextNode
		if err := s.Repository.DB.WithContext(ctx).
			Where("id = ? AND graph_id = ?", targetNode.String(), graph.ID.String()).
			First(&n).Error; err != nil {
			return nil, shared.NewNotFoundError("Target node not found")
		}
		if n.Status == spaces.StatusArchived {
			return nil, shared.NewConflictError("Target node is archived")
		}
		if (req.Operation == "archive" || req.Operation == "move") && n.IsMasterNode {
			return nil, shared.NewConflictError("Master node cannot be archived or moved")
		}
		if err := nodes.CheckDirectiveActiveTx(s.Repository.DB.WithContext(ctx), n.DirectiveID); err != nil {
			return nil, shared.NewConflictError("Owning directive is archived")
		}
	}
	if targetRel != nil {
		var rel relationships.ContextRelationship
		if err := s.Repository.DB.WithContext(ctx).
			Where("id = ? AND graph_id = ? AND context_space_id = ?", targetRel.String(), graph.ID.String(), spaceID.String()).
			First(&rel).Error; err != nil {
			return nil, shared.NewNotFoundError("Target relationship not found")
		}
		var endpoints []nodes.ContextNode
		if err := s.Repository.DB.WithContext(ctx).
			Select("id, status, directive_id").
			Where("graph_id = ? AND id IN (?, ?)", graph.ID.String(), rel.SourceNodeID.String(), rel.TargetNodeID.String()).
			Find(&endpoints).Error; err != nil {
			return nil, shared.NewInternalError(err)
		}
		if len(endpoints) != 2 {
			return nil, shared.NewConflictError("Target relationship endpoint is missing")
		}
		for _, ep := range endpoints {
			if ep.Status == spaces.StatusArchived {
				return nil, shared.NewConflictError("Target relationship references an archived node")
			}
			if err := nodes.CheckDirectiveActiveTx(s.Repository.DB.WithContext(ctx), ep.DirectiveID); err != nil {
				return nil, shared.NewConflictError("Target relationship references an archived directive")
			}
		}
	}

	hash := computePayloadHash(req.TargetKind, targetNode, targetRel, targetDir, req.Operation, req.BaseVersion, req.Payload)
	payloadBytes, _ := json.Marshal(req.Payload)
	now := time.Now().UTC()
	p := &ContextChangeProposal{
		ID:                   shared.NewID(),
		WorkspaceID:          workspaceID,
		ContextSpaceID:       spaceID,
		GraphID:              graph.ID,
		TargetKind:           req.TargetKind,
		TargetNodeID:         targetNode,
		TargetRelationshipID: targetRel,
		TargetDirectiveID:    targetDir,
		Operation:            req.Operation,
		BaseVersion:          req.BaseVersion,
		IdempotencyKey:       strings.TrimSpace(req.IdempotencyKey),
		PayloadHash:          &hash,
		Payload:              string(payloadBytes),
		Rationale:            strings.TrimSpace(req.Rationale),
		Status:               "pending",
		ProposedBy:           actor.ID,
		ProposedByType:       actor.Type,
		ExpiresAt:            now.Add(DefaultExpiry),
		CreatedAt:            now,
	}
	saved, err := s.Repository.CreateIdempotent(ctx, p)
	if err != nil {
		if errors.Is(err, ErrIdempotencyConflict) {
			return nil, shared.NewConflictError(err.Error())
		}
		if errors.Is(err, ErrMissingPayloadHash) {
			return nil, shared.NewValidationError(err.Error(), nil)
		}
		return nil, shared.NewBadRequestError("Invalid proposal target or operation combination")
	}
	dto := toDTO(saved)
	return &dto, nil
}

func (s *Service) Get(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProposalRead); err != nil {
		return nil, err
	}
	p, err := s.Repository.FindByID(ctx, workspaceID, spaceID, proposalID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Proposal not found")
	}
	// G-07: MCP agents can only view proposals they created (anti-enumeration via NOT_FOUND).
	if actor.Type == secid.ActorAgent && p.ProposedBy != actor.ID {
		return nil, shared.NewNotFoundError("Proposal not found")
	}
	dto := toDTO(p)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID uuid.UUID, q ListQuery, actor secid.Actor) (*PageDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProposalRead); err != nil {
		return nil, err
	}
	var proposedBy *uuid.UUID
	if actor.Type == secid.ActorAgent {
		id := actor.ID
		proposedBy = &id
	}
	limit := q.Limit
	if limit <= 0 {
		limit = DefaultListLimit
	}
	if limit > MaxListLimit {
		limit = MaxListLimit
	}
	offset := q.Offset
	if offset < 0 {
		offset = 0
	}
	items, total, err := s.Repository.List(ctx, workspaceID, spaceID, proposedBy, strings.TrimSpace(q.Status), limit, offset)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return &PageDTO{
		Items:  out,
		Total:  total,
		Limit:  limit,
		Offset: offset,
	}, nil
}

func (s *Service) Approve(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID, actor secid.Actor, reason string) (*DTO, error) {
	if actor.Type == secid.ActorAgent {
		return nil, shared.NewForbiddenError("Agents cannot approve proposals")
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProposalDecide); err != nil {
		return nil, err
	}
	p, err := s.Repository.Approve(ctx, workspaceID, spaceID, proposalID, actor, reason, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return nil, shared.NewNotFoundError("Proposal not found")
		case errors.Is(err, ErrForbiddenTarget):
			return nil, shared.NewForbiddenError(err.Error())
		case errors.Is(err, ErrInvalidPayload):
			return nil, shared.NewValidationError(err.Error(), nil)
		case errors.Is(err, ErrAlreadyDecided), errors.Is(err, ErrExpired), errors.Is(err, ErrVersionConflict), errors.Is(err, spaces.ErrArchived), errors.Is(err, nodes.ErrNodeArchived), errors.Is(err, nodes.ErrDirectiveArchived), errors.Is(err, nodes.ErrMasterNodeLifecycleLocked):
			return nil, shared.NewConflictError(err.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(p)
	return &dto, nil
}

func (s *Service) Reject(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID, actor secid.Actor, reason string) (*DTO, error) {
	if actor.Type == secid.ActorAgent {
		return nil, shared.NewForbiddenError("Agents cannot reject proposals")
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProposalDecide); err != nil {
		return nil, err
	}
	p, err := s.Repository.RejectOrCancel(ctx, workspaceID, spaceID, proposalID, "rejected", actor.ID, false, reason, time.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrAlreadyDecided) {
			return nil, shared.NewConflictError(err.Error())
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Proposal not found")
	}
	dto := toDTO(p)
	return &dto, nil
}

func (s *Service) Cancel(ctx context.Context, workspaceID, spaceID, proposalID uuid.UUID, actor secid.Actor, reason string) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapProposalCancel); err != nil {
		return nil, err
	}
	ownerOnly := actor.Type == secid.ActorAgent
	p, err := s.Repository.RejectOrCancel(ctx, workspaceID, spaceID, proposalID, "cancelled", actor.ID, ownerOnly, reason, time.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrAlreadyDecided) {
			return nil, shared.NewConflictError(err.Error())
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Proposal not found")
	}
	dto := toDTO(p)
	return &dto, nil
}
