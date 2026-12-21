package shared

import (
	"net/http"

	"github.com/gofiber/fiber/v3"
)

const RequestIDLocalKey = "request_id"

type SuccessResponse[T any] struct {
	Success   bool   `json:"success"`
	Data      T      `json:"data"`
	RequestID string `json:"request_id"`
}

type ErrorPayload struct {
	Code      string `json:"code"`
	Message   string `json:"message"`
	Details   any    `json:"details"`
	Retryable bool   `json:"retryable"`
}

type ErrorResponse struct {
	Success   bool         `json:"success"`
	Error     ErrorPayload `json:"error"`
	RequestID string       `json:"request_id"`
}

func RequestID(c fiber.Ctx) string {
	if value, ok := c.Locals(RequestIDLocalKey).(string); ok && value != "" {
		return value
	}
	return ""
}

func OK[T any](c fiber.Ctx, data T) error {
	return c.Status(http.StatusOK).JSON(SuccessResponse[T]{
		Success:   true,
		Data:      data,
		RequestID: RequestID(c),
	})
}

func Created[T any](c fiber.Ctx, data T) error {
	return c.Status(http.StatusCreated).JSON(SuccessResponse[T]{
		Success:   true,
		Data:      data,
		RequestID: RequestID(c),
	})
}

func WriteError(c fiber.Ctx, appErr *AppError) error {
	status := appErr.HTTPStatus
	if status == 0 {
		status = http.StatusInternalServerError
	}

	return c.Status(status).JSON(ErrorResponse{
		Success: false,
		Error: ErrorPayload{
			Code:      appErr.Code,
			Message:   appErr.Message,
			Details:   appErr.Details,
			Retryable: appErr.Retryable,
		},
		RequestID: RequestID(c),
	})
}
