package access

import (
	"context"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository                `di.inject:"contextspaces.access_repository"`
	Spaces     spaces.RepositoryInterface `di.inject:"contextspaces.repository"`
	Authz      secauthz.ServiceInterface  `di.inject:"security.authorization_service"`
}

func (s *Service) Upsert(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req UpsertRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapPermissionsManage); err != nil {
		return nil, err
	}
	if _, _, err := s.Spaces.FindByID(ctx, workspaceID, spaceID); err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space not found")
	}
	principalID, err := uuid.Parse(strings.TrimSpace(req.PrincipalID))
	if err != nil {
		return nil, shared.NewBadRequestError("Invalid principal_id")
	}
	capStr := strings.TrimSpace(req.Capability)
	if secauthz.IsAdministrative(secauthz.Capability(capStr)) {
		return nil, shared.NewBadRequestError("Administrative capabilities cannot be granted via scoped access grants")
	}
	var targetSpace, targetDir, targetNode *uuid.UUID
	count := 0
	if req.SpaceID != nil && strings.TrimSpace(*req.SpaceID) != "" {
		id, pErr := uuid.Parse(strings.TrimSpace(*req.SpaceID))
		if pErr != nil {
			return nil, shared.NewBadRequestError("Invalid space_id")
		}
		if id != spaceID {
			return nil, shared.NewBadRequestError("space_id must match route context space")
		}
		targetSpace = &id
		count++
	}
	if req.DirectiveID != nil && strings.TrimSpace(*req.DirectiveID) != "" {
		id, pErr := uuid.Parse(strings.TrimSpace(*req.DirectiveID))
		if pErr != nil {
			return nil, shared.NewBadRequestError("Invalid directive_id")
		}
		targetDir = &id
		count++
	}
	if req.NodeID != nil && strings.TrimSpace(*req.NodeID) != "" {
		id, pErr := uuid.Parse(strings.TrimSpace(*req.NodeID))
		if pErr != nil {
			return nil, shared.NewBadRequestError("Invalid node_id")
		}
		targetNode = &id
		count++
	}
	if count != 1 {
		return nil, shared.NewBadRequestError("Exactly one of space_id, directive_id, or node_id must be provided")
	}
	now := time.Now().UTC()
	g := &ContextAccessGrant{
		ID:             shared.NewID(),
		WorkspaceID:    workspaceID,
		ContextSpaceID: spaceID,
		PrincipalType:  req.PrincipalType,
		PrincipalID:    principalID,
		SpaceID:        targetSpace,
		DirectiveID:    targetDir,
		NodeID:         targetNode,
		Capability:     capStr,
		Effect:         req.Effect,
		CreatedBy:      actor.ID,
		CreatedAt:      now,
		UpdatedAt:      now,
	}
	saved, err := s.Repository.Upsert(ctx, g)
	if err != nil {
		return nil, shared.NewBadRequestError("Grant target does not exist in this context space")
	}
	dto := toDTO(saved)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapPermissionsManage); err != nil {
		return nil, err
	}
	items, err := s.Repository.ListBySpace(ctx, workspaceID, spaceID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return out, nil
}

func (s *Service) Delete(ctx context.Context, workspaceID, spaceID, grantID uuid.UUID, actor secid.Actor) error {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapPermissionsManage); err != nil {
		return err
	}
	if err := s.Repository.Delete(ctx, workspaceID, spaceID, grantID); err != nil {
		return shared.MapRepoError(err, ErrNotFound, "Access grant not found")
	}
	return nil
}
