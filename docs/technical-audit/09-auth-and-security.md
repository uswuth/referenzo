# 09 — Authentication, Authorization, and Security

## 1. Authentication Architecture

### 1.1 Human Authentication (Web/Cookie)

- **Registration:** `POST /api/v1/auth/register`; account requires email verification before login is allowed.
- **Password storage:** Argon2id hashing (`security/password`). Unknown-email login attempts use a dummy hash timing mitigation to reduce enumeration via timing.
- **Throttling:** in-memory unknown-email throttle plus per-user progressive backoff (`service_auth.go`); endpoint rate limiting middleware on auth routes.
- **Login preconditions:** verified primary email, active account status; suspended/deleted accounts rejected.
- **Tokens/cookies:**
  - Access JWT (15m dev default per project config) bound to a database `sessions` row; validated against live session on requests.
  - Refresh token (`rfz_refresh`) scoped to `/api/v1/auth`, rotated on refresh; reuse detection revokes the token family.
  - `rfz_session` httpOnly cookie; `rfz_csrf` non-httpOnly cookie paired with `X-CSRF-Token` header on state-changing cookie requests.
  - Absolute session TTL and credential-version invalidation.
  - Strict isolation between web and desktop refresh tokens.
- **Password reset:** 1h token; successful reset revokes all sessions.
- **Email change:** authenticated `/auth/change-email` flow present.
- **Deactivate/delete:** deactivate sets status `suspended`; delete sets status `deleted` and revokes sessions.

### 1.2 Desktop OAuth PKCE Flow

Backend (`modules/desktopauth`) and desktop Go client (`apps/desktop/internal/auth`) implement RFC 8252-style loopback OAuth:

- Strict client ID allowlist; desktop client ID `referenzo-desktop`.
- Callback restricted to canonical `http://127.0.0.1:<port>/oauth/callback`.
- PKCE S256 with 43-character challenge; state 32–256 printable chars; transaction ID UUIDv4.
- Backend transactions: authorize → approve/deny → exchange; exchange validates binding and PKCE, burns code on failed binding; desktop refresh rotation isolated from web.
- Desktop Go session manager: access token in memory, refresh token in Windows Credential Manager, serialized refresh with generation counter, best-effort remote logout.
- `AuthStatus` exposes no tokens; access token is Go-runtime only (`auth_binding.go`).

**Security-architecture gap (`DESKTOP-01`, High):** tokens never reach the WebView. The Wails bridge exposes only app/auth RPCs; frontend `httpClient` uses cookies+CSRF against `/api/v1`. Therefore the desktop UI cannot authenticate API requests via the native session.

### 1.3 API Bearer Authentication

- JWT bearer tokens accepted on API routes; validated against live DB session (revocation effective immediately).
- MCP uses separate opaque agent credentials (`rfz_mcp_*`) sent as Bearer or `X-MCP-Token`, hashed at rest, default 90-day TTL, rotate/revoke supported.

## 2. Desktop OAuth Security Controls

| Control | Status |
|---|---|
| Client ID allowlist | Implemented (`validation_desktopauth.go`) |
| Canonical loopback callback `http://127.0.0.1:<port>/oauth/callback` | Implemented backend + frontend mirror (`isValidLoopbackCallbackUrl` in `desktopAuthApi.ts`) |
| PKCE S256 43-char challenge | Implemented |
| State 32–256 printable chars | Implemented |
| UUIDv4 transaction ID | Implemented |
| Approve/deny/exchange binding checks | Implemented |
| Code burned on failed binding/PKCE | Implemented |
| Web/desktop refresh isolation | Implemented |
| Desktop session manager refresh serialization | Implemented (Go) |
| Token bridge to WebView | **Missing (`DESKTOP-01`)** |
| Login cancellation concurrency | Potentially blocking (`DESKTOP-02`, unverified runtime) |

## 3. Authorization Model

### 3.1 Actor Types

From `security/identity` and `security/authorization`:

- `ActorAdmin`: workspace owner/admin/admin-flag. In `Authz.Authorize`, workspace admins bypass all capability checks (`AUTHZ-02`, informational).
- `ActorCollaborator`: member/viewer with explicit capability map (`DefaultCollaboratorCapabilities` / `DefaultViewerCapabilities`).
- Agent actor: MCP principal with capabilities derived from scopes (`CapabilitiesFromMcpScopes`).

`ActorFromWorkspaceMembership` rules:

- `isOwner=true` → admin.
- Inactive non-owner membership → rejected.
- Role `owner`/`admin` → admin.
- Role `viewer` → read-only viewer capabilities.
- Other active roles → full collaborator capabilities.

### 3.2 Capability Model

- Global capability checks via `Authz.Authorize(actor, ResourceScope{WorkspaceID, SpaceID?}, Capability)`.
- Administrative capabilities denied to collaborators and never granted via MCP:
  `workspace.create`, `workspace.update`, `workspace.archive`, `permissions.manage`, `agents.manage`, `credentials.manage`, `canvas.node.hard_delete`, `context_space.archive`, `context_space.restore`, `directive.archive`, `directive.restore`.
- **`verification.decide` is NOT administrative**: collaborators receive it in `DefaultCollaboratorCapabilities`; this disproved the earlier RBAC-01 hypothesis. Agents never receive it through `CapabilitiesFromMcpScopes`; verification service rejects agent actors for decide.
- `agents.read` is in default capability sets (read-only agent visibility).
- Context pack writes require human actor and use `CapPackWrite` aliased to `canvas.node.update`.

### 3.3 Role/Service Authorization Matrix (Representative)

| Operation | Admin | Collaborator | Viewer | Agent | Scoped grants applied? |
|---|---|---|---|---|---|
| Read workspace/context spaces | Yes | Yes (read caps) | Yes (read caps) | Via `context:read`/`context.retrieve` scopes | Only in retrieval/packs/queue/observatory |
| Create/update nodes/directives/relationships/assets | Yes | Yes (write caps) | No | Via `nodes:write`/`context:write` → proposals only (no direct mutations) | **No** (`AUTHZ-01`) |
| Restore node | Yes | Yes (`canvas.node.restore` in caps; **bug checks update** `RBAC-02`) | No | No direct tool | No |
| Archive/restore directive | Yes (admin-only) | **No** (backend denies; UI exposes `RBAC-03`) | No | No | No |
| Archive/restore context space | Yes (admin-only) | No | No | No | No |
| Hard delete node | Yes (admin-only) | No | No | No | No |
| Propose verification | Yes | Yes | No | Via `verification.propose` when granted | No |
| Decide verification | Yes | Yes (`verification.decide`) | No | **No** (human-only) | No |
| Create/approve/reject proposals | Yes | Yes (create/approve/reject) | No | Create/cancel own only; cannot approve/reject | Approval re-check applies scoped grants |
| Manage grants | Yes (`permissions.manage`) | No | No | No | — |
| Manage agents/credentials | Yes | No (only `agents.read`) | No | No | — |
| Context packs write | Yes | Yes (human + `canvas.node.update`) | No | **No** (human-only) | Delivery/list filtered |
| Retrieval | Yes | Yes | Yes (`context.retrieve`) | Via `context.retrieve` | Yes (deny-wins) |
| Observatory/usage | Yes | Yes (read) | Yes (read) | No (REST requires human auth) | Space filter applies grants |

### 3.4 Scoped Access Grants and the Enforcement Gap (`AUTHZ-01`, High)

`context_access_grants` supports scoped allow/deny grants with deny-wins semantics. Verified consumers:

- `retrieval/service_retrieval.go`
- `contextpacks/service_contextpacks.go` and `delivery_contextpacks.go`
- `verification/repository_verification.go` (queue)
- observatory space filtering
- `proposals/repository_proposals.go` approval re-check

Not applied:

- Nodes CRUD (`service_nodes.go` uses only `Authz.Authorize` global capabilities)
- Relationships CRUD
- Directives CRUD
- Assets CRUD
- Spaces CRUD
- Provenance/verification record services (except queue/approval paths)

Consequence: a workspace member with normal capabilities can bypass a scoped deny grant by directly querying/mutating context content through REST endpoints, even though retrieval and pack delivery honor the deny. This breaks the intended "deny-wins access boundary" and makes behavior inconsistent. Requires a product decision: either enforce scoped grants uniformly in all content services (preferred if grants are a security boundary) or explicitly narrow the grant model to retrieval/delivery with documentation and UI warnings.

### 3.5 Other Authorization Findings

- **`RBAC-02` (Medium):** `nodes.Service.Restore` authorizes `CapCanvasNodeUpdate` instead of `CapCanvasNodeRestore` (`service_nodes.go:629-631`). Currently both are in collaborator defaults, so impact is semantic/defense-in-depth and matters if capabilities diverge, but it is a clear defect violating the capability model.
- **`RBAC-03` (Medium):** backend enforces admin-only directive archive/restore; frontend `DirectiveCard.tsx`, `DirectiveDetailPanel.tsx`, `DirectivesPage.tsx` show controls without capability gating. Collaborators/viewers will see controls that fail with 403; if UI hides/entitlement logic is expected, it's missing.
- **`AUTHZ-02` (Info):** workspace admins bypass all capability checks in `Authz.Authorize`; verify this matches intended product semantics (common for workspace owners, but makes capability revocation for admins impossible).
- **`MCP-01` (Low/Info):** scope allowlist/mapping/tool-check inconsistencies (see `08-mcp-reference.md`).
- **`DESKTOP-01` (High):** desktop auth disconnected from WebView API auth.

## 4. Web/API Security Controls

| Control | Evidence |
|---|---|
| Production config validation | `config.go`: JWT secret ≥32 non-placeholder, `COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS`, `DATABASE_URL`, `SMTP_HOST/FROM` required outside dev/test |
| Cookies | `rfz_session` httpOnly; `rfz_refresh` path-scoped; `rfz_csrf` readable by JS; `SameSite` default `Lax` |
| CSRF | Middleware requires CSRF for cookie-authenticated mutating requests; frontend sends `X-CSRF-Token` from `rfz_csrf` |
| CORS | Config-driven; dev defaults localhost:5173/127.0.0.1:5173; wildcard forbidden in production |
| Rate limiting | Auth route group, desktop auth, MCP auth failures |
| Password hashing | Argon2id with dummy-hash timing mitigation |
| Session revocation | DB-backed sessions, refresh reuse detection/family revocation, logout/logout-all, reset revokes all, delete revokes sessions |
| Secret handling | SMTP/JWT env config; MCP credentials hashed; HTTP logs redact sensitive payloads (`redaction.ts`); observability redacts secrets |
| Input validation | Zod on frontend, shared validation helpers/controllers on backend; Go validator in stack |
| SQL safety | GORM parameterization; raw DDL fixed schema; repository scoping by workspace/space IDs |

## 5. Threat Model Notes and Residual Risks

| Risk | Notes |
|---|---|
| Desktop token isolation | Native tokens in OS credential store are not reachable by WebView JS (good for XSS), but no secure authenticated request channel exists (`DESKTOP-01`). Implementing a renderer proxy must preserve CSRF/origin protections and avoid arbitrary URL proxying. |
| Scoped grant bypass | Direct content CRUD ignores context access grants (`AUTHZ-01`). |
| Stale capability check | Node restore uses update capability (`RBAC-02`). |
| UI capability gating | Directive archive/restore controls shown to unauthorized users (`RBAC-03`); frontend generally relies on server enforcement. |
| Test DB contamination | Shared `referenzo_test` schema drift blocks tests and may mask authorization regression detection (`TEST-01`). |
| OpenAPI drift | Missing context-packs paths (`OPENAPI-01`) may hide contract regressions. |
| Admin bypass | Workspace admins bypass capability checks (`AUTHZ-02`); acceptable if intentional, but should be documented/tested. |
| MCP scope ambiguity | `mcp:invoke` unmapped; allowlist vs mapping divergence (`MCP-01`). |
| Mojibake | Encoding corruption in strings indicates build/source encoding hygiene issue (`MOJIBAKE-01`); could affect user-facing security messages/errors. |
| SMTP/external callbacks | Not runtime-verified; email flows depend on SMTP config. |
| Rate limiting | In-memory unknown-email throttle is process-local; multi-instance deployment would need shared store (unverified deployment topology; note as open question). |

## 6. Security-Relevant Config and Runtime Observations

- Backend `.env` exists locally with DB URLs; secret values were not printed or audited.
- `backend/docs/openapi.json` is exposed only when `exposeDocs` (dev/test) is true in `router.BaseGroup`; production hides docs unless configured otherwise.
- Frontend stores no auth tokens in JS under cookie mode; refreshes use httpOnly refresh cookie via `/auth/refresh`.
- Desktop native flow uses loopback HTTP only in development (`REFERENZO_DEV_LOOPBACK_HTTP`); production defaults to requiring HTTPS web/API base URLs.
- Desktop e2e auth test is build-tagged `e2e_postgres` and covers Go binding against real backend, not WebView/API auth integration.
