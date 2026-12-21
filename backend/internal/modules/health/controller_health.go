package health

import (
	"net/http"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

type HealthController struct {
	Service HealthServiceInterface `di.inject:"health.service"`
}

func (ctrl *HealthController) Check(c fiber.Ctx) error {
	health := ctrl.Service.Check(c.Context())
	if health.Status != "ok" {
		return c.Status(http.StatusServiceUnavailable).JSON(shared.SuccessResponse[any]{
			Success:   true,
			Data:      health,
			RequestID: shared.RequestID(c),
		})
	}
	return shared.OK(c, health)
}
