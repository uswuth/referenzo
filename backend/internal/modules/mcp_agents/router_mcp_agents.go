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
	group.Get("/:agentId/connections", ctrl.ListConnections)
	group.Get("/:agentId/activity", ctrl.ListAgentActivity)
	group.Get("/:agentId/activity/:eventId", ctrl.GetAgentActivityEvent)
	group.Get("/:agentId/summary", ctrl.GetAgentSummary)

	observatory := router.Group("/workspaces/:workspaceId/observatory", authMiddleware)
	observatory.Get("/activity", ctrl.ListWorkspaceActivity)
	observatory.Get("/summary", ctrl.GetObservatorySummary)
	observatory.Get("/events", ctrl.StreamObservatoryEvents)
}
