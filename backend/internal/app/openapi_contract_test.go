package app

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/modules/contextspaces/proposals"
	"referenzo/backend/internal/modules/contextspaces/verification"
	mcpagents "referenzo/backend/internal/modules/mcp_agents"
)

var fiberParamRe = regexp.MustCompile(`:([A-Za-z0-9_]+)`)

func normalizeFiberPath(p string) string {
	p = strings.TrimPrefix(p, "/api/v1")
	if p == "" {
		p = "/"
	}
	if len(p) > 1 {
		p = strings.TrimRight(p, "/")
	}
	return fiberParamRe.ReplaceAllString(p, "{$1}")
}

func collectPublicRoutes() map[string]bool {
	// Derived strictly from routes mounted without authMiddleware in module routers:
	// - health/router_health.go: GET /health
	// - auth/router_auth.go: public POST routes (before authMiddleware)
	// - desktopauth/router_desktopauth.go: public POST routes (before authMiddleware)
	// - geography/router_geography.go: all GET routes (no authMiddleware)
	// - mcp_agents/router_mcp_agents.go: /agent-catalog GET routes (no authMiddleware)
	return map[string]bool{
		"GET /health":                            true,
		"GET /openapi.json":                      true,
		"POST /auth/register":                    true,
		"POST /auth/login":                       true,
		"POST /auth/refresh":                     true,
		"POST /auth/verify-email":                true,
		"POST /auth/resend-verification":         true,
		"POST /auth/forgot-password":             true,
		"POST /auth/reset-password":              true,
		"POST /auth/desktop/authorize":           true,
		"POST /auth/desktop/exchange":            true,
		"POST /auth/desktop/refresh":             true,
		"GET /geography/countries":               true,
		"GET /geography/countries/{iso2}":        true,
		"GET /geography/countries/{iso2}/states": true,
		"GET /geography/states/{stateId}/cities": true,
		"GET /geography/postal-codes":            true,
		"GET /geography/timezones":               true,
		"GET /agent-catalog":                     true,
		"GET /agent-catalog/{slug}/icon":         true,
	}
}

func TestOpenAPIRouteAndContractCoverage(t *testing.T) {
	application := newTestApp(t, "")

	specPath := filepath.Join("..", "..", "docs", "openapi.json")
	raw, err := os.ReadFile(specPath)
	if err != nil {
		t.Fatalf("read openapi.json: %v", err)
	}

	var spec map[string]any
	if err := json.Unmarshal(raw, &spec); err != nil {
		t.Fatalf("parse openapi.json: %v", err)
	}

	// 1 & 2: Route and HTTP method coverage (bidirectional).
	registered := make(map[string]bool)
	for _, r := range application.Fiber.GetRoutes(true) {
		if !strings.HasPrefix(r.Path, "/api/v1") {
			continue
		}
		if r.Method == fiber.MethodHead || r.Method == fiber.MethodOptions || r.Method == "USE" {
			continue
		}
		key := strings.ToUpper(r.Method) + " " + normalizeFiberPath(r.Path)
		registered[key] = true
	}

	pathsObj, ok := spec["paths"].(map[string]any)
	if !ok {
		t.Fatalf("openapi.json missing paths object")
	}

	documented := make(map[string]bool)
	publicRoutes := collectPublicRoutes()
	httpMethods := map[string]bool{"get": true, "post": true, "put": true, "patch": true, "delete": true}

	for pathKey, pv := range pathsObj {
		pm, ok := pv.(map[string]any)
		if !ok {
			continue
		}
		for method, mv := range pm {
			ml := strings.ToLower(method)
			if !httpMethods[ml] {
				continue
			}
			key := strings.ToUpper(ml) + " " + pathKey
			documented[key] = true

			// 3a: Security declarations on non-public operations.
			if !publicRoutes[key] {
				op, _ := mv.(map[string]any)
				secRaw, hasSec := op["security"]
				secList, _ := secRaw.([]any)
				if !hasSec || len(secList) == 0 {
					t.Errorf("protected route %s missing security declaration in openapi.json", key)
					continue
				}
				// Cookie-authenticated state-changing operations must require SessionCookie + CSRFHeader together.
				if ml != "get" {
					for _, item := range secList {
						req, ok := item.(map[string]any)
						if !ok {
							continue
						}
						_, hasCookie := req["SessionCookie"]
						_, hasCSRF := req["CSRFHeader"]
						if hasCookie && !hasCSRF {
							t.Errorf("state-changing route %s requires SessionCookie without CSRFHeader in same security object", key)
						}
					}
				}
			}
		}
	}

	var missingInSpec, extraInSpec []string
	for k := range registered {
		if !documented[k] {
			missingInSpec = append(missingInSpec, k)
		}
	}
	for k := range documented {
		if !registered[k] {
			extraInSpec = append(extraInSpec, k)
		}
	}
	sort.Strings(missingInSpec)
	sort.Strings(extraInSpec)
	if len(missingInSpec) > 0 {
		t.Errorf("routes registered in Fiber but missing from openapi.json (%d):\n  %s", len(missingInSpec), strings.Join(missingInSpec, "\n  "))
	}
	if len(extraInSpec) > 0 {
		t.Errorf("routes in openapi.json not registered in Fiber (%d):\n  %s", len(extraInSpec), strings.Join(extraInSpec, "\n  "))
	}

	// 3b: Verify all local JSON pointer $refs resolve.
	var walkRefs func(v any)
	walkRefs = func(v any) {
		switch x := v.(type) {
		case map[string]any:
			if refVal, ok := x["$ref"].(string); ok {
				if strings.HasPrefix(refVal, "#/") {
					parts := strings.Split(strings.TrimPrefix(refVal, "#/"), "/")
					var cur any = spec
					resolved := true
					for _, part := range parts {
						m, ok := cur.(map[string]any)
						if !ok {
							resolved = false
							break
						}
						next, exists := m[part]
						if !exists {
							resolved = false
							break
						}
						cur = next
					}
					if !resolved {
						t.Errorf("unresolved $ref: %s", refVal)
					}
				}
			}
			for _, child := range x {
				walkRefs(child)
			}
		case []any:
			for _, child := range x {
				walkRefs(child)
			}
		}
	}
	walkRefs(spec)

	// 4: Core DTO schema coverage against Go struct json tags.
	components, _ := spec["components"].(map[string]any)
	schemas, _ := components["schemas"].(map[string]any)
	dtoChecks := map[string]any{
		"ActivityEventDTO":      mcpagents.ActivityEventDTO{},
		"ObservatorySummaryDTO": mcpagents.ObservatorySummaryDTO{},
		"ProposalPageDTO":       proposals.PageDTO{},
		"VerificationDTO":       verification.DTO{},
		"QueueProvenanceDTO":    verification.QueueProvenanceDTO{},
		"QueueItemDTO":          verification.QueueItemDTO{},
		"QueuePageDTO":          verification.QueuePageDTO{},
	}
	for schemaName, sample := range dtoChecks {
		sch, ok := schemas[schemaName].(map[string]any)
		if !ok {
			t.Errorf("missing component schema %q", schemaName)
			continue
		}
		props, _ := sch["properties"].(map[string]any)
		rt := reflect.TypeOf(sample)
		for i := 0; i < rt.NumField(); i++ {
			f := rt.Field(i)
			tag := f.Tag.Get("json")
			if tag == "" || tag == "-" {
				continue
			}
			name := strings.Split(tag, ",")[0]
			if name == "" || name == "-" {
				continue
			}
			if _, exists := props[name]; !exists {
				t.Errorf("schema %q missing property %q (from Go field %s.%s)", schemaName, name, rt.Name(), f.Name)
			}
		}
	}
}
