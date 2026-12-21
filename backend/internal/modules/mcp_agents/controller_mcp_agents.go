package mcpagents

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

type McpAgentController struct {
	Service   McpAgentServiceInterface `di.inject:"mcp_agents.service"`
	Validator *shared.Validator        `di.inject:"shared.validator"`
}

func (ctrl *McpAgentController) Register(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[CreateAgentRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	created, err := ctrl.Service.Register(c.Context(), wsID, userID, req)
	if err != nil {
		return err
	}
	return shared.Created(c, created)
}

func (ctrl *McpAgentController) List(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	items, err := ctrl.Service.List(c.Context(), wsID, userID)
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *McpAgentController) RotateCredential(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	rotated, err := ctrl.Service.RotateCredential(c.Context(), wsID, agentID, userID)
	if err != nil {
		return err
	}
	return shared.OK(c, rotated)
}

func (ctrl *McpAgentController) Revoke(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	if err := ctrl.Service.Revoke(c.Context(), wsID, agentID, userID); err != nil {
		return err
	}
	return shared.OK(c, fiber.Map{"revoked": true, "id": agentID.String()})
}

func (ctrl *McpAgentController) UpdatePermissions(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[UpdatePermissionsRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	updated, err := ctrl.Service.UpdatePermissions(c.Context(), wsID, agentID, userID, req.Scopes)
	if err != nil {
		return err
	}
	return shared.OK(c, updated)
}
