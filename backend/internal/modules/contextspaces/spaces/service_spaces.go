package spaces

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/workspaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type ServiceInterface interface {
	ResolveHumanActor(ctx context.Context, workspaceID, userID uuid.UUID) (secid.Actor, error)
	Create(ctx context.Context, workspaceID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error)
	List(ctx context.Context, workspaceID uuid.UUID, actor secid.Actor, includeArchived bool) ([]DTO, error)
	Get(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) (*DTO, error)
	Update(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req UpdateRequest) (*DTO, error)
	Archive(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) (*DTO, error)
	Restore(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) (*DTO, error)
	SetGlobalContext(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req SetGlobalContextRequest) (*DTO, error)
}

type Service struct {
	Repository RepositoryInterface                     `di.inject:"contextspaces.repository"`
	Workspaces workspaces.WorkspaceRepositoryInterface `di.inject:"workspaces.repository"`
	Authz      secauthz.ServiceInterface               `di.inject:"security.authorization_service"`
}

// ResolveHumanActor adapts an existing authenticated workspace participant into
// Referenzo's canonical product-wide Actor model.
func (s *Service) ResolveHumanActor(ctx context.Context, workspaceID, userID uuid.UUID) (secid.Actor, error) {
	ws, err := s.Workspaces.FindByID(ctx, workspaceID)
	if err != nil {
		if errors.Is(err, workspaces.ErrWorkspaceNotFound) {
			return secid.Actor{}, shared.NewNotFoundError("Workspace not found")
		}
		return secid.Actor{}, shared.NewInternalError(err)
	}

	if ws.OwnerID == userID {
		actor, _ := secauthz.ActorFromWorkspaceMembership(workspaceID, userID, true, string(workspaces.RoleOwner), "active")
		return actor, nil
	}

	member, err := s.Workspaces.FindMember(ctx, workspaceID, userID)
	if err != nil {
		if errors.Is(err, workspaces.ErrMembershipNotFound) {
			return secid.Actor{}, shared.NewForbiddenError("Access denied to this workspace")
		}
		return secid.Actor{}, shared.NewInternalError(err)
	}
	actor, ok := secauthz.ActorFromWorkspaceMembership(workspaceID, userID, false, string(member.Role), member.Status)
	if !ok {
		return secid.Actor{}, shared.NewForbiddenError("Workspace access is not active")
	}
	return actor, nil
}

func (s *Service) Create(ctx context.Context, workspaceID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID}, CapSpaceCreate); err != nil {
		return nil, err
	}

	if _, err := s.Workspaces.FindByID(ctx, workspaceID); err != nil {
		if errors.Is(err, workspaces.ErrWorkspaceNotFound) {
			return nil, shared.NewNotFoundError("Workspace not found")
		}
		return nil, shared.NewInternalError(err)
	}

	name := strings.TrimSpace(req.Name)
	if len(name) < 2 {
		return nil, shared.NewValidationError("Context space name must be at least 2 characters", nil)
	}

	spaceID := shared.NewID()
	slug, err := s.resolveSlug(ctx, workspaceID, spaceID, name, req.Slug)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	sortOrder := 0
	if req.SortOrder != nil {
		sortOrder = *req.SortOrder
	}

	cs := &ContextSpace{
		ID:            spaceID,
		WorkspaceID:   workspaceID,
		SpaceVersion:  1,
		Name:          name,
		Slug:          slug,
		Description:   strings.TrimSpace(req.Description),
		Icon:          strings.TrimSpace(req.Icon),
		Color:         strings.TrimSpace(req.Color),
		SortOrder:     sortOrder,
		Status:        StatusActive,
		CreatedBy:     actor.ID,
		CreatedByType: actor.Type,
		CreatedAt:     now,
		UpdatedAt:     now,
	}

	graph := &ContextGraph{
		ID:             shared.NewID(),
		ContextSpaceID: spaceID,
		WorkspaceID:    workspaceID,
		GraphVersion:   1,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	if err := s.Repository.CreateWithGraph(ctx, cs, graph); err != nil {
		if shared.IsUniqueViolation(err) {
			return nil, shared.NewConflictError("A context space with this slug already exists in the workspace")
		}
		return nil, shared.NewInternalError(err)
	}

	dto := toDTO(cs, graph)
	return &dto, nil
}

func (s *Service) resolveSlug(ctx context.Context, workspaceID, spaceID uuid.UUID, name, explicit string) (string, error) {
	if trimmed := strings.TrimSpace(explicit); trimmed != "" {
		slug := shared.Slugify(trimmed, "")
		if len(slug) < 2 {
			return "", shared.NewValidationError("Slug must contain at least 2 alphanumeric characters", nil)
		}
		if existing, err := s.Repository.FindBySlug(ctx, workspaceID, slug); err == nil && existing != nil {
			return "", shared.NewConflictError("A context space with this slug already exists in the workspace")
		}
		return slug, nil
	}
	base := shared.Slugify(name, "space")
	if len(base) < 2 {
		base = "space"
	}
	if existing, err := s.Repository.FindBySlug(ctx, workspaceID, base); err == nil && existing != nil {
		idStr := spaceID.String()
		return base + "-" + idStr[len(idStr)-6:], nil
	}
	return base, nil
}

func (s *Service) List(ctx context.Context, workspaceID uuid.UUID, actor secid.Actor, includeArchived bool) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID}, CapSpaceRead); err != nil {
		return nil, err
	}

	items, graphs, err := s.Repository.ListByWorkspace(ctx, workspaceID, includeArchived)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	out := make([]DTO, 0, len(items))
	for i := range items {
		cs := &items[i]
		out = append(out, toDTO(cs, graphs[cs.ID]))
	}
	return out, nil
}

func (s *Service) Get(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapSpaceRead); err != nil {
		return nil, err
	}

	cs, graph, err := s.Repository.FindByID(ctx, workspaceID, spaceID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context space not found")
	}

	dto := toDTO(cs, graph)
	return &dto, nil
}

func (s *Service) Update(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req UpdateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapSpaceUpdate); err != nil {
		return nil, err
	}

	cs, _, err := s.Repository.FindByID(ctx, workspaceID, spaceID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context space not found")
	}
	if cs.Status == StatusArchived {
		return nil, shared.NewConflictError("Context space is archived")
	}

	updates := make(map[string]any)
	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if len(name) < 2 {
			return nil, shared.NewValidationError("Context space name must be at least 2 characters", nil)
		}
		updates["name"] = name
	}
	// Renaming never alters slug; only an explicit slug update changes it.
	if req.Slug != nil {
		newSlug := shared.Slugify(*req.Slug, "")
		if len(newSlug) < 2 {
			return nil, shared.NewValidationError("Slug must contain at least 2 alphanumeric characters", nil)
		}
		if newSlug != cs.Slug {
			if existing, findErr := s.Repository.FindBySlug(ctx, workspaceID, newSlug); findErr == nil && existing != nil && existing.ID != cs.ID {
				return nil, shared.NewConflictError("A context space with this slug already exists in the workspace")
			}
			updates["slug"] = newSlug
		}
	}
	if req.Description != nil {
		updates["description"] = strings.TrimSpace(*req.Description)
	}
	if req.Icon != nil {
		updates["icon"] = strings.TrimSpace(*req.Icon)
	}
	if req.Color != nil {
		updates["color"] = strings.TrimSpace(*req.Color)
	}
	if req.SortOrder != nil {
		updates["sort_order"] = *req.SortOrder
	}
	if len(updates) == 0 {
		dto := toDTO(cs, nil)
		if existing, graph, findErr := s.Repository.FindByID(ctx, workspaceID, spaceID); findErr == nil {
			dto = toDTO(existing, graph)
		}
		return &dto, nil
	}
	updates["updated_at"] = time.Now().UTC()

	updated, updatedGraph, err := s.Repository.Update(ctx, workspaceID, spaceID, updates)
	if err != nil {
		if shared.IsUniqueViolation(err) {
			return nil, shared.NewConflictError("A context space with this slug already exists in the workspace")
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Context space not found")
	}

	dto := toDTO(updated, updatedGraph)
	return &dto, nil
}

func (s *Service) Archive(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapSpaceArchive); err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	cs, graph, err := s.Repository.Archive(ctx, workspaceID, spaceID, now)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context space not found")
	}

	dto := toDTO(cs, graph)
	return &dto, nil
}

func (s *Service) Restore(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapSpaceRestore); err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	cs, graph, err := s.Repository.Restore(ctx, workspaceID, spaceID, now)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context space not found")
	}

	dto := toDTO(cs, graph)
	return &dto, nil
}

func (s *Service) SetGlobalContext(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req SetGlobalContextRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapSpaceUpdate); err != nil {
		return nil, err
	}

	var nodeID *uuid.UUID
	if req.GlobalContextNodeID != nil && strings.TrimSpace(*req.GlobalContextNodeID) != "" {
		parsed, err := uuid.Parse(strings.TrimSpace(*req.GlobalContextNodeID))
		if err != nil {
			return nil, shared.NewBadRequestError("Invalid global_context_node_id")
		}
		nodeID = &parsed
	}

	cs, graph, err := s.Repository.SetGlobalContext(ctx, workspaceID, spaceID, nodeID, time.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, shared.NewNotFoundError("Context space not found")
		}
		if errors.Is(err, ErrArchived) {
			return nil, shared.NewConflictError("Context space is archived")
		}
		return nil, shared.NewBadRequestError(err.Error())
	}

	dto := toDTO(cs, graph)
	return &dto, nil
}
