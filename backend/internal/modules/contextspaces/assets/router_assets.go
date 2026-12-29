package assets

import "github.com/gofiber/fiber/v3"

type Router struct {
	Controller *Controller `di.inject:"contextspaces.asset_controller"`
}

func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Post("/", r.Controller.Create)
	group.Get("/", r.Controller.List)
	group.Get("/:assetId", r.Controller.Get)
	group.Delete("/:assetId", r.Controller.ArchiveOrDelete)
	group.Post("/:assetId/restore", r.Controller.Restore)
}
