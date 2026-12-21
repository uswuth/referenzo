package workspaces

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

type WorkspaceController struct {
	Service   WorkspaceServiceInterface `di.inject:"workspaces.service"`
	Validator *shared.Validator         `di.inject:"shared.validator"`
}

func (ctrl *WorkspaceController) Create(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[CreateWorkspaceRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	ws, err := ctrl.Service.Create(c.Context(), userID, req)
	if err != nil {
		return err
	}
	return shared.Created(c, ws)
}

func (ctrl *WorkspaceController) ListMine(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	items, err := ctrl.Service.ListMine(c.Context(), userID)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *WorkspaceController) GetMine(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("id"), "workspace id")
	if err != nil {
		return err
	}
	ws, err := ctrl.Service.GetMine(c.Context(), wsID, userID)
	if err != nil {
		return err
	}
	return shared.OK(c, ws)
}

func (ctrl *WorkspaceController) ListMembers(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("id"), "workspace id")
	if err != nil {
		return err
	}
	members, err := ctrl.Service.ListMembers(c.Context(), wsID, userID)
	if err != nil {
		return err
	}
	return shared.OK(c, members)
}

func (ctrl *WorkspaceController) Invite(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("id"), "workspace id")
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[InviteMemberRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	if err := ctrl.Service.InviteMember(c.Context(), wsID, userID, req); err != nil {
		return err
	}
	return shared.Created(c, fiber.Map{"invited": true})
}

func (ctrl *WorkspaceController) AcceptInvitation(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[AcceptInvitationRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	ws, err := ctrl.Service.AcceptInvitation(c.Context(), userID, req.Token)
	if err != nil {
		return err
	}
	return shared.OK(c, ws)
}
