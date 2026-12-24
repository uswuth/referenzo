package contextspaces

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
)

// Router is the parent Context Spaces router. It owns the shared prefix and
// actor middleware and delegates all endpoint registration to injected submodule routers.
type Router struct {
	SpaceController *spaces.Controller `di.inject:"contextspaces.controller"`
	SpacesRouter    *spaces.Router     `di.inject:"contextspaces.space_router"`
	NodesRouter     *nodes.Router      `di.inject:"contextspaces.node_router"`
}

// RegisterRoutes composes child submodule routers under the shared workspace prefix.
func (r *Router) RegisterRoutes(api fiber.Router, authMiddleware fiber.Handler) {
	group := api.Group("/workspaces/:workspaceId/context-spaces", r.SpaceController.ActorMiddleware(authMiddleware))
	r.SpacesRouter.RegisterRoutes(group)
	r.NodesRouter.RegisterRoutes(group.Group("/:spaceId/graphs/:graphId/nodes"))
}
