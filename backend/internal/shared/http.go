package shared

import (
	"strconv"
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

// ParsePaginationParams extracts limit and offset query parameters and clamps them.
func ParsePaginationParams(c fiber.Ctx, defaultLimit, maxLimit int) (limit, offset int) {
	limit, _ = strconv.Atoi(strings.TrimSpace(c.Query("limit")))
	offset, _ = strconv.Atoi(strings.TrimSpace(c.Query("offset")))
	return NormalizePagination(limit, offset, defaultLimit, maxLimit)
}

// NormalizePagination clamps pagination limit/offset into safe bounds.
func NormalizePagination(limit, offset, defaultLimit, maxLimit int) (int, int) {
	if limit <= 0 {
		limit = defaultLimit
	}
	if limit > maxLimit {
		limit = maxLimit
	}
	if offset < 0 {
		offset = 0
	}
	return limit, offset
}
