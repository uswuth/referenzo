# 07 — API Reference

## 1. Conventions

- **Base prefix:** `/api/v1` (all REST routes except raw `/mcp` and dev/test `/openapi.json`).
- **Content type:** JSON.
- **Authentication modes:**
  - **Cookie session (web):** `rfz_session` httpOnly access cookie, `rfz_refresh` refresh cookie scoped to `/api/v1/auth`, `rfz_csrf` non-httpOnly CSRF cookie. Cookie-authenticated mutating methods (`POST/PUT/PATCH/DELETE`) require `X-CSRF-Token` header matching `rfz_csrf`.
  - **Bearer JWT:** `Authorization: Bearer <jwt>` supported; validated against live DB session.
  - **MCP bearer:** `rfz_mcp_*` token via `Authorization: Bearer` or `X-MCP-Token` on `/mcp`.
- **Public routes:** health, auth register/login/refresh/verify/reset endpoints, desktop OAuth authorize/exchange/refresh, geography, agent catalog, dev/test OpenAPI.
- **Protected routes:** everything else requires authentication; context-space routes additionally resolve human actor from workspace membership via `ActorMiddleware(authMiddleware)`.
- **Rate limiting:** auth endpoints, desktop auth authorize/exchange/refresh, and MCP auth failures.
- **Errors:** structured JSON error payload parsed by frontend `apiErrorResponseSchema`; statuses 400/401/403/404/409/422/429/500 mapped through shared error helpers.
- **OpenAPI document:** `backend/docs/openapi.json` (88 paths). **`OPENAPI-01`: all eight context-pack routes are missing from it.**

## 2. Endpoint Inventory (Implemented Routes)

### 2.1 Health and Docs

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/v1/health` | Public | Health check |
| GET | `/openapi.json`, `/api/v1/openapi.json` | Public when docs exposed (dev/test) | Serves embedded OpenAPI 3.1 doc |

### 2.2 Authentication (`/api/v1/auth`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | Public, rate-limited | Creates account; email verification required |
| POST | `/auth/login` | Public, rate-limited | Requires verified active email; sets session/refresh/CSRF cookies |
| POST | `/auth/refresh` | Public, rate-limited | Rotates refresh token; reuse detection revokes family; web/desktop isolated |
| POST | `/auth/verify-email` | Public, rate-limited | Verifies email token |
| POST | `/auth/resend-verification` | Public, rate-limited | Resend verification email (SMTP runtime unverified) |
| POST | `/auth/forgot-password` | Public, rate-limited | Starts password reset |
| POST | `/auth/reset-password` | Public, rate-limited | 1h token; revokes all sessions on success |
| POST | `/auth/logout` | Protected | Revokes current session |
| POST | `/auth/logout-all` | Protected | Revokes all sessions |
| POST | `/auth/change-email` | Protected | Email change flow |
| POST | `/auth/deactivate` | Protected | Sets account status `suspended` |
| DELETE | `/auth/account` | Protected | Sets status `deleted`, revokes sessions |

### 2.3 Desktop OAuth (`/api/v1/auth/desktop`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/desktop/authorize` | Public, rate-limited | Validates client ID allowlist, loopback callback, PKCE S256 challenge (43 chars), state (32–256 printable), creates UUIDv4 transaction |
| POST | `/auth/desktop/exchange` | Public, rate-limited | Binding + PKCE verify; burns code on failure; returns desktop tokens |
| POST | `/auth/desktop/refresh` | Public, rate-limited | Desktop refresh rotation |
| GET | `/auth/desktop/transactions/:id` | Protected | Transaction metadata for consent UI |
| POST | `/auth/desktop/transactions/:id/approve` | Protected | Approve and return callback redirect URL |
| POST | `/auth/desktop/transactions/:id/deny` | Protected | Deny transaction |

### 2.4 Sessions (`/api/v1/sessions`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/sessions/` | Protected | List active sessions/devices |
| DELETE | `/sessions/:id` | Protected | Revoke one session |
| POST | `/sessions/revoke-all` | Protected | Revoke all sessions |

### 2.5 Profiles and Geography

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/profiles/me` | Protected | Personal account/profile |
| PUT/PATCH | `/profiles/me` | Protected | Update profile |
| PUT/PATCH | `/profiles/me/address` | Protected | Update address (geography-linked) |
| GET | `/profiles/:id` | Protected | Public profile view |
| GET | `/geography/countries` | Public | Country list |
| GET | `/geography/countries/:iso2` | Public | Country detail |
| GET | `/geography/countries/:iso2/states` | Public | States |
| GET | `/geography/states/:stateId/cities` | Public | Cities |
| GET | `/geography/postal-codes` | Public | Postal code lookup |
| GET | `/geography/timezones` | Public | Timezones |

### 2.6 Workspaces (`/api/v1/workspaces`)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/workspaces/` | Protected | List current user's workspaces |
| POST | `/workspaces/` | Protected | Create; requires verified primary email |
| POST | `/workspaces/invitations/accept` | Protected | Accept invite; requires verified matching email |
| GET | `/workspaces/:id` | Protected | Get own workspace |
| GET | `/workspaces/:id/members` | Protected | List members |
| POST | `/workspaces/:id/invitations` | Protected | Invite; requires `permissions.manage` |

### 2.7 Context Spaces — Base (`/api/v1/workspaces/:workspaceId/context-spaces`)

Actor middleware resolves human actor from membership for all routes below.

| Method | Path | Notes |
|---|---|---|
| POST | `/` | Create context space |
| GET | `/` | List |
| GET | `/:spaceId` | Get |
| PATCH | `/:spaceId` | Update |
| DELETE | `/:spaceId` | Archive space (administrative capability) |
| POST | `/:spaceId/restore` | Restore space (administrative capability) |
| PUT | `/:spaceId/global-context` | Set global context |

### 2.8 Nodes, Provenance, Verification

Node base: `/api/v1/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes`

| Method | Path | Notes |
|---|---|---|
| POST | `/` | Create root node/master |
| GET | `/` | List nodes in graph |
| PATCH | `/positions` | Bulk update node positions |
| GET | `/:nodeId` | Get node |
| PATCH | `/:nodeId` | Update node |
| DELETE | `/:nodeId` | Archive or hard delete (hard delete admin-only) |
| POST | `/:nodeId/restore` | Restore node — **authorizes `canvas.node.update` instead of `canvas.node.restore` (`RBAC-02`)** |
| POST | `/:nodeId/children` | Create child node |
| GET | `/:nodeId/children` | List children |
| GET | `/:nodeId/descendants` | List descendants |
| GET | `/:nodeId/ancestors` | List ancestors |
| POST | `/:nodeId/move` | Move node |
| GET | `/:nodeId/revisions` | List revisions |
| GET | `/:nodeId/revisions/:version` | Get revision |
| PUT | `/:nodeId/entry-point` | Set entry point |
| GET | `/:nodeId/provenance` | List provenance |
| POST | `/:nodeId/provenance` | Record provenance (revision FK checked) |
| GET | `/:nodeId/verification` | Verification history |
| POST | `/:nodeId/verification/propose` | Propose verification |
| POST | `/:nodeId/verification/decide` | Decide verification (human-only; agents rejected) |

Verification queue: `GET /api/v1/workspaces/:workspaceId/context-spaces/:spaceId/verification/queue` (scoped-grant filtered).

### 2.9 Directives (`/:spaceId/directives`)

| Method | Path | Notes |
|---|---|---|
| POST | `/` | Create |
| GET | `/` | List |
| GET | `/:directiveId` | Get |
| PATCH | `/:directiveId` | Update |
| DELETE | `/:directiveId` | Archive — requires admin-only `directive.archive` |
| POST | `/:directiveId/restore` | Restore — requires admin-only `directive.restore` |

### 2.10 Relationships (`/:spaceId/graphs/:graphId/relationships`)

`POST /`, `GET /`, `GET /:relId`, `PATCH /:relId`, `DELETE /:relId`. Service validates self-loops/cycles. Global capability check only (`AUTHZ-01`).

### 2.11 Assets (`/:spaceId/assets`)

`POST /` (create metadata), `GET /` (list), `GET /:assetId`, `DELETE /:assetId` (archive or delete; hard delete blocked when referenced), `POST /:assetId/restore`. Metadata-only; no binary upload/download endpoint. Global capability check only (`AUTHZ-01`).

### 2.12 Access Grants (`/:spaceId/grants`)

`GET /` (list), `PUT /` (upsert), `DELETE /:grantId`. Managing grants requires `permissions.manage` (admin).

### 2.13 Proposals (`/:spaceId/proposals`)

| Method | Path | Notes |
|---|---|---|
| POST | `/` | Create proposal (idempotent); agents submit approval-gated mutations |
| GET | `/` | List proposals (agents see own) |
| GET | `/:proposalId` | Get proposal (agents own only) |
| POST | `/:proposalId/approve` | Human approval; transactional apply with locks/rechecks |
| POST | `/:proposalId/reject` | Human reject |
| POST | `/:proposalId/cancel` | Cancel; agents may cancel own |

### 2.14 Retrieval (`/:spaceId`)

| Method | Path | Notes |
|---|---|---|
| POST | `/:spaceId/retrieve` | Authorization-first read-only `RepeatableRead` retrieval; writes audit decision |
| GET | `/:spaceId/retrievals` | List retrieval decisions |
| GET | `/:spaceId/retrievals/:retrievalId` | Get retrieval decision |

### 2.15 Context Packs (`/:spaceId/context-packs`) — Missing from OpenAPI

| Method | Path | Notes |
|---|---|---|
| POST | `/preview` | Preview pack content |
| POST | `/` | Create pack (human-only write) |
| GET | `/` | List packs (authorization-filtered, deny-wins) |
| GET | `/:packId` | Get pack |
| PATCH | `/:packId` | Update config (human-only write) |
| POST | `/:packId/snapshots` | Create immutable snapshot (advisory lock, RepeatableRead, canonical digest, staleness) |
| POST | `/:packId/archive` | Archive pack (human-only) |
| POST | `/:packId/restore` | Restore pack (human-only) |

`CapPackWrite` is aliased to `canvas.node.update`.

### 2.16 MCP Agent Management and Observatory

Public catalog:

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/agent-catalog/` | List agent catalog |
| GET | `/api/v1/agent-catalog/:slug/icon` | Catalog icon |

Workspace agents (`/api/v1/workspaces/:workspaceId/agents`, protected):

| Method | Path | Notes |
|---|---|---|
| GET | `/` | List agents |
| POST | `/` | Register agent; issues `rfz_mcp_*` credential (default 90d TTL) |
| POST | `/:agentId/rotate-credential` | Rotate credential |
| PUT | `/:agentId/permissions` | Update permission scopes (validated against `allowedMcpScopes`) |
| POST | `/:agentId/revoke` | Revoke agent |
| GET | `/:agentId/connections` | List connections |
| GET | `/:agentId/activity` | List activity |
| GET | `/:agentId/activity/:eventId` | Activity detail |
| GET | `/:agentId/summary` | Agent summary |

Observatory (`/api/v1/workspaces/:workspaceId/observatory`, protected):

| Method | Path | Notes |
|---|---|---|
| GET | `/activity` | Workspace activity |
| GET | `/summary` | Workspace observatory summary |
| GET | `/events` | SSE stream with `Last-Event-ID` replay + heartbeats |

### 2.17 MCP Transport

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST/GET/DELETE | `/mcp` | MCP bearer / `X-MCP-Token` | Streamable HTTP MCP; per-session isolated server; outside `/api/v1` (see `08-mcp-reference.md`) |

## 3. Contract and Documentation Gaps

| Gap | Evidence | Impact |
|---|---|---|
| Context-pack routes absent from OpenAPI | `backend/docs/openapi.json` has 0 matches for `context-packs`; `controller_contextpacks.go:16-24` registers 8 routes | Clients/codegen/contract tests out of sync (`OPENAPI-01`) |
| OpenAPI paths count 88; handlers include context packs | Path enumeration | Contract completeness risk |
| `shared/api-contracts/api.ts` stale | Generic users/records/tasks/health contract; frontend uses `src/lib/api.ts` + Zod schemas | Contract confusion (`FE-03`) |
| MCP scope contract drift | `allowedMcpScopes` vs `CapabilitiesFromMcpScopes` vs per-tool checks | Over/under-privilege ambiguity (`MCP-01`) |
| Auth/profile split | Personal account UI uses `/profiles/me`; OpenAPI lists `/auth/account` while registered auth router has `DELETE /auth/account` | Minor doc/route inconsistency; verify GET account expectation |

## 4. API Behavior Notes and Invariants

- **Authorization mismatch (`AUTHZ-01`):** Context CRUD endpoints only enforce workspace capabilities; scoped `context_access_grants` deny-wins are not applied there. Retrieval, context packs, verification queue, observatory, and proposal approval re-checks apply scoped grants.
- **Verification decision:** `verification.decide` is available to collaborators (not admin-only); agents cannot decide because `CapabilitiesFromMcpScopes` never grants `verification.decide` and verification service rejects agent decision.
- **Proposal approval:** transactional with graph lock; rechecks base version/expiry/archive/scope; applies node/relationship/verification mutations; writes revisions/provenance. Node changes become `needs_review`, not verified.
- **Assets:** no binary content endpoint; hard delete blocked when referenced; archive/restore only.
- **Context packs writes:** `requireHuman`; agents may only read/list via MCP/service delivery according to grants.
- **Rate limiting:** auth and desktop auth endpoints carry explicit rate limit middleware; MCP auth failures are rate-limited.
- **CSRF:** required for cookie-authenticated mutating requests; bearer-authenticated requests do not depend on cookies.
