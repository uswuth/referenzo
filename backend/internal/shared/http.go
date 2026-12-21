package shared

import (
	"strings"

	"github.com/gofiber/fiber/v3"
)

func BindAndValidate[T any](c fiber.Ctx, validator *Validator) (T, error) {
	var req T
	ct := strings.ToLower(strings.TrimSpace(c.Get("Content-Type")))
	mediaType := ct
	if idx := strings.Index(mediaType, ";"); idx != -1 {
		mediaType = strings.TrimSpace(mediaType[:idx])
	}
	if mediaType != "application/json" && !strings.HasSuffix(mediaType, "+json") {
		return req, NewUnsupportedMediaTypeError("Content-Type must be application/json")
	}
	if err := c.Bind().JSON(&req); err != nil {
		return req, NewBadRequestError("Invalid JSON request body")
	}
	if err := validator.Struct(req); err != nil {
		return req, err
	}
	return req, nil
}
