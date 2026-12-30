package directives

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/content"
	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Service struct {
	Repository *Repository                `di.inject:"contextspaces.directive_repository"`
	Spaces     spaces.RepositoryInterface `di.inject:"contextspaces.repository"`
	Authz      secauthz.ServiceInterface  `di.inject:"security.authorization_service"`
}

func (s *Service) Create(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapDirectiveCreate); err != nil {
		return nil, err
	}
	cs, graph, err := s.Spaces.FindByID(ctx, workspaceID, spaceID)
	if err != nil {
		return nil, shared.MapRepoError(err, spaces.ErrNotFound, "Context space not found")
	}
	if cs.Status == spaces.StatusArchived {
		return nil, shared.NewConflictError("Context space is archived")
	}
	if graph == nil {
		return nil, shared.NewNotFoundError("Context graph not found")
	}
	dirID := shared.NewID()
	masterID := shared.NewID()
	name := strings.TrimSpace(req.Name)
	slug := shared.Slugify(req.Slug, "")
	if slug == "" {
		slug = shared.Slugify(name, "directive")
	}
	scope := req.DefaultRetrievalScope
	if scope == "" {
		scope = "branch"
	}
	inheritGlobal := true
	if req.InheritGlobalRules != nil {
		inheritGlobal = *req.InheritGlobalRules
	}
	sortOrder := 0
	if req.SortOrder != nil {
		sortOrder = *req.SortOrder
	}
	now := time.Now().UTC()
	doc := content.FromDescription(strings.TrimSpace(req.Description))
	docBytes, err := content.MarshalCanonical(doc)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	docHash, err := content.Hash(doc)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	d := &ContextDirective{
		ID:                    dirID,
		ContextSpaceID:        spaceID,
		GraphID:               graph.ID,
		MasterNodeID:          masterID,
		MasterNodeIsMaster:    true,
		Name:                  name,
		Slug:                  slug,
		Description:           strings.TrimSpace(req.Description),
		Icon:                  strings.TrimSpace(req.Icon),
		Color:                 strings.TrimSpace(req.Color),
		DefaultRetrievalScope: scope,
		InheritGlobalRules:    inheritGlobal,
		SortOrder:             sortOrder,
		DirectiveVersion:      1,
		Status:                spaces.StatusActive,
		CreatedBy:             actor.ID,
		CreatedByType:         actor.Type,
		CreatedAt:             now,
		UpdatedAt:             now,
	}
	master := &nodes.ContextNode{
		ID:                   masterID,
		GraphID:              graph.ID,
		ContextSpaceID:       spaceID,
		DirectiveID:          &dirID,
		IsMasterNode:         true,
		ParentID:             nil,
		NodeType:             nodes.NodeTypeDocumentation,
		Name:                 name,
		Slug:                 "dir-" + slug + "-" + dirID.String()[len(dirID.String())-6:],
		Description:          strings.TrimSpace(req.Description),
		Summary:              strings.TrimSpace(req.Description),
		ContentDoc:           string(docBytes),
		ContentSchemaVersion: content.CurrentSchemaVersion,
		ContentHash:          docHash,
		NodeVersion:          1,
		InheritancePolicy:    "always_inherit",
		IsEntryPoint:         true,
		EntryPointSlug:       &slug,
		VerificationState:    "draft",
		Depth:                0,
		Path:                 "/" + masterID.String(),
		Metadata:             shared.JSONMap{},
		Status:               spaces.StatusActive,
		CreatedBy:            actor.ID,
		CreatedByType:        actor.Type,
		CreatedAt:            now,
		UpdatedAt:            now,
	}
	if err := s.Repository.CreateWithMasterNode(ctx, workspaceID, d, master); err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return nil, shared.NewConflictError("Context space is archived")
		}
		if shared.IsUniqueViolation(err) {
			return nil, shared.NewConflictError("A directive with this slug already exists in the context space")
		}
		return nil, shared.NewInternalError(err)
	}
	dto := toDTO(d)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID uuid.UUID, actor secid.Actor, includeArchived bool) ([]DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapDirectiveRead); err != nil {
		return nil, err
	}
	items, err := s.Repository.List(ctx, spaceID, includeArchived)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]DTO, 0, len(items))
	for i := range items {
		out = append(out, toDTO(&items[i]))
	}
	return out, nil
}

func (s *Service) Get(ctx context.Context, workspaceID, spaceID, directiveID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapDirectiveRead); err != nil {
		return nil, err
	}
	d, err := s.Repository.FindByID(ctx, spaceID, directiveID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context directive not found")
	}
	dto := toDTO(d)
	return &dto, nil
}

func (s *Service) Update(ctx context.Context, workspaceID, spaceID, directiveID uuid.UUID, actor secid.Actor, req UpdateRequest) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, CapDirectiveUpdate); err != nil {
		return nil, err
	}
	fields := make(map[string]any)
	if req.Name != nil {
		fields["name"] = strings.TrimSpace(*req.Name)
	}
	if req.Slug != nil {
		fields["slug"] = shared.Slugify(*req.Slug, "")
	}
	if req.Description != nil {
		fields["description"] = strings.TrimSpace(*req.Description)
	}
	if req.Icon != nil {
		fields["icon"] = strings.TrimSpace(*req.Icon)
	}
	if req.Color != nil {
		fields["color"] = strings.TrimSpace(*req.Color)
	}
	if req.DefaultRetrievalScope != nil {
		fields["default_retrieval_scope"] = *req.DefaultRetrievalScope
	}
	if req.InheritGlobalRules != nil {
		fields["inherit_global_rules"] = *req.InheritGlobalRules
	}
	if req.SortOrder != nil {
		fields["sort_order"] = *req.SortOrder
	}
	d, err := s.Repository.Update(ctx, spaceID, directiveID, fields, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return nil, shared.NewNotFoundError("Context directive not found")
		case errors.Is(err, spaces.ErrArchived), errors.Is(err, ErrArchived):
			return nil, shared.NewConflictError(err.Error())
		case shared.IsUniqueViolation(err):
			return nil, shared.NewConflictError("A directive with this slug already exists in the context space")
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(d)
	return &dto, nil
}

func (s *Service) Archive(ctx context.Context, workspaceID, spaceID, directiveID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapDirectiveArchive); err != nil {
		return nil, err
	}
	d, err := s.Repository.SetStatus(ctx, spaceID, directiveID, spaces.StatusArchived, time.Now().UTC())
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context directive not found")
	}
	dto := toDTO(d)
	return &dto, nil
}

func (s *Service) Restore(ctx context.Context, workspaceID, spaceID, directiveID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, secauthz.CapDirectiveRestore); err != nil {
		return nil, err
	}
	d, err := s.Repository.SetStatus(ctx, spaceID, directiveID, spaces.StatusActive, time.Now().UTC())
	if err != nil {
		if errors.Is(err, spaces.ErrArchived) {
			return nil, shared.NewConflictError("Context space is archived")
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Context directive not found")
	}
	dto := toDTO(d)
	return &dto, nil
}
