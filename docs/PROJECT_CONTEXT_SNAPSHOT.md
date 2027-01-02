# REFERENZO — PROJECT CONTEXT SNAPSHOT

*Generated: 2026-12-24 | Branch: `main` | Head: `415ebd6` (+ significant uncommitted work) | Repo: `c:\VScode\referenzo`*

### A. Executive Summary
- **Product:** **Referenzo** is a local-first context engineering & knowledge orchestration platform for AI engineers. It structures product knowledge into navigable graphs with inheritable `do`/`don't` constraints and `/override` rules, then delivers scoped, verified context to AI harnesses over **MCP**.
- **Current State:** Solid full-stack foundation complete. Auth/Sessions/Profiles/Geography/Workspaces, **Phase 3A** (authenticated Streamable HTTP MCP server), and **Phase 3B** (MCP Agent Observatory + SSE) are implemented and build/test verified (mostly uncommitted on `main`). **Phase 3C** (`Context Space → Graph → Node → Relationship`) is **PLANNED only** (backend-only plan drafted; no code yet).

### B. Technology Stack
- **Frontend (`apps/frontend/`):** React `19.3.1`, TypeScript `~7.0.2`, Vite+ (`vp`), pnpm `12.30.1`, Tailwind CSS `v4.3.5`, Material 3 Expressive (`--md-sys-*` tokens + native components, headless `radix-ui` `1.9.1`), `cmdk`, TanStack Query `v5.108.9`, Zustand `v5.1.0`, React Hook Form `v7.94.0`, Zod `v4.6.7`, Axios `1.22.0`, GSAP `3.15.1`, Lenis `1.3.32`, Lucide, Storybook `11.0.7`, Vitest `5.1.2` + Playwright.
- **Backend (`backend/`):** Go `1.26.4`, Fiber `v3.8.0`, GoIOC/DI (`github.com/goioc/di v1.7.1`), GORM `v1.31.2` (`AutoMigrate`), SQLite (`glebarez/sqlite` / `modernc.org/sqlite`) + PostgreSQL (`gorm.io/driver/postgres v1.6.3`), MCP Go SDK (`github.com/modelcontextprotocol/go-sdk v1.9.1`), JWT (`golang-jwt/jwt/v5`), `validator/v10`, `nyaruka/phonenumbers`, `charm.land/log/v2 v2.0.1` + `charm.land/lipgloss/v2 v2.0.5`.
- **Desktop (`apps/desktop/`):** Wails `v3.1.0` wrapping the shared React frontend and `referenzo/backend` (`replace => ../../backend`).
- **Tooling:** `go.work`, `Taskfile.yml`, `backend/cmd/{server,migrate,seed,geo-import}`. No root `.gitignore` yet (only `backend/.gitignore` & `apps/frontend/.gitignore`).

### C. Architecture
- **Backend Pattern:** Flat feature modules under `backend/internal/modules/<name>/` (`model_*`, `repository_*`, `service_*`, `controller_*`, `router_*`, `module_*`). Explicit DI via `shared/beans.go` + `internal/app/container.go`.
- **Modules (8):** `health`, `identity`, `sessions`, `auth`, `profiles`, `geography`, `workspaces`, `mcp_agents`.
- **MCP Transport:** Mounted separately at `/mcp` (`fiberApp.All("/mcp", mcpServer.FiberHandler())`), isolated from `/api/v1` REST routes. Uses `mcp.NewStreamableHTTPHandler` with isolated per-session `*mcp.Server`. Vite dev server proxies `/mcp`.
- **Observatory Delivery:** **Persist-first-then-publish** — `McpRequestEvent` rows are saved to DB before notifying `InMemoryEventBus` (`BeanMcpEventPublisher`), powering SSE `/observatory/events` with `Last-Event-ID` replay + `: heartbeat` (20s).
- **Frontend Pattern:** Feature modules under `apps/frontend/src/features/` (`auth`, `profiles`, `sessions`, `settings`, `style-guide`, `mcp-agents`, `observatory`), shared UI primitives in `src/components/ui/` & `src/components/mcp/`. Design tokens in `src/styles/tokens.css` (dark/light × Mira comfortable / Lyra compact).
- **API & Query Discipline (`.agents/rules/api-and-query-rules.md`):** Global `AbortController` cancellation (`cancelPrevious` vs `background: true`), global debounce (`lib/debounce.ts`, `hooks/useDebouncedValue.ts`), single-request view loads (lazy-loaded dropdowns), TanStack Query `staleTime` caching, **no `/api/v1/health` polling**.

### D. Product Model
- **Planned Hierarchy (Phase 3 — approved direction, NOT yet implemented):**
  `Workspace` (org/access boundary) → `Context Space` (independent knowledge domain, e.g., Engineering/Marketing/Finance — **not** a graph node) → `Graph` (1:1 owned representation + `graph_version` + viewport) → `Node` (materialized path, `requirement | documentation | design | rule | reference | feature`, `do`/`don't` constraints + `/override`) → `Relationship` (directed typed edge; intra-space first, `target_space_id` reserved for cross-space later).
- **3 Planned Canvas Perspectives:** Workspace View (all spaces + space-level links, never merged into one graph), Context Space View (single space graph), Node Focus View (target node + ancestors/descendants + edges + resolved constraints).
- **Identity Separation (Implemented):** `mcp_agents` (registered server identity) ≠ `mcp_agent_catalog` (39 curated harness definitions/logos) ≠ `mcp_agent_connections` (actual live sessions) ≠ client-declared `ClientName`/`ClientVersion` (untrusted display metadata).

### E. Feature Status
| Feature | Status | Verification Evidence |
| :--- | :--- | :--- |
| Auth, Identity & Sessions (JWT, refresh, lockout, email verify, deactivate) | **COMPLETE** | Code implemented; `admin@referenzo.dev` dev seed active; backend tests pass |
| Profiles + Cascading Geography (`Country → State → City`) | **COMPLETE** | Single-call `/profiles/me` (`country_name`), lazy `SearchableCombobox`; `postal_codes` table has `0` rows |
| Workspaces & RBAC (`owner`/`admin`/`member`/`viewer`, invitations) | **COMPLETE** | Backend module + `RequireRole` enforced across workspaces & Observatory |
| Design System (Tokens, Dark/Light, Mira/Lyra, Custom Scrollbar, Slider/Switch) | **COMPLETE** | Built & Storybook stories present (pre-existing lint issues in `switch.stories.tsx` & `vitest.config.ts`) |
| MCP Server Foundation (Phase 3A: `/mcp`, `rfz_mcp_*` auth, lifecycle, instrumentation) | **COMPLETE** | `mcp_server_test.go`, `referenzo_whoami` live-verified via OpenCode `v2.2.0`; temp read tools removed |
| MCP Agent Observatory (Phase 3B: REST, SSE replay, reaper, 3-view UI, generic config) | **COMPLETE** | `observatory_test.go` (E2E isolation/replay/reaper/persistence), frontend unit tests (`18/18` in prior run), `vp build` |
| Structured Logging (`charm.land/log/v2` + `lipgloss/v2` + GORM adapter) | **COMPLETE** | `logger_test.go`, `middleware/logger_test.go`, startup banner table |
| Global Debounce & Request Cancellation (`api.ts`, `debounce.ts`) | **COMPLETE** | `debounce.test.ts` (3), `apiCancel.test.ts` (2), `.agents/rules/api-and-query-rules.md` |
| **Phase 3C — Context Space / Graph / Node / Relationship** | **PLANNED** | Plan artifact exists (`phase3_context_spaces_plan.md`); **zero code written** |
| React Flow v12 Graph Canvas & MCP Context Tools | **PLANNED** | Deferred (backend-only focus first; MCP on hold) |
| Root `.gitignore` & CI Pipeline | **PARTIAL** | `backend/.gitignore` and `apps/frontend/.gitignore` exist; root `.gitignore` missing |

*Note: Verification results for builds/tests reflect the most recent session runs prior to this read-only snapshot; no tests were re-run while generating this file.*

### F. Development Progress
- **Last commit (`415ebd6`):** `feat: implement MCP agents module and frontend components`.
- **Major uncommitted work on `main` (33 modified, ~22 untracked):**
  - `backend/internal/modules/mcp_agents/`: Added `server_mcp_agents.go`, `events_mcp_agents.go`, `reaper_mcp_agents.go`, `observatory_{types,repository,service,controller}.go`.
  - `backend/internal/platform/logger/`: Replaced v1 logger with `charm.land/log/v2` + `lipgloss/v2` + `gorm_adapter.go`.
  - `backend/internal/modules/{geography,profiles}/`: Added `GET /geography/countries/:iso2`, `city_id` postal filter, `country_name` in `AddressDTO`.
  - `backend/internal/modules/auth/seed_auth.go` & `internal/app/seed.go`: Dev-only seeded user.
  - `apps/frontend/`: Added `features/observatory/`, `searchable-combobox.tsx`, `debounce.ts`, `useDebouncedValue.ts`, `api.ts` cancellation, `observatoryApi.ts`, Vite `/mcp` proxy, `.agents/rules/api-and-query-rules.md`.
- **Cleaned up:** Temporary MCP read tools (`temp_read_tools.go`) were deleted after live OpenCode verification; `mcpConfig.ts` restored placeholder `rfz_mcp_<YOUR_AGENT_CREDENTIAL>`.

### G. Database and API
- **Persistence:** GORM `AutoMigrate` across `AllModels()` (SQLite dev default at `backend/data/referenzo.db`, Postgres ready).
- **Key Entities:** `users`, `user_credentials`, `user_emails`, `sessions`, `refresh_tokens`, `user_profiles`, `user_addresses`, `countries`/`states`/`cities`/`postal_codes`/`timezones`, `workspaces`, `workspace_members`, `workspace_invitations`, `mcp_agents`, `mcp_agent_catalog`, `mcp_agent_profiles`, `mcp_credentials`, `mcp_permissions`, `mcp_connection_events` (audit), `mcp_agent_connections`, `mcp_request_events` (activity, composite indexes `idx_conn_ws_agent_time`, `idx_conn_active_stale`, `idx_req_ws_time`, `idx_req_ws_agent_time`).
- **API Prefixes (`/api/v1`):**
  - `/health`, `/auth/*` (register/login/refresh/verify/reset/logout/deactivate/delete), `/sessions/*`, `/profiles/me{,/address}`, `/geography/{countries,countries/:iso2/states,states/:stateId/cities,postal-codes,timezones}`
  - `/workspaces` (`GET`/`POST`, `/:id`, `/:id/members`, `/:id/invitations`, `/invitations/accept`)
  - `/agent-catalog` (`GET /`, `GET /:slug/icon`)
  - `/workspaces/:workspaceId/agents` (`GET`/`POST`, `/:agentId/{rotate-credential,permissions,revoke,connections,activity,activity/:eventId,summary}`)
  - `/workspaces/:workspaceId/observatory` (`GET /activity`, `GET /summary`, `GET /events` SSE)
  - Separate MCP endpoint: `ALL /mcp` (Streamable HTTP)
- **Active MCP Tools:** Only `referenzo_whoami` (requires `context:read` scope).

### H. Security and Permissions
- **REST Auth:** JWT access token (`15m`) + rotating refresh tokens + DB-backed sessions + rate limiting (`AUTH_RATE_LIMIT_PER_MIN`). Production config validation forbids weak `JWT_SECRET`, `COOKIE_SECURE=false`, wildcard CORS, and missing SMTP.
- **Workspace Isolation:** `workspaces.RequireRole` enforced on every workspace/agent/Observatory endpoint (including SSE subscription before streaming).
- **MCP Auth:** `Authorization: Bearer rfz_mcp_*` or `X-MCP-Token`; only hashed secrets stored (`SecretHash`); client-supplied metadata never trusted as auth; errors redact `rfz_mcp_*` patterns.
- **Secrets Warning (Confirmed):** Untracked `opencode.json` in repo root **contains an `rfz_mcp_*` token** (redacted here). Must be deleted/ignored and rotated if committed or shared.

### I. Known Issues and Technical Debt
- **Confirmed:**
  1. `opencode.json` at repo root holds an `rfz_mcp_*` credential and there is **no root `.gitignore`** (risk of accidental commit).
  2. **`README.md` drift:** Still says "no product features yet" and references **Goose v3 SQL migrations**, which are not in `backend/go.mod` (GORM `AutoMigrate` is used).
  3. **`.env.example` drift:** Missing `LOG_FORMAT`, `LOG_VERBOSE`, `LOG_NO_COLOR`, `MCP_STALE_THRESHOLD_MINUTES`, `MCP_REAPER_INTERVAL_SECONDS`, `MCP_REAPER_ENABLED`, `MCP_ACTIVITY_RETENTION_DAYS`.
  4. `postal_codes` table has `0` rows (city → ZIP/PIN auto-fill API wired but empty).
  5. Pre-existing frontend lint issues reported in `apps/frontend/vitest.config.ts` and `apps/frontend/src/components/ui/switch.stories.tsx`.
  6. Local dev DB contains test artifacts (`Local Test Agent`, 2 leftover `probe v0` sessions).
- **Potential Risks:**
  - `InMemoryEventBus` is single-instance only (needs Postgres `LISTEN/NOTIFY` or Redis if horizontally scaled).
  - Uncommitted diff on `main` is large (33 modified + 22 untracked files) — worth committing in logical slices before Phase 3C.

### J. Current Priorities (Dependency Order)
1. **Safety & Hygiene (Quick):** Remove/ignore root `opencode.json`, rotate the exposed dev credential, add root `.gitignore`, and commit the Phase 3A/3B changes.
2. **Approve Open Questions & Implement Phase 3C Backend (`contextspaces`):** Build `backend/internal/modules/contextspaces/` (`ContextSpace`, `ContextSpaceLink`, `ContextGraph`, `ContextNode` w/ materialized path, `NodeConstraint` w/ `/override` resolver, `ContextRelationship`), unit tests + E2E tests, wire in `container.go`. *(MCP stays on hold.)*
3. **Observatory UX Polish (Optional):** UI dialogs for Create Workspace & Register MCP Agent (one-time secret display).
4. **Future Phase 3D / 4:** React Flow v12 frontend (3 canvas views), then wire MCP context tools (`list_project_nodes`, `get_context`, `search_nodes`) onto `contextspaces.Service`.
5. **Cleanup:** Update `README.md` & `.env.example`, fix 2 lint issues, optionally import postal code data.

### K. Important File References
- Backend entry & DI: `backend/internal/app/container.go`, `backend/internal/app/app.go`, `backend/internal/shared/beans.go`, `backend/internal/platform/config/config.go`
- Logging: `backend/internal/platform/logger/logger.go`, `backend/internal/platform/logger/gorm_adapter.go`, `backend/internal/middleware/logger.go`
- Workspaces: `backend/internal/modules/workspaces/{model,service,repository,controller,router,module}_workspaces.go`
- MCP & Observatory: `backend/internal/modules/mcp_agents/{model,server,events,reaper,service,repository,controller,router}_mcp_agents.go`, `observatory_{types,repository,service,controller}.go`
- Backend Tests: `backend/internal/app/{app_test,seed_test,mcp_server_test,observatory_test}.go`
- Frontend core: `apps/frontend/src/App.tsx`, `apps/frontend/src/lib/{api,observatoryApi,debounce}.ts`, `apps/frontend/src/hooks/useDebouncedValue.ts`, `apps/frontend/src/styles/tokens.css`, `apps/frontend/vite.config.ts`
- Frontend Observatory: `apps/frontend/src/features/observatory/{ObservatoryPage,ObservatoryAgentsView,ObservatoryActivityView,ObservatoryAgentDetailsView,ObservatoryConnectionSection,useObservatoryStream,mcpConfig}.ts*`
- Repo rules: `.agents/rules/api-and-query-rules.md`
- Phase 3 Plan (artifact): `phase3_context_spaces_plan.md` (parent brain dir)

### L. Decisions and Constraints
- **MCP is on hold** until `contextspaces` backend is built.
- **Hierarchy naming is locked:** `Workspace → Context Space → Graph → Node → Relationship`. A Context Space is **not** a graph node; it owns a 1:1 `Graph`.
- **Single-database portability:** Every new schema must work cleanly on both SQLite and PostgreSQL (`uuid.UUID` as `type:text`).
- **Density & Token Rules:** Every UI component obeys Mira (Comfortable, rounded) vs Lyra (Compact, sharp `0px`) via `--rfz-*` tokens — never hardcoded hex/rgb.
- **Never** treat client-declared MCP metadata or copied config as verified identity/connection, never commit `rfz_mcp_*` secrets, never poll `/api/v1/health`, never expose `admin@referenzo.dev` outside `APP_ENV=development`.
- **Preserve** Vite's `/mcp` dev proxy in `apps/frontend/vite.config.ts`.

### M. Open Questions (Blocking Phase 3C Implementation)
1. **Per-space ACLs:** Add `visibility` (`workspace` default | `restricted`) + defer `context_space_members` enforcement now, or strictly workspace-inherited roles only?
2. **Parent node deletion:** Reject `DELETE .../nodes/:nodeId` with `409 Conflict` when children exist unless `?cascade=true`?
3. **Cross-space relationships:** Keep `target_space_id` in `context_relationships` schema now while rejecting `target_space_id != space_id` (`400 Bad Request`) in this phase?
