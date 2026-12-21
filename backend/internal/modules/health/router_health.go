package health

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *HealthController) {
	router.Get("/health", ctrl.Check)
}
