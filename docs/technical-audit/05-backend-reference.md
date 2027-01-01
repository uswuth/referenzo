# 05 — Backend Reference

## 1. Bootstrap and Dependency Injection

### Entrypoint and App Wiring

- `backend/cmd/server/main.go` starts the Fiber v3 server.
- `backend/internal/app/container.go` is the composition root:
  - Registers GORM models (including `mcpagents.McpAgent`, `McpAgentCatalog`, `McpAgentProfile`, `McpCredential`, `McpPermission`, `McpConnectionEvent`, `McpAgentConnection`, `McpRequestEvent`).
  - Calls module bean registrations in order: `secauthz.RegisterBeans`, `health`, `identity`, `sessions`, `profiles`, `auth`, `desktopauth`, `geography`, `workspaces`, `mcpagents`, `contextspaces`.
  - Resolves MCP controller/service/server/repository/event publisher, constructs `StaleConnectionReaper` with config timers.
  - Mounts MCP transport **outside** `/api/v1`: `fiberApp.All("/mcp", mcpServer.FiberHandler())`.
  - Creates API group via `router.BaseGroup(fiberApp, cfgCopy.IsDevOrTest())` and registers routes:
    `health`, `auth`, `desktopauth`, `sessions`, `profiles`, `geography`, `workspaces`, `mcpagents`, `contextspaces` with `authMW` where required and auth rate limit for auth/desktop auth.
- `backend/internal/router/router.go` defines base group `/api/v1`, `/health`, and `/openapi.json` (docs exposed conditionally in dev/test).
- `backend/internal/shared/beans.go` implements a bean registry (`RegisterInstance`, `Resolve`, typed IDs).

### Configuration (`platform/config/config.go`)

Key env variables and defaults:

| Variable | Default / behavior |
|---|---|
| `APP_ENV` | `development`; `IsDevOrTest()` helper used for docs exposure and relaxed validation |
| `DATABASE_URL` | Required; passed to PostgreSQL adapter |
| `SERVER_PORT` | `8080` |
| `CORS_ORIGINS` | Dev default `http://localhost:5173,http://127.0.0.1:5173`; production requires explicit non-wildcard list |
| `JWT_SECRET` | Ephemeral in dev/test if unset; production requires ≥32 chars, non-placeholder |
| `JWT_ISSUER` / `JWT_AUDIENCE` | `referenzo` / `referenzo-api` |
| `COOKIE_DOMAIN` | empty |
| `COOKIE_SECURE` | `true` outside dev/test (enforced) |
| `COOKIE_SAMESITE` | `Lax` |
| `SMTP_HOST/PORT/USERNAME/PASSWORD/FROM` | Port 587; production requires `SMTP_HOST` and `SMTP_FROM` |
| `MCP_STALE_THRESHOLD_MINUTES` | 30 |
| `MCP_REAPER_INTERVAL_SECONDS` | 60 |
| `MCP_REAPER_ENABLED` | true |
| `MCP_ACTIVITY_RETENTION_DAYS` | 30 |

Production validation failures: JWT secret too short/placeholder, `COOKIE_SECURE=false`, missing/`*` CORS origins, missing `DATABASE_URL`, missing SMTP host/from.

### Middleware (`backend/internal/middleware`)

- Auth middleware validates JWT/cookie/bearer and confirms a live session record (DB session binding), attaches actor/claims.
- CSRF middleware requires CSRF token for cookie-authenticated state-changing requests (`rfz_csrf` non-httpOnly cookie paired with header).
- Security headers, CORS, request ID/correlation ID, rate limiters for auth/desktop auth/MCP auth failures.
- Cookies: `rfz_session` httpOnly, `rfz_refresh` path `/api/v1/auth`, `rfz_csrf` readable by JS.

### Database (`platform/database`)

- `database.New` resolves PostgreSQL adapter, opens GORM with statement prep and skip-default-transaction, configures pool, pings.
- `database.Migrate` runs GORM AutoMigrate then P0, observatory, P7, context-packs DDL functions.
- `platform/testdb` provides shared `referenzo_test` DB harness; non-hermetic issues documented in `TEST-01`.

## 2. Module Reference

### 2.1 Auth (`modules/auth`)

- **Controller routes** (`router_auth.go`, mounted `/api/v1/auth`):
  - Public (rate-limited): `POST /register`, `/login`, `/refresh`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`.
  - Authenticated: `POST /logout`, `/logout-all`, `/change-email`, `/deactivate`, `DELETE /account`.
- **Service behavior verified:**
  - Argon2id password hashing/verification with dummy-hash timing mitigation for unknown emails.
  - Unknown-email in-memory throttle + per-user progressive backoff.
  - Login requires verified active email; suspended/deleted users rejected.
  - Password reset token 1h expiry; successful reset revokes all sessions.
  - Refresh rotation detects reuse and revokes token family; strict isolation between web and desktop refresh tokens.
  - Session absolute TTL and credential-version invalidation.
  - Deactivate sets status `suspended`; delete sets status `deleted` and revokes sessions.
  - Change-email flow present (OpenAPI path `/auth/change-email`); controller/service exists.

### 2.2 Identity (`modules/identity`)

- Models/repositories for users, emails, credentials, authentication events; helpers for primary email verification and email status. Used by auth and workspace flows.

### 2.3 Sessions (`modules/sessions`)

- Session listing (`GET /sessions`), revoke one (`DELETE /sessions/{id}`), revoke all (`POST /sessions/revoke-all`).
- Refresh token lifecycle, device records, client context isolation (web/desktop), reuse detection.
- Integration tests blocked by shared test DB (`TEST-01`).

### 2.4 Desktop Auth (`modules/desktopauth`)

- **Routes** (`deauth` under `/api/v1/auth/desktop`): `POST /authorize`, `POST /exchange`, `POST /refresh`, `GET /transactions/{id}`, `POST /transactions/{id}/approve`, `POST /transactions/{id}/deny`.
- **Validation (`validation_desktopauth.go`):**
  - Strict client ID allowlist.
  - Canonical loopback callback only: `http://127.0.0.1:<port>/oauth/callback`.
  - PKCE S256, 43-char challenge.
  - State 32–256 printable characters.
  - Transaction ID UUIDv4.
- **Flow:** approve/deny/exchange; exchange verifies binding and PKCE; code consumed/burned on failed binding; desktop client refresh rotation.
- Integration tests blocked by shared test DB (`TEST-01`).

### 2.5 Profiles (`modules/profiles`)

- Routes: `GET/PUT /profiles/me`, `PUT /profiles/me/address`, `GET /profiles/{id}` (mount `/api/v1/profiles`).
- Real API used by frontend ProfilePage; address validation uses geography data.

### 2.6 Geography (`modules/geography`)

- Public reference endpoints: `/geography/countries`, `/countries/{iso2}`, `/countries/{iso2}/states`, `/states/{stateId}/cities`, `/postal-codes`, `/timezones`.
- Backed by seeded geography tables; data import command `cmd/geo-import`.

### 2.7 Health (`modules/health`)

- Health endpoint registered at base group (`/api/v1/health` per route group and/or `/health` per OpenAPI). Used for readiness checks.

### 2.8 Workspaces (`modules/workspaces`)

- Routes (`router_workspaces.go`):
  - `GET /workspaces/` — list workspaces for current user.
  - `POST /workspaces/` — create workspace (requires verified primary email).
  - `POST /workspaces/invitations/accept` — accept invitation (requires verified email matching invitation).
  - `GET /workspaces/:id` — get own workspace.
  - `GET /workspaces/:id/members` — list members.
  - `POST /workspaces/:id/invitations` — invite (requires `CapPermissionsManage`).
- `ActorFromWorkspaceMembership` maps owner flag/roles to canonical actors (`owner`/`admin` → admin; `viewer` → viewer capabilities; other active → collaborator capabilities; inactive non-owner rejected).
- Workspace admin bypasses capability checks in `Authz.Authorize` (`AUTHZ-02`).
- No update/archive workspace HTTP routes found despite capability constants.

### 2.9 Context Spaces Submodules (`modules/contextspaces`)

Parent router mounts `/workspaces/:workspaceId/context-spaces` with `SpaceController.ActorMiddleware(authMiddleware)` resolving the human actor from workspace membership.

#### Spaces
- Routes: list/create space, get/update/archive/restore space, get/update global context.
- Creation/update enforce access capabilities; archive/restore require administrative capabilities (`context_space.archive/restore`).
- `ActorMiddleware` rejects non-member actors and prepares actor context.

#### Nodes (`nodes/service_nodes.go`)
- Routes under `/graphs/:graphId/nodes`: CRUD, positions bulk update, restore, children/descendants/ancestors, move, revisions list/get by version, entry-point.
- Authorization helper `authorizeAndVerifyGraph` calls `s.Authz.Authorize(actor, ResourceScope{WorkspaceID, SpaceID}, capability)` at `service_nodes.go:43`.
- **Defect `RBAC-02`:** `Service.Restore` at `service_nodes.go:629-631` authorizes `CapCanvasNodeUpdate` instead of `CapCanvasNodeRestore`.
- CRUD only checks global capabilities, not scoped grants (`AUTHZ-01`).
- Invariants: master node lifecycle locks, archived parent/directive/space conflicts, revision tracking, position updates.

#### Directives (`directives/service_directives.go`)
- Routes under `/:spaceId/directives`: CRUD + archive/restore.
- Archive/Restore call `Authz.Authorize` with `CapDirectiveArchive` / `CapDirectiveRestore` (`service_directives.go:204-219`), both administrative capabilities → admins only. Collaborators/viewers cannot perform.
- **Defect `RBAC-03`:** frontend exposes Archive/Restore without capability gating.
- CRUD global-only authorization (`AUTHZ-01`).

#### Relationships (`relationships`)
- Routes under `/:spaceId/graphs/:graphId/relationships`: CRUD.
- Self-loop and cycle validation in service.
- Global `Authz` only (`AUTHZ-01`).

#### Assets (`assets`)
- Routes under `/:spaceId/assets`: CRUD + restore (and archive via update/status service).
- Metadata-only: `storage_key`, filename, MIME, size, SHA256; references table; hard delete blocked when referenced; archive/restore implemented.
- No binary upload/download/storage service found.
- Global `Authz` only (`AUTHZ-01`).

#### Provenance (`provenance`)
- Routes under nodes: `GET/POST /:nodeId/provenance`; list/record.
- Revision FK validation; global `Authz` only (`AUTHZ-01`).

#### Verification (`verification`)
- Routes: `GET /:nodeId/verification`, `POST /:nodeId/verification/propose`, `POST /:nodeId/verification/decide`, `GET /:spaceId/verification/queue`.
- History, propose, decide, queue implemented; decide is human-only and agents cannot decide; queue filtered by scoped access grants.
- `verification.decide` is **not** admin-only; collaborators have it by default (`DefaultCollaboratorCapabilities`). Agents cannot obtain it via `CapabilitiesFromMcpScopes`.

#### Access Grants (`access`)
- Routes under `/:spaceId/grants`: CRUD.
- Requires `permissions.manage` (administrative) to manage grants.
- Grant evaluation helpers (deny-wins) consumed by retrieval, context packs, verification queue, observatory filter, proposal approval re-check.

#### Proposals (`proposals`)
- Routes under `/:spaceId/proposals`: create/list/get/approve/reject/cancel.
- Idempotent create; agents can inspect/cancel own proposals and cannot approve/reject.
- Approve executes transactionally: graph lock, version/expiry/archive/scope rechecks, applies node create/update/move/archive, relationship create/delete, verification verify, revisions/provenance.
- Node mutation approval sets `needs_review`; verification decision separately marks verified.
- Integration tests blocked by shared test DB (`TEST-01`).

#### Retrieval (`retrieval`)
- Routes: `POST /:spaceId/retrieve`, `GET /:spaceId/retrievals`, `GET /:spaceId/retrievals/:retrievalId`.
- Authorization-first snapshot in read-only `RepeatableRead` transaction; audit decision/items written in short RW transaction; scoped grants deny-wins applied at item selection.

#### Context Packs (`contextpacks`)
- Routes mounted at `/:spaceId/context-packs` (`controller_contextpacks.go:16-24`):
  - `POST /preview`
  - `POST /`
  - `GET /`
  - `GET /:packId`
  - `PATCH /:packId`
  - `POST /:packId/snapshots`
  - `POST /:packId/archive`
  - `POST /:packId/restore`
- Write operations require human actor (`requireHuman`); `CapPackWrite` aliased to `canvas.node.update`.
- Snapshot creation: advisory lock + `RepeatableRead`, canonical digest, staleness computation.
- Delivery/list: authorization-filtered with deny-wins grants, cross-field redaction, filtered/empty suppression.
- **Defect `OPENAPI-01`:** none of these 8 paths exist in `backend/docs/openapi.json`.

### 2.10 MCP Agents (`modules/mcp_agents`)

- Routes:
  - Public catalog: `GET /agent-catalog/`, `GET /agent-catalog/:slug/icon`.
  - Workspace-scoped (`/workspaces/:workspaceId/agents`): register, list, rotate-credential, update permissions, revoke, connections, activity, activity event, summary.
  - Observatory (`/workspaces/:workspaceId/observatory`): `/activity`, `/summary`, `/events` (SSE).
- MCP protocol handler at `/mcp` (see `08-mcp-reference.md`).
- Agent credential TTL default 90 days; opaque `rfz_mcp_*` tokens, stored hashed; auth failures rate-limited.
- Observatory SSE supports `Last-Event-ID` replay and heartbeats; reaper marks stale connections and prunes old activity per config.
- `allowedMcpScopes` in `service_mcp_agents.go:72-93`: bundles (`context:read`, `context:write`, `nodes:inspect`, `nodes:write`, `assets:read`), limited fine-grained capabilities (`context_space.read`, `directive.read`, `context.retrieve`, `canvas.read`, `relationship.read`, `asset.read`, `provenance.read`, `verification.read`, `retrieval.explain.read`, `proposal.create`, `proposal.read`, `proposal.cancel`), and `mcp:invoke`.
- `CapabilitiesFromMcpScopes` (`policy_authorization.go:75-137`) maps bundles and fine-grained capabilities including write caps not accepted by `allowedMcpScopes` (e.g., `canvas.node.*`, `relationship.*`, `provenance.record`, `verification.propose`, `canvas.asset.*`, plus `mcp:invoke` unmapped). Tracked as `MCP-01`.

### 2.11 MCP Tools (`contextspaces/mcptools`)

- `registrar_mcptools.go` attaches tools/resources per isolated session.
- Tools (see `08-mcp-reference.md` for full list) call domain services with actor constructed from MCP scopes.
- Only `referenzo_whoami` (`server_mcp_agents.go:474-480`) directly checks `auth.hasScope("context:read")`; others rely on service `Authz`.

## 3. Shared Infrastructure

- `security/password`: Argon2id hashing/verification.
- `security/identity`: actor/principal types.
- `security/authorization`: capabilities, `Service.Authorize`, `CapabilitiesFromMcpScopes`, default capability sets.
- `middleware`: auth, CSRF, CORS, security headers, rate limit.
- `platform/logger`: slog + GORM adapter.
- `platform/testdb`: test database connection/migration (shared, mutable).

## 4. Backend Validation Status

| Check | Result |
|---|---|
| `go vet ./...` | Passed |
| `go build ./cmd/server ./cmd/migrate ./cmd/seed` | Passed |
| `go test ./...` | Partial: passing packages include `middleware`, `contextspaces`, `contextspaces/contextpacks`, `platform/config`, `platform/logger`, `platform/testdb`, `security/authorization`, `shared`; DB-backed packages blocked by P0 validation on dirty `referenzo_test` (`TEST-01`) |
| Runtime integration | Not executed; no server launched, no DB reset/migration/seed run |
