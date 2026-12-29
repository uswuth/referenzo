package nodes

import (
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

type Controller struct {
	Service   ServiceInterface        `di.inject:"contextspaces.node_service"`
	Spaces    spaces.ServiceInterface `di.inject:"contextspaces.service"`
	Validator *shared.Validator       `di.inject:"shared.validator"`
}

func parseGraphRouteIDs(c fiber.Ctx) (wsID, spaceID, graphID uuid.UUID, err error) {
	wsID, err = shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return
	}
	spaceID, err = shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return
	}
	graphID, err = shared.ParseUUIDParam(c.Params("graphId"), "graph ID")
	return
}

func (ctrl *Controller) CreateRoot(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[CreateRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.CreateRoot(c.Context(), wsID, spaceID, graphID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) CreateChild(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	parentID, err := shared.ParseUUIDParam(c.Params("nodeId"), "parent node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[CreateRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.CreateChild(c.Context(), wsID, spaceID, graphID, parentID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) List(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	limit, offset := shared.ParsePaginationParams(c, DefaultPageLimit, MaxPageLimit)
	q := ListQuery{
		RootsOnly:       strings.EqualFold(strings.TrimSpace(c.Query("roots_only")), "true"),
		IncludeArchived: strings.EqualFold(strings.TrimSpace(c.Query("include_archived")), "true"),
		Limit:           limit,
		Offset:          offset,
	}
	if rawParent := strings.TrimSpace(c.Query("parent_id")); rawParent != "" {
		pid, parseErr := uuid.Parse(rawParent)
		if parseErr != nil {
			return shared.NewBadRequestError("Invalid parent_id query parameter")
		}
		q.ParentID = &pid
	}
	if rawType := strings.TrimSpace(c.Query("node_type")); rawType != "" {
		nt := NodeType(rawType)
		q.NodeType = &nt
	}
	page, err := ctrl.Service.List(c.Context(), wsID, spaceID, graphID, actor, q)
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}

func (ctrl *Controller) Get(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Get(c.Context(), wsID, spaceID, graphID, nodeID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Update(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[UpdateRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Update(c.Context(), wsID, spaceID, graphID, nodeID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) ArchiveOrDelete(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	cascade := strings.EqualFold(strings.TrimSpace(c.Query("cascade")), "true")
	hardDelete := strings.EqualFold(strings.TrimSpace(c.Query("hard")), "true")
	dto, err := ctrl.Service.ArchiveOrDelete(c.Context(), wsID, spaceID, graphID, nodeID, actor, cascade, hardDelete)
	if err != nil {
		return err
	}
	if hardDelete {
		return shared.OK(c, map[string]bool{"deleted": true})
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Restore(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Restore(c.Context(), wsID, spaceID, graphID, nodeID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) ListChildren(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	parentID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	includeArchived := strings.EqualFold(strings.TrimSpace(c.Query("include_archived")), "true")
	limit, offset := shared.ParsePaginationParams(c, DefaultPageLimit, MaxPageLimit)
	page, err := ctrl.Service.ListChildren(c.Context(), wsID, spaceID, graphID, parentID, actor, includeArchived, limit, offset)
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}

func (ctrl *Controller) GetDescendants(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	includeArchived := strings.EqualFold(strings.TrimSpace(c.Query("include_archived")), "true")
	limit, offset := shared.ParsePaginationParams(c, DefaultPageLimit, MaxPageLimit)
	page, err := ctrl.Service.GetDescendants(c.Context(), wsID, spaceID, graphID, nodeID, actor, includeArchived, limit, offset)
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}

func (ctrl *Controller) GetAncestors(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	items, err := ctrl.Service.GetAncestors(c.Context(), wsID, spaceID, graphID, nodeID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *Controller) Move(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[MoveRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Move(c.Context(), wsID, spaceID, graphID, nodeID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) BulkUpdatePositions(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[BulkUpdatePositionsRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	result, err := ctrl.Service.BulkUpdatePositions(c.Context(), wsID, spaceID, graphID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, result)
}

func (ctrl *Controller) ListRevisions(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	items, err := ctrl.Service.ListRevisions(c.Context(), wsID, spaceID, graphID, nodeID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *Controller) GetRevision(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	ver, err := strconv.ParseInt(strings.TrimSpace(c.Params("version")), 10, 64)
	if err != nil || ver < 1 {
		return shared.NewBadRequestError("Invalid revision version")
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	item, err := ctrl.Service.GetRevision(c.Context(), wsID, spaceID, graphID, nodeID, ver, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, item)
}

func (ctrl *Controller) SetEntryPoint(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseGraphRouteIDs(c)
	if err != nil {
		return err
	}
	nodeID, err := shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[SetEntryPointRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.SetEntryPoint(c.Context(), wsID, spaceID, graphID, nodeID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}
