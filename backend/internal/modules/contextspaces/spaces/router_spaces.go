package spaces

import "github.com/gofiber/fiber/v3"

// Router owns all Context Space route definitions and receives its controller via DI.
type Router struct {
	Controller *Controller `di.inject:"contextspaces.controller"`
}

// RegisterRoutes mounts Context Space routes on the supplied parent group.
// Callers own the shared prefix (/workspaces/:workspaceId/context-spaces) and actor middleware.
func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Post("/", r.Controller.Create)
	group.Get("/", r.Controller.List)
	group.Get("/:spaceId", r.Controller.Get)
	group.Patch("/:spaceId", r.Controller.Update)
	group.Delete("/:spaceId", r.Controller.Archive)
	group.Post("/:spaceId/restore", r.Controller.Restore)
	group.Put("/:spaceId/global-context", r.Controller.SetGlobalContext)
}
