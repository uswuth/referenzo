package proposals

import (
	"bytes"
	"strings"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

func bindOptionalDecision(c fiber.Ctx, validator *shared.Validator) (DecideRequest, error) {
	if len(bytes.TrimSpace(c.Body())) == 0 {
		return DecideRequest{}, nil
	}
	return shared.BindAndValidate[DecideRequest](c, validator)
}

type Controller struct {
	Service   *Service                `di.inject:"contextspaces.proposal_service"`
	Spaces    spaces.ServiceInterface `di.inject:"contextspaces.service"`
	Validator *shared.Validator       `di.inject:"shared.validator"`
}

func (ctrl *Controller) Create(c fiber.Ctx) error {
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
	req, err := shared.BindAndValidate[CreateRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Create(c.Context(), wsID, spaceID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) List(c fiber.Ctx) error {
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
	limit, offset := shared.ParsePaginationParams(c, DefaultListLimit, MaxListLimit)
	page, err := ctrl.Service.List(c.Context(), wsID, spaceID, ListQuery{
		Status: strings.TrimSpace(c.Query("status")),
		Limit:  limit,
		Offset: offset,
	}, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}

func (ctrl *Controller) Get(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	propID, err := shared.ParseUUIDParam(c.Params("proposalId"), "proposal ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Get(c.Context(), wsID, spaceID, propID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Approve(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	propID, err := shared.ParseUUIDParam(c.Params("proposalId"), "proposal ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := bindOptionalDecision(c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Approve(c.Context(), wsID, spaceID, propID, actor, req.Reason)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Reject(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	propID, err := shared.ParseUUIDParam(c.Params("proposalId"), "proposal ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := bindOptionalDecision(c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Reject(c.Context(), wsID, spaceID, propID, actor, req.Reason)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Cancel(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	propID, err := shared.ParseUUIDParam(c.Params("proposalId"), "proposal ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := bindOptionalDecision(c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Cancel(c.Context(), wsID, spaceID, propID, actor, req.Reason)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}
