package relationships

import (
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

type Controller struct {
	Service   *Service                `di.inject:"contextspaces.relationship_service"`
	Spaces    spaces.ServiceInterface `di.inject:"contextspaces.service"`
	Validator *shared.Validator       `di.inject:"shared.validator"`
}

func parseIDs(c fiber.Ctx) (wsID, spaceID, graphID uuid.UUID, err error) {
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

func (ctrl *Controller) Create(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseIDs(c)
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
	dto, err := ctrl.Service.Create(c.Context(), wsID, spaceID, graphID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) List(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseIDs(c)
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	var nodeID *uuid.UUID
	if raw := strings.TrimSpace(c.Query("node_id")); raw != "" {
		id, parseErr := uuid.Parse(raw)
		if parseErr != nil {
			return shared.NewBadRequestError("Invalid node_id")
		}
		nodeID = &id
	}
	var rt *RelationshipType
	if raw := strings.TrimSpace(c.Query("relationship_type")); raw != "" {
		t := RelationshipType(raw)
		rt = &t
	}
	items, err := ctrl.Service.List(c.Context(), wsID, spaceID, graphID, actor, nodeID, rt, strings.TrimSpace(c.Query("direction")))
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *Controller) Get(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseIDs(c)
	if err != nil {
		return err
	}
	relID, err := shared.ParseUUIDParam(c.Params("relId"), "relationship ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Get(c.Context(), wsID, spaceID, graphID, relID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Update(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseIDs(c)
	if err != nil {
		return err
	}
	relID, err := shared.ParseUUIDParam(c.Params("relId"), "relationship ID")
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
	dto, err := ctrl.Service.Update(c.Context(), wsID, spaceID, graphID, relID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Delete(c fiber.Ctx) error {
	wsID, spaceID, graphID, err := parseIDs(c)
	if err != nil {
		return err
	}
	relID, err := shared.ParseUUIDParam(c.Params("relId"), "relationship ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	if err := ctrl.Service.Delete(c.Context(), wsID, spaceID, graphID, relID, actor); err != nil {
		return err
	}
	return shared.OK(c, map[string]bool{"deleted": true})
}
