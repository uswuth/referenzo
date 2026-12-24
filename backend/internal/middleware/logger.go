package middleware

import (
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

var sensitiveQueryKeys = map[string]struct{}{
	"token":         {},
	"access_token":  {},
	"refresh_token": {},
	"code":          {},
	"secret":        {},
	"password":      {},
	"api_key":       {},
	"apikey":        {},
	"key":           {},
}

func RequestLogger(log *slog.Logger) fiber.Handler {
	return func(c fiber.Ctx) error {
		start := time.Now()
		err := c.Next()
		duration := time.Since(start)
		status := c.Response().StatusCode()

		// Never call Body() on a streaming response (e.g., SSE): fasthttp drains
		// the entire stream into a buffer before sending headers, causing deadlock.
		respBytes := 0
		if !c.Response().IsBodyStream() {
			respBytes = len(c.Response().Body())
		}

		attrs := []any{
			"request_id", shared.RequestID(c),
			"method", c.Method(),
			"path", c.Path(),
			"status", status,
			"duration_ms", duration.Milliseconds(),
			"duration", formatDuration(duration),
			"ip", c.IP(),
			"bytes", respBytes,
		}

		if rawQuery := string(c.Request().URI().QueryString()); rawQuery != "" {
			attrs = append(attrs, "query", redactQuery(rawQuery))
		}
		if ua := truncate(c.Get("User-Agent"), 96); ua != "" {
			attrs = append(attrs, "user_agent", ua)
		}
		if err != nil {
			attrs = append(attrs, "error", err.Error())
		}

		switch {
		case status >= http.StatusInternalServerError:
			log.Error("http request", attrs...)
		case status >= http.StatusBadRequest:
			log.Warn("http request", attrs...)
		default:
			log.Info("http request", attrs...)
		}

		return err
	}
}

func formatDuration(d time.Duration) string {
	switch {
	case d < time.Millisecond:
		return d.Round(time.Microsecond).String()
	case d < time.Second:
		return d.Round(100 * time.Microsecond).String()
	default:
		return d.Round(time.Millisecond).String()
	}
}

func redactQuery(raw string) string {
	values, err := url.ParseQuery(raw)
	if err != nil {
		return "[unparseable]"
	}
	for k := range values {
		lower := strings.ToLower(k)
		if _, sensitive := sensitiveQueryKeys[lower]; sensitive || strings.Contains(lower, "token") || strings.Contains(lower, "secret") {
			values.Set(k, "[REDACTED]")
		}
	}
	return values.Encode()
}

func truncate(s string, maxLen int) string {
	if len(s) <= maxLen {
		return s
	}
	return s[:maxLen] + "..."
}
