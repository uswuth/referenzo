package contextpacks

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/spaces"
	"referenzo/backend/internal/shared"
)

type Controller struct {
	Service   *Service                `di.inject:"contextspaces.pack_service"`
	Spaces    spaces.ServiceInterface `di.inject:"contextspaces.service"`
	Validator *shared.Validator       `di.inject:"shared.validator"`
}

func (ctrl *Controller) RegisterRoutes(group fiber.Router) {
	group.Post("/preview", ctrl.Preview)
	group.Post("/", ctrl.CreatePack)
	group.Get("/", ctrl.ListPacks)
	group.Get("/:packId", ctrl.GetPack)
	group.Patch("/:packId", ctrl.UpdateConfig)
	group.Post("/:packId/snapshots", ctrl.SaveSnapshot)
	group.Post("/:packId/archive", ctrl.ArchivePack)
	group.Post("/:packId/restore", ctrl.RestorePack)
}

func (ctrl *Controller) Preview(c fiber.Ctx) error {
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
	req, err := shared.BindAndValidate[PreviewRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	res, err := ctrl.Service.Preview(c.Context(), wsID, spaceID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, res)
}

func (ctrl *Controller) CreatePack(c fiber.Ctx) error {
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
	req, err := shared.BindAndValidate[CreatePackRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.CreatePack(c.Context(), wsID, spaceID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, dto)
}

func (ctrl *Controller) ListPacks(c fiber.Ctx) error {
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
	includeArchived := c.Query("include_archived") == "true"
	items, err := ctrl.Service.ListPacks(c.Context(), wsID, spaceID, actor, includeArchived)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *Controller) GetPack(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	packID, err := shared.ParseUUIDParam(c.Params("packId"), "context pack ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.GetPack(c.Context(), wsID, spaceID, packID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) UpdateConfig(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	packID, err := shared.ParseUUIDParam(c.Params("packId"), "context pack ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[UpdatePackRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.UpdateConfig(c.Context(), wsID, spaceID, packID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) SaveSnapshot(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	packID, err := shared.ParseUUIDParam(c.Params("packId"), "context pack ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	var req SaveSnapshotRequest
	if len(c.Body()) > 0 {
		req, err = shared.BindAndValidate[SaveSnapshotRequest](c, ctrl.Validator)
		if err != nil {
			return err
		}
	}
	ver, err := ctrl.Service.CreateSnapshot(c.Context(), wsID, spaceID, packID, actor, req)
	if err != nil {
		return err
	}
	return shared.Created(c, ver)
}

func (ctrl *Controller) ArchivePack(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	packID, err := shared.ParseUUIDParam(c.Params("packId"), "context pack ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.ArchivePack(c.Context(), wsID, spaceID, packID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) RestorePack(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	packID, err := shared.ParseUUIDParam(c.Params("packId"), "context pack ID")
	if err != nil {
		return err
	}
	actor, err := spaces.ResolveActor(c, ctrl.Spaces, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.RestorePack(c.Context(), wsID, spaceID, packID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}
