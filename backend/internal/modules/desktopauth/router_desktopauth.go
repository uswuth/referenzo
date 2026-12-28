package desktopauth

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *DesktopAuthController, authMiddleware, rateLimit fiber.Handler) {
	group := router.Group("/auth/desktop")

	group.Post("/authorize", rateLimit, ctrl.Authorize)
	group.Post("/exchange", rateLimit, ctrl.Exchange)
	group.Post("/refresh", rateLimit, ctrl.Refresh)

	group.Get("/transactions/:id", authMiddleware, ctrl.GetTransaction)
	group.Post("/transactions/:id/approve", authMiddleware, ctrl.Approve)
	group.Post("/transactions/:id/deny", authMiddleware, ctrl.Deny)
}
