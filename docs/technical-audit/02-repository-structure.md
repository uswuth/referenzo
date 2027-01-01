# 02 — Repository Structure

## 1. Top-Level Layout

```
referenzo/
├── README.md                  # Stale architecture claims (SQLite/Goose/embedded backend) — intent evidence only
├── Taskfile.yml               # Task runner: install, dev, build, migrate, seed, test, lint
├── docs/                      # Pre-existing product/architecture/frontend docs — intent evidence
├── apps/
│   ├── frontend/              # React 19 + TypeScript 7 + Vite+ SPA (primary UI, also packaged by desktop)
│   ├── desktop/               # Wails v3 desktop shell + Go desktop auth service
│   └── web/                   # README only; no application code
├── shared/
│   └── api-contracts/         # Stale generic starter TS contract (unused by frontend)
└── backend/                   # Go Fiber v3 modular monolith, PostgreSQL schema, tests, OpenAPI
```

### Working-Tree State Observed

`git status --short` showed pre-existing, uncommitted modifications (not created or reverted by this audit):

- Modified under `apps/frontend/src/`: `App.tsx`, UI primitives (`components/ui/*`), `OverviewPanel.tsx`, assets/directives/observatory/profiles/proposals/verification/context-space/context-graph features, hooks, store, `main.tsx`, among others.
- Modified under `backend/internal/`: `contextspaces/mcptools/registrar_mcptools.go`, `contextspaces/module_contextspaces.go`, `contextspaces/router_contextspaces.go`, `platform/database/database.go`, `shared/beans.go`.
- Untracked: `apps/frontend/src/app/composition/DashboardShell.tsx`, `apps/frontend/src/pages/` (billing/usage/workspaces/directives pages).

Audit findings describe the working tree as observed on 2027-01-01.

## 2. Backend Layout (`backend/`)

```
backend/
├── cmd/
│   ├── server/                # HTTP server entrypoint
│   ├── migrate/               # Explicit migration runner (GORM AutoMigrate + DDL steps)
│   ├── seed/                  # Idempotent module seeders
│   ├── migrate-sessions/      # Session migration helper
│   └── geo-import/            # Geography reference data importer
├── docs/
│   └── openapi.json           # OpenAPI 3.1 document (88 paths; missing context-packs)
├── internal/
│   ├── app/
│   │   ├── container.go       # DI wiring, model registration, route mounting, MCP server setup, reaper
│   │   ├── openapi_contract_test.go
│   │   └── *_test.go          # App integration/hardening tests
│   ├── router/
│   │   └── router.go          # Base group `/api/v1`, `/openapi.json`, `/health`
│   ├── middleware/            # Auth, CSRF, security headers, CORS, request IDs, rate limits
│   ├── platform/
│   │   ├── config/            # Env parsing + production validation
│   │   ├── database/          # Postgres adapter, GORM open/migrate, P0/P7/observatory/context-packs DDL
│   │   ├── logger/            # slog setup + GORM logger adapter
│   │   └── testdb/            # Shared `referenzo_test` DB harness (non-hermetic)
│   ├── security/
│   │   ├── authorization/     # Capabilities, actor model, Authz service, MCP scope mapping
│   │   ├── identity/          # Actor identity types
│   │   └── password/          # Argon2id hashing / verification
│   ├── shared/                # Beans/DI registry, errors, DTO/helpers
│   └── modules/
│       ├── auth/              # Register/login/refresh/verify/reset/logout/change-email/deactivate/delete
│       ├── identity/          # Users, emails, credentials, auth events, repositories
│       ├── sessions/          # Session + refresh token lifecycle, device tracking
│       ├── desktopauth/       # OAuth PKCE transactions, approve/deny/exchange/refresh
│       ├── profiles/          # User profile + address
│       ├── geography/         # Countries/states/cities/postal codes/timezones
│       ├── workspaces/        # Workspaces, members, invitations
│       ├── health/            # Health endpoint
│       ├── mcp_agents/        # Agent registry, credentials, MCP protocol server, observatory, reaper
│       └── contextspaces/
│           ├── spaces/        # Context space CRUD, archive/restore, global context, actor middleware
│           ├── nodes/         # Node CRUD, lifecycle, tree, revisions, positions
│           ├── directives/    # Directive CRUD, archive/restore
│           ├── relationships/ # Relationship CRUD, cycle validation
│           ├── assets/        # Asset metadata CRUD/references
│           ├── provenance/    # Provenance records
│           ├── verification/  # Verification history/propose/decide/queue
│           ├── access/        # Context access grants
│           ├── proposals/     # Proposal creation/listing/approval/reject/cancel/apply
│           ├── retrieval/     # Authorization-first retrieval + audit decisions
│           ├── contextpacks/  # Packs, versions, snapshots, delivery, canonical digest
│           ├── mcptools/      # MCP tool/resource registration bound to services
│           ├── content/       # Content document helpers
│           └── router_contextspaces.go, module_contextspaces.go
├── go.mod / go.sum
└── .env (not printed; contains local DATABASE_URL/TEST_DATABASE_URL)
```

### Backend Layers

1. **Transport layer**: Fiber controllers/routers per module; `router_contextspaces.go` composes submodule routers under `/workspaces/:workspaceId/context-spaces` with actor middleware.
2. **Application/service layer**: authorization checks, invariants, transactional orchestration (notably proposals, retrieval snapshot, context pack snapshots).
3. **Repository layer**: GORM queries, locks (`FOR UPDATE`/advisory locks), transactions.
4. **Schema layer**: model structs + `database.Migrate` (GORM AutoMigrate then P0, observatory, P7, context-packs raw DDL).
5. **Security/platform**: config, logger, middleware, authorization policy, password hashing, test DB.

## 3. Frontend Layout (`apps/frontend/`)

```
apps/frontend/
├── package.json               # Scripts: dev/build/lint/arch:check/preview/storybook/build-storybook
├── scripts/
│   ├── check-architecture.mjs # Module boundary/cycle checker
│   └── storybook.mjs
├── src/
│   ├── main.tsx               # App entry
│   ├── App.tsx                # Hand-rolled routing, auth bootstrap, providers, desktop consent route
│   ├── app/
│   │   └── composition/       # Dashboard shell, ContextSpacesWorkspace, CanvasRoute
│   ├── components/ui/         # Radix/Tailwind M3-styled primitives
│   ├── features/
│   │   ├── assets/            # Assets pages/components/hooks
│   │   ├── auth/              # Auth pages/forms
│   │   ├── context-graph/     # React Flow canvas, node/relationship forms, toolbar
│   │   ├── context-spaces/    # Context space cards/detail/pages
│   │   ├── desktop-auth/      # Native bridge controller + status control
│   │   ├── directives/        # Directive card/detail/form/pages
│   │   ├── feature-control/   # Unused feature registry/useFeature/FeatureUnavailable
│   │   ├── mcp-agents/        # Agent management UI
│   │   ├── not-found/
│   │   ├── observatory/       # Activity/summary/SSE hooks/pages
│   │   ├── profiles/          # Profile/address UI
│   │   ├── proposals/         # Proposal pages/components
│   │   ├── sessions/          # Session management UI
│   │   ├── settings/          # Appearance/settings
│   │   └── verification/      # Verification queue/UI
│   ├── pages/
│   │   ├── billing/           # Static pricing page, disabled checkout (mock)
│   │   ├── directives/        # ContextDirectivesNavPage
│   │   ├── usage/             # Observatory-backed usage telemetry
│   │   └── workspaces/        # Workspaces page
│   ├── site/                  # Marketing site shell/pages (landing, pricing, docs, etc.)
│   ├── hooks/                 # Shared hooks (workspaces, context graph, debounce, etc.)
│   ├── services/              # http client (cookies+CSRF), API modules, observatory SSE
│   ├── lib/                   # api helpers, utils
│   ├── store/                 # Zustand stores (inspector logs, etc.)
│   ├── styles/                # Tailwind/M3 tokens/global CSS
│   ├── types/                 # Shared TS types
│   ├── data/                  # Static/site data
│   ├── assets/
│   └── test/                  # Vitest setup
├── stories / *.stories.tsx    # Storybook stories co-located in features/components
└── dist/                      # Build output consumed by Wails desktop (when built)
```

### Frontend Conventions

- React 19 function components with TypeScript strictness (`tsc -b` passes).
- TanStack Query for server state; Zustand for local UI stores; React Hook Form + Zod for forms.
- HTTP client (`src/services/http/client.ts`) uses cookies + CSRF, base path `/api/v1` (`VITE_API_BASE_URL` default), axios.
- Routing is manual in `App.tsx` via `history.pushState`, `popstate`, pathname checks; `@tanstack/react-router` is installed but unused.
- Design tokens use Material 3 Expressive CSS variables (`--md-sys-color-*`, etc.); appearance stored in `localStorage`.
- Architecture check: 247 modules, 699 imports, 0 unresolved, 0 cycles.

## 4. Desktop Layout (`apps/desktop/`)

```
apps/desktop/
├── main.go                    # Wails v3 app bootstrap, asset handler injecting /desktop-bridge.js
├── app_service.go             # GetAppInfo
├── auth_binding.go            # Wails-exposed DesktopAuthBinding RPC surface
├── internal/auth/             # Go auth service: PKCE, transaction polling/exchange,
│                              # session manager, Windows Credential Manager store, refresh serialization
├── e2e_auth_test.go           # Build-tagged `e2e_postgres`; Go binding vs backend, not WebView
├── README.md                  # Stale: claims embedded Go Fiber backend
├── go.mod / go.sum
└── build/ / frontend assets config (Wails v3)
```

### Desktop Runtime Facts

- Wails services registered: `main.AppService` and `main.DesktopAuthBinding`. There is no HTTP proxy service, no backend process, and no embedded Fiber router.
- `/desktop-bridge.js` exposes only `GetAppInfo` and auth calls: `GetStatus`, `RestoreSession`, `StartLogin`, `CancelLogin`, `RefreshSession`, `Logout`.
- `AuthStatus` does not include tokens; access token exists only in the Go runtime; refresh token is stored in OS credential manager.
- Default API base URL: `http://127.0.0.1:8080/api/v1`; default web base URL: `http://localhost:5173`.

## 5. Shared and Docs

| Path | Observation |
|---|---|
| `shared/api-contracts/api.ts` | Encodes generic starter entities (users/records/tasks/health), not Referenzo domain API; not imported by frontend (`FE-03`) |
| `apps/web/README.md` | Placeholder README only; no web app code |
| `docs/architecture/`, `docs/frontend/`, `docs/product/`, `docs/product-visualization/`, `docs/PROJECT_CONTEXT_SNAPSHOT.md` | Pre-existing intent/design documentation; not treated as implementation proof |
| `docs/technical-audit/` | Created by this audit (20 Markdown files including completion report) |

## 6. Configuration and Task Files

- `Taskfile.yml`: tasks `install`, `dev:backend`, `dev:backend:watch` (Air), `dev:frontend`, `dev:desktop` (Wails3), `dev:storybook`, `build:storybook`, `build:web` (`vp build`), `build:backend`, `build:desktop`, `migrate` (`go run ./cmd/migrate` described as "Sync PostgreSQL schemas from Go structs using GORM AutoMigrate" — accurate for base models but omits raw DDL steps), `seed`, `test` (`go test -p 1 -v ./...` + `vp test`), `lint` (`go vet ./...` + `vp lint`).
- Note: `apps/frontend/package.json` has no `test` script; Taskfile's `vp test` invokes Vite+ test runner directly. Direct invocation of Vitest (`pnpm exec vitest run`) works.
- Backend env config lives in `backend/internal/platform/config/config.go`; keys include `APP_ENV`, `DATABASE_URL`, `SERVER_PORT`, `CORS_ORIGINS`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `COOKIE_DOMAIN`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `SMTP_HOST/PORT/USERNAME/PASSWORD/FROM`, `MCP_STALE_THRESHOLD_MINUTES`, `MCP_REAPER_INTERVAL_SECONDS`, `MCP_REAPER_ENABLED`, `MCP_ACTIVITY_RETENTION_DAYS`.
- `backend/.env` is present locally (secrets not inspected/printed); `DATABASE_URL` and `TEST_DATABASE_URL` exist.
