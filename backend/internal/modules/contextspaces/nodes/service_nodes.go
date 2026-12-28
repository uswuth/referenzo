package nodes

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type ServiceInterface interface {
	CreateRoot(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error)
	CreateChild(ctx context.Context, workspaceID, spaceID, graphID, parentID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error)
	Get(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) (*DTO, error)
	List(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, q ListQuery) (*PageDTO, error)
	ListChildren(ctx context.Context, workspaceID, spaceID, graphID, parentID uuid.UUID, actor secid.Actor, includeArchived bool, limit, offset int) (*PageDTO, error)
	GetDescendants(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, includeArchived bool, limit, offset int) (*PageDTO, error)
	GetAncestors(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) ([]DTO, error)
	Update(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req UpdateRequest) (*DTO, error)
	Move(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req MoveRequest) (*DTO, error)
	BulkUpdatePositions(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, req BulkUpdatePositionsRequest) (*BulkPositionsResultDTO, error)
	ArchiveOrDelete(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, cascade, hardDelete bool) (*DTO, error)
	Restore(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) (*DTO, error)
}

type Service struct {
	Repository RepositoryInterface       `di.inject:"contextspaces.node_repository"`
	Authz      secauthz.ServiceInterface `di.inject:"security.authorization_service"`
}

func (s *Service) authorizeAndVerifyGraph(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, capability secauthz.Capability) error {
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID, SpaceID: &spaceID}, capability); err != nil {
		return err
	}
	if _, err := s.Repository.VerifyGraphOwnership(ctx, workspaceID, spaceID, graphID); err != nil {
		return shared.MapRepoError(err, spaces.ErrNotFound, "Context space or graph not found")
	}
	return nil
}

func (s *Service) resolveSlug(ctx context.Context, graphID, nodeID uuid.UUID, name, explicit string) (string, error) {
	if trimmed := strings.TrimSpace(explicit); trimmed != "" {
		slug := shared.Slugify(trimmed, "")
		if len(slug) < 2 {
			return "", shared.NewValidationError("Slug must contain at least 2 alphanumeric characters", nil)
		}
		if existing, err := s.Repository.FindBySlug(ctx, graphID, slug); err == nil && existing != nil {
			return "", shared.NewConflictError("A node with this slug already exists in the graph")
		}
		return slug, nil
	}
	base := shared.Slugify(name, "node")
	if len(base) < 2 {
		base = "node"
	}
	if existing, err := s.Repository.FindBySlug(ctx, graphID, base); err == nil && existing != nil {
		idStr := nodeID.String()
		return base + "-" + idStr[len(idStr)-6:], nil
	}
	return base, nil
}

func (s *Service) createNode(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, parentID *uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasNodeCreate); err != nil {
		return nil, err
	}
	if !IsValidNodeType(req.NodeType) {
		return nil, shared.NewValidationError("Unsupported node_type: "+string(req.NodeType), nil)
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, shared.NewValidationError("Node name is required", nil)
	}

	nodeID := shared.NewID()
	slug, err := s.resolveSlug(ctx, graphID, nodeID, name, req.Slug)
	if err != nil {
		return nil, err
	}

	var posX, posY float64
	if req.PositionX != nil {
		posX = *req.PositionX
	}
	if req.PositionY != nil {
		posY = *req.PositionY
	}
	sortOrder := 0
	if req.SortOrder != nil {
		sortOrder = *req.SortOrder
	}
	meta := req.Metadata
	if meta == nil {
		meta = shared.JSONMap{}
	}

	now := time.Now().UTC()
	node := &ContextNode{
		ID:             nodeID,
		GraphID:        graphID,
		ContextSpaceID: spaceID,
		ParentID:       parentID,
		NodeType:       req.NodeType,
		Name:           name,
		Slug:           slug,
		Description:    strings.TrimSpace(req.Description),
		PositionX:      posX,
		PositionY:      posY,
		Width:          req.Width,
		Height:         req.Height,
		SortOrder:      sortOrder,
		Metadata:       meta,
		Status:         spaces.StatusActive,
		CreatedBy:      actor.ID,
		CreatedByType:  actor.Type,
		CreatedAt:      now,
		UpdatedAt:      now,
	}

	if err := s.Repository.CreateWithParentCheck(ctx, node, parentID, DefaultMaxDepth); err != nil {
		switch {
		case errors.Is(err, spaces.ErrNotFound):
			return nil, shared.NewNotFoundError("Context space or graph not found")
		case errors.Is(err, ErrNotFound):
			return nil, shared.NewNotFoundError("Parent node not found in graph")
		case errors.Is(err, ErrParentArchived):
			return nil, shared.NewBadRequestError(ErrParentArchived.Error())
		case errors.Is(err, ErrMaxDepthExceeded):
			return nil, shared.NewBadRequestError(ErrMaxDepthExceeded.Error())
		default:
			if shared.IsUniqueViolation(err) {
				return nil, shared.NewConflictError("A node with this slug already exists in the graph")
			}
			return nil, shared.NewInternalError(err)
		}
	}

	dto := toDTO(node)
	return &dto, nil
}

func (s *Service) CreateRoot(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	return s.createNode(ctx, workspaceID, spaceID, graphID, nil, actor, req)
}

func (s *Service) CreateChild(ctx context.Context, workspaceID, spaceID, graphID, parentID uuid.UUID, actor secid.Actor, req CreateRequest) (*DTO, error) {
	return s.createNode(ctx, workspaceID, spaceID, graphID, &parentID, actor, req)
}

func (s *Service) Get(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasRead); err != nil {
		return nil, err
	}
	node, err := s.Repository.FindByID(ctx, graphID, nodeID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context node not found")
	}
	dto := toDTO(node)
	return &dto, nil
}

func (s *Service) List(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, q ListQuery) (*PageDTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasRead); err != nil {
		return nil, err
	}
	if q.NodeType != nil && !IsValidNodeType(*q.NodeType) {
		return nil, shared.NewValidationError("Unsupported node_type: "+string(*q.NodeType), nil)
	}
	q.Limit, q.Offset = shared.NormalizePagination(q.Limit, q.Offset, DefaultPageLimit, MaxPageLimit)
	items, total, err := s.Repository.List(ctx, graphID, q)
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
		Limit:  q.Limit,
		Offset: q.Offset,
	}, nil
}

func (s *Service) ListChildren(ctx context.Context, workspaceID, spaceID, graphID, parentID uuid.UUID, actor secid.Actor, includeArchived bool, limit, offset int) (*PageDTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasRead); err != nil {
		return nil, err
	}
	if _, err := s.Repository.FindByID(ctx, graphID, parentID); err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Parent node not found")
	}
	limit, offset = shared.NormalizePagination(limit, offset, DefaultPageLimit, MaxPageLimit)
	items, total, err := s.Repository.List(ctx, graphID, ListQuery{
		ParentID:        &parentID,
		IncludeArchived: includeArchived,
		Limit:           limit,
		Offset:          offset,
	})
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

func (s *Service) GetDescendants(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, includeArchived bool, limit, offset int) (*PageDTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasRead); err != nil {
		return nil, err
	}
	node, err := s.Repository.FindByID(ctx, graphID, nodeID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context node not found")
	}
	limit, offset = shared.NormalizePagination(limit, offset, DefaultPageLimit, MaxPageLimit)
	items, total, err := s.Repository.FindDescendants(ctx, graphID, node.Path, includeArchived, limit, offset)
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

func (s *Service) GetAncestors(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) ([]DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasRead); err != nil {
		return nil, err
	}
	node, err := s.Repository.FindByID(ctx, graphID, nodeID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context node not found")
	}

	parts := strings.Split(strings.TrimPrefix(node.Path, "/"), "/")
	if len(parts) <= 1 {
		return []DTO{}, nil
	}
	ancestorIDs := make([]uuid.UUID, 0, len(parts)-1)
	for _, p := range parts[:len(parts)-1] {
		if id, parseErr := uuid.Parse(p); parseErr == nil {
			ancestorIDs = append(ancestorIDs, id)
		}
	}
	rows, err := s.Repository.FindByIDs(ctx, graphID, ancestorIDs)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	byID := make(map[uuid.UUID]*ContextNode, len(rows))
	for i := range rows {
		byID[rows[i].ID] = &rows[i]
	}
	ordered := make([]DTO, 0, len(ancestorIDs))
	for _, id := range ancestorIDs {
		if n, ok := byID[id]; ok {
			ordered = append(ordered, toDTO(n))
		}
	}
	return ordered, nil
}

func (s *Service) Update(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req UpdateRequest) (*DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasNodeUpdate); err != nil {
		return nil, err
	}
	node, err := s.Repository.FindByID(ctx, graphID, nodeID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrNotFound, "Context node not found")
	}

	bumpVersion := false
	updates := make(map[string]any)
	if req.NodeType != nil {
		if !IsValidNodeType(*req.NodeType) {
			return nil, shared.NewValidationError("Unsupported node_type: "+string(*req.NodeType), nil)
		}
		updates["node_type"] = *req.NodeType
		bumpVersion = true
	}
	if req.Name != nil {
		name := strings.TrimSpace(*req.Name)
		if name == "" {
			return nil, shared.NewValidationError("Node name cannot be empty", nil)
		}
		updates["name"] = name
		bumpVersion = true
	}
	if req.Slug != nil {
		newSlug := shared.Slugify(*req.Slug, "")
		if len(newSlug) < 2 {
			return nil, shared.NewValidationError("Slug must contain at least 2 alphanumeric characters", nil)
		}
		if newSlug != node.Slug {
			if existing, findErr := s.Repository.FindBySlug(ctx, graphID, newSlug); findErr == nil && existing != nil && existing.ID != node.ID {
				return nil, shared.NewConflictError("A node with this slug already exists in the graph")
			}
			updates["slug"] = newSlug
			bumpVersion = true
		}
	}
	if req.Description != nil {
		updates["description"] = strings.TrimSpace(*req.Description)
		bumpVersion = true
	}
	if req.PositionX != nil {
		updates["position_x"] = *req.PositionX
	}
	if req.PositionY != nil {
		updates["position_y"] = *req.PositionY
	}
	if req.Width != nil {
		updates["width"] = *req.Width
	}
	if req.Height != nil {
		updates["height"] = *req.Height
	}
	if req.SortOrder != nil {
		updates["sort_order"] = *req.SortOrder
		bumpVersion = true
	}
	if req.Metadata != nil {
		updates["metadata"] = req.Metadata
		bumpVersion = true
	}

	if len(updates) == 0 {
		dto := toDTO(node)
		return &dto, nil
	}

	updated, err := s.Repository.Update(ctx, graphID, nodeID, updates, bumpVersion, time.Now().UTC())
	if err != nil {
		if shared.IsUniqueViolation(err) {
			return nil, shared.NewConflictError("A node with this slug already exists in the graph")
		}
		return nil, shared.MapRepoError(err, ErrNotFound, "Context node not found")
	}

	dto := toDTO(updated)
	return &dto, nil
}

func (s *Service) Move(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, req MoveRequest) (*DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasNodeMove); err != nil {
		return nil, err
	}

	var newParentID *uuid.UUID
	if req.ParentID != nil && strings.TrimSpace(*req.ParentID) != "" {
		parsed, err := uuid.Parse(strings.TrimSpace(*req.ParentID))
		if err != nil {
			return nil, shared.NewBadRequestError("Invalid destination parent_id")
		}
		newParentID = &parsed
	}

	moved, err := s.Repository.MoveSubtree(ctx, graphID, nodeID, newParentID, req.SortOrder, DefaultMaxDepth, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return nil, shared.NewNotFoundError("Source or destination node not found in graph")
		case errors.Is(err, ErrCyclicHierarchy):
			return nil, shared.NewBadRequestError(ErrCyclicHierarchy.Error())
		case errors.Is(err, ErrMaxDepthExceeded):
			return nil, shared.NewBadRequestError(ErrMaxDepthExceeded.Error())
		case errors.Is(err, ErrParentArchived):
			return nil, shared.NewBadRequestError(ErrParentArchived.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}

	dto := toDTO(moved)
	return &dto, nil
}

func (s *Service) BulkUpdatePositions(ctx context.Context, workspaceID, spaceID, graphID uuid.UUID, actor secid.Actor, req BulkUpdatePositionsRequest) (*BulkPositionsResultDTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasNodeUpdate); err != nil {
		return nil, err
	}
	updated, skipped, err := s.Repository.BulkUpdatePositions(ctx, graphID, req.Nodes, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidNodeID):
			return nil, shared.NewBadRequestError(ErrInvalidNodeID.Error())
		case errors.Is(err, ErrCrossGraphNode):
			return nil, shared.NewBadRequestError(ErrCrossGraphNode.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	return &BulkPositionsResultDTO{
		UpdatedCount: updated,
		SkippedCount: skipped,
	}, nil
}

func (s *Service) ArchiveOrDelete(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor, cascade, hardDelete bool) (*DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasNodeDelete); err != nil {
		return nil, err
	}

	if hardDelete {
		if err := s.Repository.DeleteSubtree(ctx, graphID, nodeID, cascade); err != nil {
			switch {
			case errors.Is(err, ErrNotFound):
				return nil, shared.NewNotFoundError("Context node not found")
			case errors.Is(err, ErrHasChildren):
				return nil, shared.NewConflictError("Node has child nodes; pass cascade=true to delete the subtree")
			default:
				return nil, shared.NewInternalError(err)
			}
		}
		return nil, nil
	}

	archived, err := s.Repository.ArchiveSubtree(ctx, graphID, nodeID, cascade, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return nil, shared.NewNotFoundError("Context node not found")
		case errors.Is(err, ErrHasChildren):
			return nil, shared.NewConflictError("Node has active child nodes; pass cascade=true to archive the subtree")
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(archived)
	return &dto, nil
}

func (s *Service) Restore(ctx context.Context, workspaceID, spaceID, graphID, nodeID uuid.UUID, actor secid.Actor) (*DTO, error) {
	if err := s.authorizeAndVerifyGraph(ctx, workspaceID, spaceID, graphID, actor, CapCanvasNodeUpdate); err != nil {
		return nil, err
	}
	restored, err := s.Repository.Restore(ctx, graphID, nodeID, time.Now().UTC())
	if err != nil {
		switch {
		case errors.Is(err, ErrNotFound):
			return nil, shared.NewNotFoundError("Context node not found")
		case errors.Is(err, ErrParentMissing):
			return nil, shared.NewConflictError(ErrParentMissing.Error())
		case errors.Is(err, ErrParentArchived):
			return nil, shared.NewBadRequestError(ErrParentArchived.Error())
		default:
			return nil, shared.NewInternalError(err)
		}
	}
	dto := toDTO(restored)
	return &dto, nil
}
