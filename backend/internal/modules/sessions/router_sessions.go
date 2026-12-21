package sessions

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *SessionController, authMiddleware fiber.Handler) {
	group := router.Group("/sessions", authMiddleware)
	group.Get("/", ctrl.List)
	group.Delete("/:id", ctrl.Revoke)
	group.Post("/revoke-all", ctrl.RevokeAll)
}
