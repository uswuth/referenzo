package router

import (
	"github.com/gofiber/fiber/v3"

	"referenzo/backend/docs"
)

func BaseGroup(app *fiber.App, exposeDocs bool) fiber.Router {
	if exposeDocs {
		app.Get("/openapi.json", func(c fiber.Ctx) error {
			c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
			return c.Send(docs.OpenAPISpec)
		})
	}

	api := app.Group("/api/v1")
	if exposeDocs {
		api.Get("/openapi.json", func(c fiber.Ctx) error {
			c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
			return c.Send(docs.OpenAPISpec)
		})
	}
	return api
}
