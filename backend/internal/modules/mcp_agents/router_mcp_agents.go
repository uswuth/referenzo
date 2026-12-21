package mcpagents

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *McpAgentController, authMiddleware fiber.Handler) {
	catalog := router.Group("/agent-catalog")
	catalog.Get("/", ctrl.ListCatalog)
	catalog.Get("/:slug/icon", ctrl.GetCatalogIcon)

	group := router.Group("/workspaces/:workspaceId/agents", authMiddleware)
	group.Get("/", ctrl.List)
	group.Post("/", ctrl.Register)
	group.Post("/:agentId/rotate-credential", ctrl.RotateCredential)
	group.Put("/:agentId/permissions", ctrl.UpdatePermissions)
	group.Post("/:agentId/revoke", ctrl.Revoke)
}
