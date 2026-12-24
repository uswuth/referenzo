# Context Spaces Module & Backend Architecture Standard

This module implements Referenzo's workspace-wide knowledge environment (`Workspace → Context Space → Context Graph → Context Node`) and defines the mandatory backend architecture for Phase 3C.3 and all future Go modules.

## Folder Structure

```text
backend/internal/modules/contextspaces/
├── module_contextspaces.go            # AllModels() + delegates RegisterBeans() to submodules
├── router_contextspaces.go            # Parent DI Router composing child submodule routers
├── router_contextspaces_test.go       # Route composition & duplicate-prefix test
├── README.md                          # Architecture & conventions guide
│
├── authorization/                     # Leaf capability-based authorization package
│   ├── capabilities_authorization.go
│   └── capabilities_authorization_test.go
│
├── spaces/                            # ContextSpace & 1:1 owned ContextGraph
│   ├── module_spaces.go               # Registers space repo, service, controller, router
│   ├── router_spaces.go               # Owns Context Space routes (DI-injected controller)
│   ├── model_spaces.go                # ContextSpace, ContextGraph, DTOs
│   ├── repository_spaces.go           # Transactional space+graph persistence & BumpGraphVersionTx
│   ├── service_spaces.go              # Business rules, slug handling, ResolveHumanActor
│   └── controller_spaces.go           # ActorMiddleware, ResolveActor, HTTP handlers
│
└── nodes/                             # Hierarchical ContextNode operations
    ├── module_nodes.go                # Registers node repo, service, controller, router
    ├── router_nodes.go                # Owns Context Node routes (DI-injected controller)
    ├── model_nodes.go                 # ContextNode, NodeType validation, DTOs
    ├── repository_nodes.go            # Materialized path queries, MoveSubtree, BulkUpdatePositions
    ├── service_nodes.go               # Depth limits, cycle guards, archive/delete/restore
    └── controller_nodes.go            # HTTP handlers for node routes
```

## DI-Based Router Composition

One Fiber app, one HTTP server, one GoIOC/DI container. Submodules contribute route registrations via injectable `Router` structs—never by creating their own Fiber app or manually constructing child routers inside a parent.

```text
Application Container (internal/app/container.go)
       │  resolves BeanContextSpacesRouter
       ▼
contextspaces.Router (parent)
       │  owns prefix: /api/v1/workspaces/:workspaceId/context-spaces
       │  owns shared middleware: ActorMiddleware(authMW)
       ├──► spaces.Router.RegisterRoutes(group)
       └──► nodes.Router.RegisterRoutes(group.Group("/:spaceId/graphs/:graphId/nodes"))
```

- **Parent owns:** shared route prefix, shared middleware, and child router composition.
- **Child owns:** its route definitions, controller mapping, static-before-param ordering (`/positions` before `/:nodeId`), and route-specific middleware.
- **Child never imports its parent.**

## Dependency Direction (Strictly Acyclic)

```text
internal/shared
      ↑
authorization
      ↑
   spaces        (depends on workspaces + mcp_agents for auth adaptation)
      ↑
    nodes        (depends on spaces for ContextGraph/Status/BumpGraphVersionTx/ResolveActor)
      ↑
contextspaces    (root facade: module_contextspaces.go + router_contextspaces.go)
      ↑
 internal/app
```

## File Naming Standard (Project-Wide)

Use lowercase snake_case:

```text
<responsibility>_<domain>[_<specific-purpose>].go
```

Examples:
- `module_nodes.go`, `router_nodes.go`, `controller_nodes.go`, `service_nodes.go`, `repository_nodes.go`, `model_nodes.go`
- `service_node_hierarchy.go`, `repository_node_moves.go`, `router_node_positions.go`
- `capabilities_authorization.go`, `capabilities_authorization_test.go`

Rules:
- Avoid vague filenames: `helpers.go`, `utils.go`, `common.go`, `misc.go`, `types.go`, `data.go`.
- Keep test files idiomatic Go (`*_test.go`) with domain/responsibility prefixes where helpful.
- **Gradual migration:** Existing modules outside `contextspaces/` are not renamed in bulk. Apply this standard to every new file and migrate older files when touching that module for real work.

## Shared Package Rules (`backend/internal/shared/`)

Before writing any helper, search `internal/shared/` first:
- `shared.Slugify(raw, fallback)` — normalized hyphen-delimited slugs.
- `shared.JSONMap` — portable JSON column (`JSONB` on PostgreSQL, `TEXT` JSON on SQLite).
- `shared.ParseUUIDParam(raw, name)` — UUID validation and error formatting.
- `shared.ParsePaginationParams(c, defaultLimit, maxLimit)` / `shared.NormalizePagination(...)` — bounded pagination.
- `shared.BindAndValidate[T](c, validator)` — JSON content-type check + decode + struct validation.
- `shared.IsUniqueViolation(err)` / `shared.MapRepoError(...)` — portable database error mapping.

Keep business logic in its owning module; never create a monolithic `common` or `utils` package.

## Testing Conventions

- **Unit & router composition tests** live beside their package (e.g., `authorization/capabilities_authorization_test.go`, `router_contextspaces_test.go`).
- **E2E integration tests** live in `backend/internal/app/*_test.go` and reuse `backend/internal/app/test_helpers_test.go`:
  - `newTestApp(t, "name.db")` — isolated `t.TempDir()` SQLite DB with `t.Cleanup` shutdown.
  - `doJSONRequest(t, app, method, path, body, headers, cookies)` — JSON encoding + `X-CSRF-Token` forwarding.
  - `loginTestUserCookies(t, app, email, password)` — returns authenticated session cookies.

## Concrete Example: Adding a New Submodule (`constraints/`)

1. Create `backend/internal/modules/contextspaces/constraints/` with:
   - `model_constraints.go`, `repository_constraints.go`, `service_constraints.go`, `controller_constraints.go`
   - `router_constraints.go`:
     ```go
     package constraints

     import "github.com/gofiber/fiber/v3"

     type Router struct {
         Controller *Controller `di.inject:"contextspaces.constraint_controller"`
     }

     func (r *Router) RegisterRoutes(group fiber.Router) {
         group.Post("/", r.Controller.Create)
         group.Get("/", r.Controller.List)
     }
     ```
   - `module_constraints.go`:
     ```go
     package constraints

     import (
         "reflect"
         "referenzo/backend/internal/shared"
     )

     func RegisterBeans() error {
         return shared.RegisterBeans(
             shared.BeanDef{ID: shared.BeanContextConstraintRepository, Type: reflect.TypeOf((*Repository)(nil))},
             shared.BeanDef{ID: shared.BeanContextConstraintService, Type: reflect.TypeOf((*Service)(nil))},
             shared.BeanDef{ID: shared.BeanContextConstraintController, Type: reflect.TypeOf((*Controller)(nil))},
             shared.BeanDef{ID: shared.BeanContextConstraintRouter, Type: reflect.TypeOf((*Router)(nil))},
         )
     }
     ```
2. Add the bean IDs to `internal/shared/beans.go`.
3. In `module_contextspaces.go`, append `&constraints.ContextConstraint{}` to `AllModels()` and `constraints.RegisterBeans` to `RegisterBeans()`.
4. In `router_contextspaces.go`, inject `ConstraintsRouter *constraints.Router` (`di.inject:"contextspaces.constraint_router"`) and mount it inside `RegisterRoutes`:
   ```go
   r.ConstraintsRouter.RegisterRoutes(group.Group("/:spaceId/graphs/:graphId/constraints"))
   ```
5. Add `&constraints.ContextConstraint{}` to `app.AllModels()` in `internal/app/container.go`. No other modules need modification.
