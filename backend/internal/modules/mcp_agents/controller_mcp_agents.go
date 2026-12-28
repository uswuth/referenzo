package mcpagents

import (
	"context"
	"sync"
	"time"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

type McpAgentController struct {
	Service   McpAgentServiceInterface `di.inject:"mcp_agents.service"`
	Events    EventPublisher           `di.inject:"mcp_agents.events"`
	Validator *shared.Validator        `di.inject:"shared.validator"`

	ctxMu             sync.RWMutex
	shutdownCtx       context.Context
	heartbeatInterval time.Duration
}

// SetShutdownContext attaches an application-scoped context that terminates
// long-lived SSE streams cleanly on graceful shutdown.
func (ctrl *McpAgentController) SetShutdownContext(ctx context.Context) {
	ctrl.ctxMu.Lock()
	ctrl.shutdownCtx = ctx
	ctrl.ctxMu.Unlock()
}

func (ctrl *McpAgentController) getShutdownContext() context.Context {
	ctrl.ctxMu.RLock()
	ctx := ctrl.shutdownCtx
	ctrl.ctxMu.RUnlock()
	return ctx
}

// SetSSEHeartbeatInterval overrides the default Observatory SSE heartbeat interval.
// A non-positive duration restores defaultSSEHeartbeatInterval.
func (ctrl *McpAgentController) SetSSEHeartbeatInterval(d time.Duration) {
	ctrl.ctxMu.Lock()
	ctrl.heartbeatInterval = d
	ctrl.ctxMu.Unlock()
}

func (ctrl *McpAgentController) getSSEHeartbeatInterval() time.Duration {
	ctrl.ctxMu.RLock()
	d := ctrl.heartbeatInterval
	ctrl.ctxMu.RUnlock()
	if d <= 0 {
		return sseHeartbeatInterval
	}
	return d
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

func (ctrl *McpAgentController) ListCatalog(c fiber.Ctx) error {
	items, err := ctrl.Service.ListCatalog(c.Context())
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *McpAgentController) GetCatalogIcon(c fiber.Ctx) error {
	data, err := ctrl.Service.GetCatalogIcon(c.Context(), c.Params("slug"))
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderContentType, "image/svg+xml; charset=utf-8")
	c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
	c.Set("X-Content-Type-Options", "nosniff")
	return c.Send(data)
}
