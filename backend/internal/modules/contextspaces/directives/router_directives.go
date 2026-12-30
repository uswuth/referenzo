package directives

import "github.com/gofiber/fiber/v3"

type Router struct {
	Controller *Controller `di.inject:"contextspaces.directive_controller"`
}

func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Post("/", r.Controller.Create)
	group.Get("/", r.Controller.List)
	group.Get("/:directiveId", r.Controller.Get)
	group.Patch("/:directiveId", r.Controller.Update)
	group.Delete("/:directiveId", r.Controller.Archive)
	group.Post("/:directiveId/restore", r.Controller.Restore)
}
