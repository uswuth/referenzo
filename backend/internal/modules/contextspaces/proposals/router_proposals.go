package proposals

import "github.com/gofiber/fiber/v3"

type Router struct {
	Controller *Controller `di.inject:"contextspaces.proposal_controller"`
}

func (r *Router) RegisterRoutes(group fiber.Router) {
	group.Post("/", r.Controller.Create)
	group.Get("/", r.Controller.List)
	group.Get("/:proposalId", r.Controller.Get)
	group.Post("/:proposalId/approve", r.Controller.Approve)
	group.Post("/:proposalId/reject", r.Controller.Reject)
	group.Post("/:proposalId/cancel", r.Controller.Cancel)
}
