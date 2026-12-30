package relationships

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository               `di.inject:"contextspaces.relationship_repository"`
	Nodes      nodes.RepositoryInterface `di.inject:"contextspaces.node_repository"`
	Authz      secauthz.ServiceInterface `di.inject:"security.authorization_service"`
}

func (s *Service) Create(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRelCreate); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	if !IsValidType(req.RelationshipType) {
		return nil, shared.NewValidationError("Unsupported relationship_type: "+string(req.RelationshipType), nil)
	}
	srcID, err := uuid.Parse(strings.TrimSpace(req.SourceNodeID))
	if err != nil {
		return nil, shared.NewBadRequestError("Invalid source_node_id")
	}
	dstID, err := uuid.Parse(strings.TrimSpace(req.TargetNodeID))
	if err != nil {
		return nil, shared.NewBadRequestError("Invalid target_node_id")
	}
	metaJSON := "{}"
	if req.Metadata != nil {
		if b, mErr := json.Marshal(req.Metadata); mErr == nil {
			metaJSON = string(b)
		}
	}
	now := time.Now().UTC()
	rel := &ContextRelationship{
		ID:                  shared.NewID(),
		ContextSpaceID:      spaceID,
		GraphID:             graphID,
		SourceNodeID:        srcID,
		TargetNodeID:        dstID,
		RelationshipType:    req.RelationshipType,
		Label:               strings.TrimSpace(req.Label),
		Metadata:            metaJSON,
		RelationshipVersion: 1,
		CreatedBy:           actor.ID,
		CreatedByType:       actor.Type,
		CreatedAt:           now,
		UpdatedAt:           now,
	}
	if err := s.Repository.Create(ctx, rel); err != nil {
		switch {
		case errors.Is(err, ErrSelfLoop), errors.Is(err, ErrCycle):
			return nil, shared.NewBadRequestError(err.Error())
		case errors.Is(err, nodes.ErrNotFound):
			return nil, shared.NewNotFoundError("Source or target node not found in graph")
		case errors.Is(err, spaces.ErrArchived), errors.Is(err, ErrArchived), errors.Is(err, nodes.ErrDirectiveArchived):
			return nil, shared.NewConflictError(err.Error())
		default:
			if shared.IsUniqueViolation(err) {
				return nil, shared.NewConflictError("Relationship already exists")
			}
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(rel)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, nodeID *uuid.UUID, rt *RelationshipType, direction string) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRelRead); err != nil {
		return nil, err
	}
	if _, err := s.Nodes.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	if rt != nil && !IsValidType(*rt) {
		return nil, shared.NewValidationError("Unsupported relationship_type: "+string(*rt), nil)
	}
	items, err := s.Repository.List(ctx, graphID, nodeID, rt, direction)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return out, nil
}

func (s *Service) Get(ctx context.Context, workspaceID, spaceID, graphID, relID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRelRead); err != nil {
		return nil, err
	}
	rel, err := s.Repository.FindByID(ctx, graphID, relID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Relationship not found")
	}
	dto := toDTO(rel)
	return &dto, nil
}

func (s *Service) Update(ctx context.Context, workspaceID, spaceID, graphID, relID uuid.UUID, actor secid.Actor, req UpdateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRelUpdate); err != nil {
		return nil, err
	}
	fields := make(map[string]any)
	if req.Label != nil {
		fields["label"] = strings.TrimSpace(*req.Label)
	}
	if req.Metadata != nil {
		if b, err := json.Marshal(req.Metadata); err == nil {
			fields["metadata"] = string(b)
		}
	}
	if len(fields) == 0 {
		return s.Get(ctx, workspaceID, spaceID, graphID, relID, actor)
	}
	rel, err := s.Repository.Update(ctx, graphID, relID, fields, time.Now().UTC())
	if err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return nil, shared.NewConflictError(err.Error())
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Relationship not found")
	}
	dto := toDTO(rel)
	return &dto, nil
}

func (s *Service) Delete(ctx context.Context, workspaceID, spaceID, graphID, relID uuid.UUID, actor secid.Actor) error {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapRelDelete); err != nil {
		return err
	}
	if err := s.Repository.Delete(ctx, graphID, relID, time.Now().UTC()); err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return shared.NewConflictError(err.Error())
		}
		return shared.MapRepoError(err, ErrNotFound, "Relationship not found")
	}
	return nil
}
