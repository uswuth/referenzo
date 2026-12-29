package verification

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository               `di.inject:"contextspaces.verification_repository"`
	Nodes      nodes.RepositoryInterface `di.inject:"contextspaces.node_repository"`
	Authz      secauthz.ServiceInterface `di.inject:"security.authorization_service"`
}

func (s *Service) History(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapVerificationRead); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	items, err := s.Repository.History(ctx, spaceID, nodeID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return out, nil
}

func (s *Service) Propose(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req ProposeRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapVerificationPropose); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	rec, err := s.Repository.Transition(ctx, spaceID, graphID, nodeID, "propose", "needs_review", req.Reason, actor.ID, actor.Type, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, nodes.ErrNotFound):
			return nil, shared.NewNotFoundError("Context node not found")
		case errors.Is(err, spaces.ErrArchived), errors.Is(err, nodes.ErrNodeArchived), errors.Is(err, ErrDirectiveArchived):
			return nil, shared.NewConflictError(err.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(rec)
	return &dto, nil
}

func (s *Service) Decide(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req DecideRequest) (*DTO, error) {
	// Agents can NEVER self-verify nodes.
	if actor.Type == secid.ActorAgent {
		return nil, shared.NewForbiddenError("Agents cannot decide verification state")
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapVerificationDecide); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	rec, err := s.Repository.Transition(ctx, spaceID, graphID, nodeID, "decide", req.ToState, req.Reason, actor.ID, actor.Type, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, nodes.ErrNotFound):
			return nil, shared.NewNotFoundError("Context node not found")
		case errors.Is(err, spaces.ErrArchived), errors.Is(err, nodes.ErrNodeArchived), errors.Is(err, ErrDirectiveArchived):
			return nil, shared.NewConflictError(err.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(rec)
	return &dto, nil
}

// Queue returns the read-only needs_review verification queue for a Context Space.
func (s *Service) Queue(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, filter QueueFilter) (*QueuePageDTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapVerificationRead); err != nil {
		return nil, err
	}
	if filter.NodeType != "" && !nodes.IsValidNodeType(nodes.NodeType(filter.NodeType)) {
		return nil, shared.NewValidationError("Invalid node_type filter", nil)
	}
	page, err := s.Repository.ListReviewQueue(ctx, workspaceID, spaceID, actor, filter)
	if err != nil {
		switch {
		case errors.Is(err, spaces.ErrNotFound):
			return nil, shared.NewNotFoundError("Context space not found")
		case errors.Is(err, spaces.ErrArchived):
			return nil, shared.NewConflictError(err.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	return page, nil
}
