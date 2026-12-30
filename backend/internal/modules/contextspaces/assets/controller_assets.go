package assets

import (
	"strings"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

type Controller struct {
	Service   *Service                `di.inject:"contextspaces.asset_service"`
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
	includeArchived := strings.EqualFold(strings.TrimSpace(c.Query("include_archived")), "true")
	items, err := ctrl.Service.List(c.Context(), wsID, spaceID, actor, includeArchived)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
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
	assetID, err := shared.ParseUUIDParam(c.Params("assetId"), "asset ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Get(c.Context(), wsID, spaceID, assetID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) ArchiveOrDelete(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	assetID, err := shared.ParseUUIDParam(c.Params("assetId"), "asset ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	hard := strings.EqualFold(strings.TrimSpace(c.Query("hard")), "true")
	dto, err := ctrl.Service.ArchiveOrDelete(c.Context(), wsID, spaceID, assetID, actor, hard)
	if err != nil {
		return err
	}
	if hard {
		return shared.OK(c, map[string]bool{"deleted": true})
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Restore(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	assetID, err := shared.ParseUUIDParam(c.Params("assetId"), "asset ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Restore(c.Context(), wsID, spaceID, assetID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}
