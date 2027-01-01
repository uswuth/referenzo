# 16 — Developer Onboarding Guide

> This guide is derived from current source and observed tooling. Where documentation in the repo is stale, this guide follows the implementation.

## 1. Prerequisites

| Tool | Purpose / notes |
|---|---|
| Go (project docs reference Go 1.26; use toolchain version compatible with `backend/go.mod` and `apps/desktop/go.mod`) | Backend, desktop, migration/seed CLIs |
| PostgreSQL (local service 17 observed) | **Only supported database**; `DATABASE_URL` required |
| Node.js + pnpm 12 (`packageManager: pnpm@12.30.1` in `apps/frontend/package.json`) | Frontend install/dev/build/test |
| Wails v3 CLI (`wails3`) | Desktop dev/build (`apps/desktop`) |
| Task (optional) | `Taskfile.yml` shortcuts |
| Git | Working tree may contain uncommitted changes; do not discard user work |

Optional: Air for `task dev:backend:watch`; Storybook via pnpm script.

## 2. Environment Configuration

### Backend (`backend/.env` or process env)
Known variables from `backend/internal/platform/config/config.go`:

```dotenv
APP_ENV=development
DATABASE_URL=postgres://user:pass@localhost:5432/referenzo?sslmode=disable
SERVER_PORT=8080
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
JWT_SECRET=<32+ chars in non-dev; dev/test may generate ephemeral>
COOKIE_SECURE=false          # true required outside development/test
COOKIE_SAMESITE=Lax
SMTP_HOST=
SMTP_PORT=587
SMTP_USERNAME=
SMTP_PASSWORD=
SMTP_FROM=
# MCP tuning:
MCP_STALE_THRESHOLD_MINUTES=30
MCP_REAPER_INTERVAL_SECONDS=60
MCP_REAPER_ENABLED=true
MCP_ACTIVITY_RETENTION_DAYS=30
```

- `DATABASE_URL` is mandatory; `ResolveAdapter` rejects empty values with "PostgreSQL is the only supported database".
- Do not commit real secrets. A local `backend/.env` exists in the working environment; treat its values as secrets and do not print them.
- Tests use `TEST_DATABASE_URL` through the shared test harness; see gotchas below.

### Frontend (`apps/frontend/.env*` or shell)
- `VITE_API_BASE_URL`: root-relative path (default `/api/v1`) or http(s) URL. Must not be `//...`.
- HTTP timeout fixed at 15s in `app/config/env.ts`.
- For web dev, run frontend at `http://localhost:5173` (matches backend CORS default) and proxy/point API appropriately.

### Desktop (`apps/desktop`)
| Variable | Default | Notes |
|---|---|---|
| `APP_NAME` | `referenzo` | Window/app name |
| `APP_VERSION` | `0.1.0` | — |
| `APP_ENV` | `development` | Controls `REFERENZO_DEV_LOOPBACK_HTTP` default |
| `REFERENZO_API_BASE_URL` | `http://127.0.0.1:8080/api/v1` | External backend URL — desktop does **not** embed backend |
| `REFERENZO_WEB_BASE_URL` | `http://localhost:5173` | Used for desktop OAuth consent redirect/web base |
| `REFERENZO_DEV_LOOPBACK_HTTP` | `true` in development unless set `false` | Allows loopback HTTP OAuth in dev |

## 3. Install and Run

### Using Taskfile
```bash
task install           # pnpm install in frontend + go mod tidy in backend
task migrate           # go run ./cmd/migrate (PostgreSQL schema sync)
task seed              # go run ./cmd/seed (idempotent seeders; dev account etc.)
task dev:backend       # go run ./cmd/server (backend/)
task dev:frontend      # vp dev (apps/frontend)
task dev:desktop       # wails3 dev (apps/desktop)
```

### Manual equivalents
```bash
cd backend && go run ./cmd/migrate
cd backend && go run ./cmd/seed
cd backend && go run ./cmd/server

cd apps/frontend && pnpm install && pnpm run dev
cd apps/desktop && wails3 dev
```

**Important:** Backend server does not auto-migrate on startup; run `cmd/migrate` explicitly against your dev database. `cmd/seed` includes an idempotent development account seeder (`seed_auth.go`) and other module seeders; inspect seeder code/behavior before relying on seeded credentials.

### Builds
```bash
cd backend && go build -o bin/server.exe ./cmd/server
cd apps/frontend && pnpm run build      # tsc -b && vp build
cd apps/desktop && wails3 build
```

## 4. Repository Mental Model

```
Web SPA (React)  ── cookies+CSRF ──┐
Desktop WebView ── cookies+CSRF ──┼──> Go Fiber API /api/v1 ──> PostgreSQL
Desktop Go auth ── OAuth PKCE ────┘
External MCP client ── bearer rfz_mcp_* ──> /mcp Streamable HTTP ──> domain services ──> PostgreSQL
```

Key backend files to read first:
1. `backend/internal/app/container.go` — DI bean registration, model list, route wiring, MCP server mounting, reaper.
2. `backend/internal/router/router.go` — `/api/v1`, docs exposure.
3. `backend/internal/platform/database/database.go` + `p0_schema.go`/`p7_schema.go`/`observatory_schema.go`/`context_packs_schema.go` — PostgreSQL schema and DDL pipeline.
4. `backend/internal/security/authorization/model_capability.go` + `policy_authorization.go` + `service_authorization.go` — capabilities, default sets, MCP mapping, admin bypass.
5. `backend/internal/modules/contextspaces/router_contextspaces.go` — context-space route composition and actor middleware.
6. `backend/internal/modules/contextspaces/proposals/*` — transactional approval/apply pattern.
7. `backend/internal/modules/contextspaces/retrieval/*` and `contextpacks/*` — authorization-first retrieval, snapshots/delivery.
8. `backend/internal/modules/mcp_agents/server_mcp_agents.go` + `contextspaces/mcptools/*` — MCP protocol/tools/resources.
9. `backend/internal/modules/auth/service_auth.go`, `sessions/*`, `desktopauth/*` — auth lifecycle and desktop OAuth.

Frontend files to read first:
1. `apps/frontend/src/App.tsx` — routing, auth gate, providers, desktop consent route.
2. `apps/frontend/src/app/composition/DashboardShell.tsx` — dashboard composition/tabs.
3. `apps/frontend/src/services/http/client.ts` + `src/lib/api.ts` + `src/app/config/env.ts` — HTTP/auth/CSRF/refresh/error handling.
4. `apps/frontend/src/features/*` and `src/pages/*` — feature UI/hooks.
5. `apps/frontend/src/features/desktop-auth/*` + `src/lib/desktopAuthBridge.ts` — native desktop status bridge/consent.

Desktop files:
1. `apps/desktop/main.go` — Wails setup, asset handler, injected `/desktop-bridge.js`, window title (mojibake).
2. `apps/desktop/auth_binding.go` — Wails auth RPC surface.
3. `apps/desktop/internal/auth/*` — PKCE service, session manager, OS credential store.

## 5. Development Workflow Conventions

- **Do not assume SQLite/Goose**: backend is PostgreSQL-only. Use Postgres for dev/tests. Old docs/UI copy claiming otherwise is stale (`DOC-01`).
- **Schema changes:** update GORM models where applicable *and* corresponding raw DDL functions (`p0_schema.go`, `p7_schema.go`, `observatory_schema.go`, `context_packs_schema.go`) as needed; ensure idempotency and validation steps pass on both fresh and existing databases.
- **Authorization changes:** check both global capability (`Authz.Authorize`) and scoped grants behavior. Note current inconsistency `AUTHZ-01`; when adding endpoints, follow the pending unified facade work rather than copying global-only checks blindly.
- **Capabilities:** declare constants in `security/authorization/model_capability.go`; administrative capabilities go in `administrativeCapabilities` and must not be granted to collaborators/MCP scopes. Remember `verification.decide` is collaborator-capable by design, not admin-only.
- **MCP scopes:** `allowedMcpScopes` and `CapabilitiesFromMcpScopes` are currently duplicated (`MCP-01`); keep them consistent or centralize.
- **Frontend architecture:** feature-first directories under `src/features`, shared UI primitives, TanStack Query for server state, Zod schemas, React Hook Form. `pnpm run arch:check` enforces module graph (no cycles/unresolved).
- **Frontend routing:** currently hand-rolled in `App.tsx` (`pushState`/`popstate`); `@tanstack/react-router` is unused (`FE-01`). Follow existing pattern for new routes or participate in planned cleanup.
- **Styling:** Tailwind 4 utilities + M3 Expressive CSS tokens; use existing Radix-based primitives in `components/ui`.
- **HTTP client:** use `apiRequest`/`src/lib/api.ts`; cookie auth + CSRF header handled by interceptor; respect `AUTH_NO_REFRESH_PATHS`.
- **Encoding:** avoid introducing replacement characters; files are UTF-8. Existing mojibake (`MOJIBAKE-01`) should be fixed opportunistically.
- **Tests:** add/update tests for behavior changes. Frontend: `pnpm exec vitest run` (or `pnpm test` once script is added). Backend: `go test ./...`; be aware of current shared test DB blocker (`TEST-01`) — do not reset shared DB without permission.

## 6. Current Known Gotchas

1. **Backend test suites blocked locally:** `referenzo_test` has P0 validation inconsistency (`context_nodes=468` vs baseline revisions `447`). Do not delete/reset the shared DB casually. Fix test harness per roadmap `Phase 0`.
2. **Desktop UI login appears broken by design:** native OAuth works Go-side, but WebView uses cookie API auth (`DESKTOP-01`). Don't spend time debugging frontend login assuming desktop status should authenticate; it needs the integration fix.
3. **Docs/UI copy inaccuracies:** root README, desktop README, OverviewPanel, and old `docs/` describe features/architecture not present (`DOC-01`). Treat source as truth.
4. **No frontend `test` script:** use `pnpm exec vitest run` or Taskfile's `vp test` until script is added.
5. **Lint warnings:** `pnpm run lint` passes with warnings; don't treat warnings as new failures unless you introduced them.
6. **MCP tools rely on service authorization:** only `referenzo_whoami` directly checks a scope; be careful when adding tools to ensure service-level capability checks.
7. **Asset feature is metadata-only:** no binary upload route/service exists yet.
8. **Billing page is static placeholder:** no checkout/entitlement backend.
9. **Database must be PostgreSQL:** commands expecting SQLite will fail; `DATABASE_URL` is required.

## 7. Suggested First Tasks for New Contributors

1. Run `go vet ./...`, `go build ./cmd/server ./cmd/migrate ./cmd/seed` in `backend/`, and frontend typecheck/tests/arch check to confirm baseline.
2. Reproduce the test DB blocker in a safe local environment (or use an isolated test database) and implement hermetic test harness (`TEST-01`).
3. Fix `RBAC-02` (one-line constant + test) and `RBAC-03` (capability-aware directive controls).
4. Update `openapi.json` with context-pack routes and fix contract test (`OPENAPI-01`).
5. Add a capability/role selector and UI gating helper for admin-only actions.
6. Read `proposals` approval transaction and write tests covering version/expiry/archive/grant re-checks once DB isolation is working.

## 8. Where to Find Help in This Audit

- Architecture: `03-system-architecture.md`
- Backend module details: `05-backend-reference.md`
- Frontend structure: `06-frontend-reference.md`
- API list: `07-api-reference.md`
- MCP: `08-mcp-reference.md`
- Auth/security: `09-auth-and-security.md`
- Findings & evidence: `11-bugs-and-findings.md`
- Test/build status: `13-testing-and-build.md`
- Source traceability: `18-source-code-traceability.md`
