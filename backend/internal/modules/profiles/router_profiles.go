package profiles

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *ProfileController, authMiddleware fiber.Handler) {
	group := router.Group("/profiles", authMiddleware)
	group.Get("/me", ctrl.Me)
	group.Put("/me", ctrl.UpdateMe)
	group.Patch("/me", ctrl.UpdateMe)
	group.Put("/me/address", ctrl.UpdateMyAddress)
	group.Patch("/me/address", ctrl.UpdateMyAddress)
	group.Get("/:id", ctrl.GetPublic)
}
