package middleware

import (
	"errors"
	"log/slog"
	"net/http"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/shared"
)

func ErrorHandler(log *slog.Logger) fiber.ErrorHandler {
	return func(c fiber.Ctx, err error) error {
		if appErr, ok := shared.AsAppError(err); ok {
			if appErr.HTTPStatus >= http.StatusInternalServerError {
				log.Error("internal application error",
					"request_id", shared.RequestID(c),
					"code", appErr.Code,
					"error", appErr.Err,
				)
			}
			return shared.WriteError(c, appErr)
		}

		var fiberErr *fiber.Error
		if errors.As(err, &fiberErr) {
			code := shared.CodeBadRequest
			message := fiberErr.Message
			retryable := false
			switch fiberErr.Code {
			case http.StatusNotFound:
				code = shared.CodeNotFound
				if message == "" {
					message = "Resource not found"
				}
			case http.StatusMethodNotAllowed:
				code = "METHOD_NOT_ALLOWED"
			case http.StatusRequestEntityTooLarge:
				code = "PAYLOAD_TOO_LARGE"
			case http.StatusInternalServerError:
				code = shared.CodeInternalError
				message = "An unexpected internal error occurred"
				retryable = true
			}
			return shared.WriteError(c, &shared.AppError{
				Code:       code,
				Message:    message,
				Retryable:  retryable,
				HTTPStatus: fiberErr.Code,
			})
		}

		log.Error("unhandled server error",
			"request_id", shared.RequestID(c),
			"error", err,
		)
		return shared.WriteError(c, shared.NewInternalError(err))
	}
}
