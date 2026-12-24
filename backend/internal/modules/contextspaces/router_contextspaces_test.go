package contextspaces

import (
	"testing"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/nodes"
	"referenzo/backend/internal/modules/contextspaces/spaces"
)

func TestRouterCompositionNoDuplicatePrefixes(t *testing.T) {
	app := fiber.New()
	api := app.Group("/api/v1")

	r := &Router{
		SpaceController: &spaces.Controller{},
		SpacesRouter:    &spaces.Router{Controller: &spaces.Controller{}},
		NodesRouter:     &nodes.Router{Controller: &nodes.Controller{}},
	}
	noopAuth := func(c fiber.Ctx) error { return c.Next() }
	r.RegisterRoutes(api, noopAuth)

	expected := map[string]bool{
		"POST /api/v1/workspaces/:workspaceId/context-spaces/":                                                  false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/":                                                   false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId":                                           false,
		"PATCH /api/v1/workspaces/:workspaceId/context-spaces/:spaceId":                                         false,
		"DELETE /api/v1/workspaces/:workspaceId/context-spaces/:spaceId":                                        false,
		"POST /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/":                   false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/":                    false,
		"PATCH /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/positions":         false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId":             false,
		"PATCH /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId":           false,
		"DELETE /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId":          false,
		"POST /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId/restore":    false,
		"POST /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId/children":   false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId/children":    false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId/descendants": false,
		"GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId/ancestors":   false,
		"POST /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes/:nodeId/move":       false,
	}

	seen := make(map[string]int)
	for _, route := range app.GetRoutes(true) {
		if route.Method == fiber.MethodHead {
			continue
		}
		key := route.Method + " " + route.Path
		seen[key]++
		if _, ok := expected[key]; ok {
			expected[key] = true
		}
	}

	for key, found := range expected {
		if !found {
			t.Errorf("missing expected route: %s", key)
		}
		if seen[key] > 1 {
			t.Errorf("duplicate route registration (%d times): %s", seen[key], key)
		}
	}
}
