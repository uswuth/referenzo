package middleware

import (
	"fmt"
	"log/slog"
	"runtime/debug"
	"strings"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

func SecurityHeaders(enableHSTS bool) fiber.Handler {
	return func(c fiber.Ctx) error {
		c.Set("X-Content-Type-Options", "nosniff")
		c.Set("X-Frame-Options", "DENY")
		c.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		c.Set("Content-Security-Policy", "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")
		c.Set("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
		if enableHSTS {
			c.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		}
		path := c.Path()
		if strings.HasPrefix(path, "/api/v1/auth/desktop") {
			c.Set("Referrer-Policy", "no-referrer")
		}
		if strings.HasPrefix(path, "/api/v1/auth") ||
			strings.HasPrefix(path, "/api/v1/profiles") ||
			strings.HasPrefix(path, "/api/v1/sessions") {
			c.Set("Cache-Control", "no-store")
			c.Set("Pragma", "no-cache")
		}
		return c.Next()
	}
}

func Recover(log *slog.Logger) fiber.Handler {
	return func(c fiber.Ctx) (err error) {
		defer func() {
			if r := recover(); r != nil {
				reqID, _ := c.Locals(shared.RequestIDLocalKey).(string)
				if log != nil {
					log.Error("panic recovered",
						"request_id", reqID,
						"method", c.Method(),
						"path", c.Path(),
						"panic", fmt.Sprintf("%v", r),
						"stack", string(debug.Stack()),
					)
				}
				err = shared.NewInternalError(fmt.Errorf("panic recovered: %v", r))
			}
		}()
		return c.Next()
	}
}
