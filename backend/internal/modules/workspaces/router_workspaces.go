package workspaces

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *WorkspaceController, authMiddleware fiber.Handler) {
	group := router.Group("/workspaces", authMiddleware)
	group.Get("/", ctrl.ListMine)
	group.Post("/", ctrl.Create)
	group.Post("/invitations/accept", ctrl.AcceptInvitation)
	group.Get("/:id", ctrl.GetMine)
	group.Get("/:id/members", ctrl.ListMembers)
	group.Post("/:id/invitations", ctrl.Invite)
}
