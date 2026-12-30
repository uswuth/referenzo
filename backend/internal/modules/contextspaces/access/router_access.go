package access

import "github.com/gofiber/fiber/v3"

type Router struct {
	Controller *Controller `di.inject:"contextspaces.access_controller"`
}

func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Get("/", r.Controller.List)
	group.Put("/", r.Controller.Upsert)
	group.Delete("/:grantId", r.Controller.Delete)
}
