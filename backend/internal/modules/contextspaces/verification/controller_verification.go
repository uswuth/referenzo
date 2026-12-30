package verification

import (
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

type Controller struct {
	Service   *Service                `di.inject:"contextspaces.verification_service"`
	Spaces    spaces.ServiceInterface `di.inject:"contextspaces.service"`
	Validator *shared.Validator       `di.inject:"shared.validator"`
}

func parseNodeIDs(c fiber.Ctx) (wsID, spaceID, graphID, nodeID uuid.UUID, err error) {
	wsID, err = shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return
	}
	spaceID, err = shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return
	}
	graphID, err = shared.ParseUUIDParam(c.Params("graphId"), "graph ID")
	if err != nil {
		return
	}
	nodeID, err = shared.ParseUUIDParam(c.Params("nodeId"), "node ID")
	return
}

func (ctrl *Controller) History(c fiber.Ctx) error {
	wsID, spaceID, graphID, nodeID, err := parseNodeIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	items, err := ctrl.Service.History(c.Context(), wsID, spaceID, graphID, nodeID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *Controller) Propose(c fiber.Ctx) error {
	wsID, spaceID, graphID, nodeID, err := parseNodeIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[ProposeRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Propose(c.Context(), wsID, spaceID, graphID, nodeID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) Decide(c fiber.Ctx) error {
	wsID, spaceID, graphID, nodeID, err := parseNodeIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[DecideRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Decide(c.Context(), wsID, spaceID, graphID, nodeID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) Queue(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	if strings.TrimSpace(c.Query("verification_state")) != "" {
		return shared.NewValidationError("verification_state filter is not supported on the review queue (queue is locked to needs_review)", nil)
	}
	limit, offset := shared.ParsePaginationParams(c, DefaultQueueLimit, MaxQueueLimit)
	filter := QueueFilter{
		NodeType: strings.TrimSpace(c.Query("node_type")),
		Limit:    limit,
		Offset:   offset,
	}
	if rawDir := strings.TrimSpace(c.Query("directive_id")); rawDir != "" {
		parsed, pErr := uuid.Parse(rawDir)
		if pErr != nil {
			return shared.NewValidationError("Invalid directive_id filter", nil)
		}
		filter.DirectiveID = &parsed
	}
	page, err := ctrl.Service.Queue(c.Context(), wsID, spaceID, actor, filter)
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}
