package workspaces

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *WorkspaceController, authMiddleware fiber.Handler) {
	group := router.Group("/workspaces")
	group.Get("/", authMiddleware, ctrl.ListMine)
	group.Post("/", authMiddleware, ctrl.Create)
	group.Post("/invitations/accept", authMiddleware, ctrl.AcceptInvitation)
	group.Get("/:id", authMiddleware, ctrl.GetMine)
	group.Get("/:id/members", authMiddleware, ctrl.ListMembers)
	group.Post("/:id/invitations", authMiddleware, ctrl.Invite)
}
