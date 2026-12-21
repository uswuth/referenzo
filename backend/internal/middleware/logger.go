package middleware

import (
	"log/slog"
	"time"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

func RequestLogger(log *slog.Logger) fiber.Handler {
	return func(c fiber.Ctx) error {
		start := time.Now()
		err := c.Next()
		duration := time.Since(start)

		log.Info("http request",
			"request_id", shared.RequestID(c),
			"method", c.Method(),
			"path", c.Path(),
			"status", c.Response().StatusCode(),
			"duration_ms", duration.Milliseconds(),
		)

		return err
	}
}
