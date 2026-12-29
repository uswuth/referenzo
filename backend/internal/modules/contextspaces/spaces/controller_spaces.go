package spaces

import (
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/middleware"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type Controller struct {
	Service   ServiceInterface                   `di.inject:"contextspaces.service"`
	McpAgents mcpagents.McpAgentServiceInterface `di.inject:"mcp_agents.service"`
	Validator *shared.Validator                  `di.inject:"shared.validator"`
}

// ActorMiddleware authenticates MCP agent credentials directly when present,
// otherwise delegates to the existing JWT/session middleware so no second auth
// system is introduced.
func (ctrl *Controller) ActorMiddleware(humanAuthMW fiber.Handler) fiber.Handler {
	return func(c fiber.Ctx) error {
		token := extractMcpToken(c)
		if token != "" {
			agent, scopes, err := ctrl.McpAgents.AuthenticateSecret(c.Context(), token)
			if err != nil {
				return shared.NewUnauthorizedError("Invalid, expired, or revoked MCP agent credential")
			}
			agentID := agent.ID
			c.Locals(secid.LocalActorKey, secid.Actor{
				ID:           agentID,
				Type:         secid.ActorAgent,
				WorkspaceID:  agent.WorkspaceID,
				AgentID:      &agentID,
				CredentialOK: true,
				Capabilities: secauthz.CapabilitiesFromMcpScopes(scopes),
			})
			return c.Next()
		}
		return humanAuthMW(c)
	}
}

// ResolveActor returns the verified MCP agent actor if present, or resolves
// the authenticated human user for the given workspace.
func ResolveActor(c fiber.Ctx, svc ServiceInterface, workspaceID uuid.UUID) (secid.Actor, error) {
	if actor, ok := c.Locals(secid.LocalActorKey).(secid.Actor); ok {
		return actor, nil
	}
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return secid.Actor{}, err
	}
	return svc.ResolveHumanActor(c.Context(), workspaceID, userID)
}

func (ctrl *Controller) Create(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[CreateRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Create(c.Context(), wsID, actor, req)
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
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	includeArchived := strings.EqualFold(strings.TrimSpace(c.Query("include_archived")), "true")
	items, err := ctrl.Service.List(c.Context(), wsID, actor, includeArchived)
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
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Get(c.Context(), wsID, spaceID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Update(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[UpdateRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Update(c.Context(), wsID, spaceID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) Archive(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Archive(c.Context(), wsID, spaceID, actor)
	if err != nil {
		return err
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
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.Restore(c.Context(), wsID, spaceID, actor)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func (ctrl *Controller) SetGlobalContext(c fiber.Ctx) error {
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace ID")
	if err != nil {
		return err
	}
	spaceID, err := shared.ParseUUIDParam(c.Params("spaceId"), "context space ID")
	if err != nil {
		return err
	}
	actor, err := ResolveActor(c, ctrl.Service, wsID)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[SetGlobalContextRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	dto, err := ctrl.Service.SetGlobalContext(c.Context(), wsID, spaceID, actor, req)
	if err != nil {
		return err
	}
	return shared.OK(c, dto)
}

func extractMcpToken(c fiber.Ctx) string {
	auth := strings.TrimSpace(c.Get("Authorization"))
	if len(auth) > 7 && strings.EqualFold(auth[:7], "Bearer ") {
		candidate := strings.TrimSpace(auth[7:])
		if strings.HasPrefix(candidate, "rfz_mcp_") {
			return candidate
		}
	}
	if xToken := strings.TrimSpace(c.Get("X-MCP-Token")); xToken != "" {
		return xToken
	}
	return ""
}
