package relationships

import "github.com/gofiber/fiber/v3"

type Router struct {
	Controller *Controller `di.inject:"contextspaces.relationship_controller"`
}

func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Post("/", r.Controller.Create)
	group.Get("/", r.Controller.List)
	group.Get("/:relId", r.Controller.Get)
	group.Patch("/:relId", r.Controller.Update)
	group.Delete("/:relId", r.Controller.Delete)
}
