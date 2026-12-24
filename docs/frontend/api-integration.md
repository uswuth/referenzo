# API Integration Plan

**Status:** Phase 0 plan — revised after review; awaiting Phase 1 approval. No API or frontend code changed.
**Contract sources of truth:** `backend/internal/router/router.go`, module routers/controllers, Go DTOs, and integration tests. `GET /openapi.json` is development/test-only and currently stale for geography paths; it is not used to generate frontend code.
**Related:** [`phase-0-audit.md`](./phase-0-audit.md) §5 · [`authentication.md`](./authentication.md) · [`state-management.md`](./state-management.md)

## 1. Transport contract

- **Runtime base URL (centralized):** `src/app/config/env.ts` (calling preserved `src/lib/platform.ts`) resolves the API base; no feature/store reads `import.meta.env` or hardcodes origins. Phase 1 targets hosted web with same-origin `/api` reverse proxy; `VITE_API_BASE_URL` defaults to `/api/v1` and dev uses the Vite `/api` → `127.0.0.1:8080` proxy. Desktop/Wails base-URL and cookie behavior is a follow-up verification gate, not a Phase 1 assumption (see [`authentication.md`](./authentication.md) §8).
- The Fiber backend mounts 65 REST routes under `/api/v1` plus the Streamable HTTP MCP transport at `/mcp`.
- Successful REST response envelope (HTTP 200, or 201 for creates):

```json
{ "success": true, "data": {}, "request_id": "..." }
```

- Error envelope:

```json
{
  "success": false,
  "error": { "code": "STRING_CODE", "message": "...", "details": null, "retryable": false },
  "request_id": "..."
}
```

- All domain mutations accept/return JSON. There is no file-upload endpoint. `GET /agent-catalog/:slug/icon` is the documented exception: it returns raw `image/svg+xml` bytes with caching and `nosniff`, not a JSON envelope. Use it as an image URL or via a raw response helper; do not parse it as an envelope.
- Entity IDs in routes are UUIDs. Frontend path segments are validated/encoded (`encodeURIComponent` for path values, `URLSearchParams` for query strings).
- Cookies: `withCredentials: true`. No auth token is stored in JS/localStorage.

## 2. Target HTTP and service layer

```text
components/hooks (TanStack Query; AbortSignal owned by Query)
  → features/*/query hooks (userId-scoped keys)
    → services/api/<domain>.ts          typed endpoint functions + Zod response schemas
      → services/http/client.ts         Axios instance, CSRF, envelope parsing, errors
        ├─ cancellation.ts              non-Query/explicit-supersession in-flight helpers only
        ├─ refresh.ts                   single-flight refresh + retry-once; no app-state imports
        ├─ redaction.ts                 redactSensitivePayload
        └─ dev logger adapter           dev-only, redacted metadata; no-op in production
             ▲
             │ injected callbacks (onDefinitiveAuthFailure / onIdentityMismatch)
app/auth/session-coordinator.ts         owns Query cancel/clear, UI resets, SSE close, navigation
```

- Dependency direction: `services/http` and `services/api` never import `app/`, `stores/`, `features/`, router, QueryClient, or SSE hooks. The app composition root wires the HTTP client's injected auth callbacks to `app/auth/session-coordinator.ts`.
- `services/http/refresh.ts` reports typed outcomes. Only refresh HTTP 401 (or retry-after-successful-refresh 401) invokes the definitive auth-failure callback. Malformed 2xx refresh is `CONTRACT_ERROR`; network/5xx/429 is a retryable error. Neither clears the session, cache, or redirects.

### 2.1 Preserve from `src/lib/api.ts`

The existing implementation is the starting point, not a rewrite from zero:

- `apiRequest<T>(method, path, schema, data?, options?)` success-envelope validation and typed return.
- `ApiClientError` fields: `message`, `code`, `status`, `requestId`, `details`, `retryable`.
- `apiErrorResponseSchema` and `createSuccessSchema` Zod helpers.
- `RequestOptions` semantics: `signal`, `cancelPrevious`, `cancelKey`, `background`, plus auth metadata (`authProbe?: boolean` for guard-originated session probes; not sent on the wire).
- Cancellation behavior for **non-Query** callers: per-key in-flight controllers; GETs cancel previous by default; explicit `background` requests are never auto-aborted; `cancelPendingRequests(keyPrefix?)`; `isCancelledError()`; cancellation is never shown as a user error or logged as network failure.
- CSRF header injection: read `rfz_csrf` cookie and set `X-CSRF-Token` on state-changing requests.
- `redactSensitivePayload` key-based redaction for token/secret/password/authorization/cookie/session/credential/jwt/api-key-like keys.
- Request logging duration/status/request ID only through a decoupled logger adapter; no import of the old inspector store.

### 2.2 Required changes

1. **Split modules:** `http/client.ts`, `http/cancellation.ts`, `http/redaction.ts`, `http/refresh.ts`, `http/errors.ts`. Keep compatibility exports from `src/lib/api.ts` only while Phase 1 call sites migrate; remove after migration.
2. **Config:** inject base URL from `app/config/env.ts` (central runtime config), `withCredentials: true`, JSON headers, bounded timeout (keep 15s unless evidence says otherwise). Preserve `platform.ts` semantics behind the config; hosted web is the Phase 1 target.
3. **CSRF:** attach `X-CSRF-Token` whenever a readable `rfz_csrf` exists on `POST/PUT/PATCH/DELETE`. The public `POST /auth/refresh` performs no CSRF-dependent action and explicitly bypasses the refresh-on-401 interceptor and CSRF header. If a cross-origin deployment makes `rfz_csrf` unreadable, surface a configuration error rather than silently omitting required CSRF.
4. **Refresh-on-401 with injected boundary:** integrate `refresh.ts` around request execution. Only non-auth endpoints retried once after a successful single-flight refresh. When refresh returns HTTP 401, or the one retry still returns 401, notify injected `onDefinitiveAuthFailure({reason, requestPath, isSessionProbe})`; the app coordinator owns all cleanup/navigation. If refresh returns a valid 2xx with a malformed payload, return `CONTRACT_ERROR` (no auth-failure callback). If refresh is blocked by network/5xx/429/timeout, return the retryable error (no auth-failure callback). Never call cache/store reset from this module. Full state machine: [`authentication.md`](./authentication.md) §4.
5. **Cancellation ownership (single system):**
   - **TanStack Query owns query lifecycle/cancellation.** Every `queryFn` receives Query's `signal` and passes it to the service function → Axios `signal`. Do not also set `cancelKey`/`cancelPrevious` on Query-owned calls.
   - **Existing cancellation utility** remains for non-Query imperative requests and explicitly superseded operations (manual typeahead, dev tools, one-off event handlers) and for aborting non-Query non-background calls at session reset. It is not layered on top of Query AbortSignals.
   - **Navigation cancels obsolete work, not every request:** do not call blanket `cancelPendingRequests()` or `queryClient.cancelQueries()` on ordinary route transitions. Supersede/cancel only requests for data that the new route made obsolete (e.g., previous workspace/space detail), using Query cancellation keys or the non-Query helper as appropriate. Valid completed cache entries remain available when revisiting a route. Requests continue during navigation only when they are not tied to obsolete route data or are explicitly marked `background: true` with no UI/cache side effects outside their declared purpose.
   - `background` requests are explicit; cancellations are not surfaced as user errors.
6. **Logging decoupling:** `apiRequest` logs through a small logger interface; product code does not import a nav store or dev log store. In production, request logging is off/no-op. In dev diagnostics, it records redacted metadata only. Agent create/rotate responses contain a one-time `secret`: mark those calls `sensitiveResponse`/`logResponse: false` so the raw success payload (including the secret) is never sent to any log sink; do not rely on key redaction alone.
7. **No hidden retry loops:** HTTP layer does not auto-retry mutations or 4xx responses. Query-level retry is explicit (see §5). 429/503 `retryable` is surfaced to the query policy/UI, never hammered in a loop.
8. **Typed errors:** malformed success envelope → `CONTRACT_ERROR`; missing response envelope/network failure → `NETWORK_ERROR` status 0; preserved cancellation → `CANCELLED`; exhausted auth retry → typed unauthorized error returned to the caller while injected callback notifies the coordinator. Expose `formatApiError` only as a fallback; product UI uses friendly error mapping with request ID in a details/disclosure affordance, not raw JSON.
9. **Raw endpoints:** a separate `requestRaw` path for non-JSON endpoints such as catalog SVG; no envelope schema. For inline SVG sanitization, reuse the reviewed `mcpIdentity` safety helpers; otherwise render via `<img>` URL.
10. **Deployment reality:** do not bake cross-origin/desktop assumptions into the client. Hosted web same-origin is the Phase 1 default; if the topology changes, update central config and reopen the cookie/CSRF/CORS checklist before accepting the phase.

## 3. Domain service modules and endpoint coverage

The full 65-route coverage matrix is in [`phase-0-audit.md`](./phase-0-audit.md) §5. Wrapper status below describes the current frontend versus the target service module.

| Service file | Target functions / endpoints | Current gap to close | Phase |
| --- | --- | --- | --- |
| `services/api/health.ts` | `getHealth` `GET /health` | Keep the existing 5-field `healthSchema` (`status`, `app_name`, `version`, `database`, `timestamp`), which already matches `backend/internal/modules/health/model_health.go`; do **not** copy stale `shared/api-contracts/api.ts`. Dev-only usage; no polling | 1 / dev |
| `services/api/auth.ts` | `register`, `login`, `refresh`, `logout`, `logoutAll`, `verifyEmail`, `resendVerification`, `forgotPassword`, `resetPassword`, `changeEmail`, `deactivate`, `deleteAccount` | Missing `refresh`, `resetPassword`, `changeEmail`, `deleteAccount` wrappers; logout-all/deactivate wrappers exist but no UI; clear caches via coordinator/mutation hooks, not inside API functions | 1 / 6 |
| `services/api/profiles.ts` | `getMyProfile`, `replaceMyProfile` PUT, `updateMyProfile` PATCH, `replaceMyAddress` PUT, `updateMyAddress` PATCH, `getProfileById` | PATCHs exist; PUT variants and profile-by-ID wrapper/schema missing | 1 / 6 |
| `services/api/sessions.ts` | `listSessions`, `revokeSession`, `revokeAllSessions` | Present in monolith `api.ts`; move; add UI/tests | 6 |
| `services/api/geography.ts` | `listCountries`, `getCountry`, `listStates`, `listCities`, `listPostalCodes`, `listTimezones` | All but timezones wrapped; preserve lazy/debounced search pattern; confirm query params from geography controller | 6 |
| `services/api/workspaces.ts` | `listWorkspaces`, `createWorkspace`, `getWorkspace`, `listMembers`, `inviteMember`, `acceptInvitation` | Only list exists (in `observatoryApi.ts`); schemas missing. `CreateWorkspaceRequest {name 2–100, description <=500}`, invite `{email, role: admin|member|viewer}`, accept `{token}` | 3 |
| `services/api/context-spaces.ts` | `listSpaces(workspaceId,{include_archived})`, `createSpace`, `getSpace`, `updateSpace`, `archiveSpace` | None exist | 3 |
| `services/api/nodes.ts` | `listNodes`, `createNode`, `bulkUpdatePositions`, `getNode`, `updateNode`, `deleteNode`, `restoreNode`, `createChild`, `listChildren`, `listDescendants`, `listAncestors`, `moveNode` | None exist | 4 |
| `services/api/catalog.ts` | `listAgentCatalog` `GET /agent-catalog`; `getCatalogIconUrl(slug)` for raw SVG `GET /agent-catalog/:slug/icon` | Not wrapped; local manifest used for identity. Keep manifest/avatars, use API catalog for registry metadata | 5 |
| `services/api/agents.ts` | `listAgents`, `createAgent`, `rotateCredential`, `updatePermissions`, `revokeAgent`, `listConnections`, `listAgentActivity`, `getAgentActivityEvent`, `getAgentSummary` | Reads exist in `observatoryApi.ts`; create/rotate/permissions/revoke/event-by-ID wrappers missing | 5 |
| `services/api/observatory.ts` | `getObservatorySummary`, `listWorkspaceActivity` with filters; SSE URL builder | Present in `observatoryApi.ts`; split and share schemas with agent activity | 5 |
| `services/http/refresh.ts` | single-flight `POST /auth/refresh`; no body; cookie flow; injected outcomes | Missing | 1 |

Notes on selected contracts (verified from backend Go DTOs/routers/repositories):

- **Workspaces:** list returns `WorkspaceDTO[]`; create/get return `WorkspaceDTO`; members return `MemberDTO[] {user_id, role, status, joined_at}`; invite returns 201 `{invited: true}`; accept returns `WorkspaceDTO`. No update/delete/leave/remove-member/list-invitations routes exist. The workspace invitation mailer currently sends the raw token (not a URL); see [`authentication.md`](./authentication.md) §6.
- **Context spaces:** create body `{name 2–100, slug?, description?, icon?, color?, sort_order?}`; response includes nested `graph {id, context_space_id, workspace_id, graph_version, created_at, updated_at}`. List is an array; `include_archived=true` includes archived. `PATCH` accepts `{name?, slug?, description?, icon?, color?, sort_order?}`. `DELETE` archives and returns the DTO. No restore/reorder endpoints.
- **Nodes:** base path `/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes`.
  - Create `{node_type, name, slug?, description?, position_x?, position_y?, width?, height?, sort_order?, metadata?}`; types `requirement|documentation|design|rule|reference|feature`; max depth 32.
  - List query: `parent_id`, `roots_only`, `include_archived`, `node_type`, `limit` (max 500, default 100), `offset`; response `{items,total,limit,offset}`.
  - Bulk positions: `PATCH /positions` body `{nodes:[{id, position_x, position_y, width?, height?}]}`, 1–500 entries; response `{updated_count, skipped_count}` — aggregate counts only, no skipped IDs. Per `backend/internal/modules/contextspaces/nodes/repository_nodes.go`, `BulkUpdatePositions`: deduplicates IDs via a map, reads existing nodes, returns an error on invalid/cross-graph IDs, counts **unchanged position/size values** as `skipped` (not failed updates), updates changed values, does **not** acquire `lockGraphTx`, does **not** check `RowsAffected`, and does **not** bump `graph_version`. Client rules: deduplicate node IDs before submitting, assert aggregate counts against the unique submitted count, treat `skipped_count` on a matching 2xx response as already persisted (do **not** automatically refetch list pages merely because `skipped_count > 0`), and refetch **only** on an actual reconciliation failure. Recommended backend improvements (requiring separate approval): `lockGraphTx` coordination, `RowsAffected` checks, and concurrent archive/delete handling. See [`state-management.md`](./state-management.md) §6.2.
  - Delete: archive by default; `hard=true` hard-deletes and returns `{deleted:true}` (vs DTO/archive response otherwise). `cascade=true` required for a parent with active children; otherwise backend returns 409. Restore returns DTO. Move body `{parent_id?, sort_order?}` returns DTO. There are no edge/relationship routes.
  - Backend repository `BulkUpdatePositions` currently counts a row as skipped when submitted position/size already equals stored values; it does not return which IDs. The frontend resolution above applies regardless.
- **Agents:** create/rotate return `{agent, secret}`; `secret` is one-time `rfz_mcp_*`. Create body fields: `name 2–80`, `description <=300`, `category <=60`, `catalog_slug <=64`, `avatar_url` http(s) URL <=500, `transport` required `stdio|http_loopback`, `symbol_key` one of `orbit|hexagon|prism|pulse|nodes|shield`, `accent_color` hex, `animated?`, `scopes?` max 20. Default scopes when omitted: `context:read`, `nodes:inspect`, `search:query`. Update permissions body `{scopes}` required; returns updated `AgentDTO`. Revoke returns `{revoked:true, id}`. Allowed scope set is server-defined (`context:read`, `context:write`, `nodes:inspect`, `nodes:write`, `search:query`, `assets:read`, `mcp:invoke`); mirror as a typed constant with a drift warning until a catalog endpoint exists. Credential TTL defaults to 90 days.
- **Catalog:** list returns `AgentCatalogDTO[] {slug, canonical_name, vendor, agent_type, icon_url, icon_source, icon_license, website_url}`.
- **Observatory:** summary, activity page `{items, next_cursor?, has_more}`, agent connections, agent activity, event-by-ID, and workspace SSE. Existing `observatoryApi.ts` schemas are the base; consolidate with agent DTOs.

## 4. Schema ownership and validation

- Zod schemas in `services/api/*` are the single source of client DTO types (`z.infer`). Do not duplicate `WorkspaceDTO`, `AgentDTO`, activity, or node types across features.
- Align schemas against Go DTO fields during the phase that introduces the wrapper. Examples of existing drift to fix:
  - `healthSchema` in `apps/frontend/src/lib/api.ts` already matches `backend/internal/modules/health/model_health.go` (`status`, `app_name`, `version`, `database`, `timestamp`); `shared/api-contracts/api.ts` is stale and must **not** be copied.
  - `workspaceSummarySchema` uses optional fields (`owner_id?`, `updated_at?`, `description?`) that are required in `WorkspaceDTO`; use one accurate schema.
  - `registeredAgentSchema` mirrors `AgentDTO` closely (all defaults match backend), but verify `last_activity_at`/`last_connected_at` nullability/omission handling against Go JSON tags.
- Preserve geography's uppercase response keys (`ID`, `ISO2`, `Name`, etc.).
- Preserve SSE event schema from `observatoryApi.ts` and its helper tests; move ownership, do not rewrite parsing behavior unnecessarily.
- Request/form schemas in feature `schemas.ts` encode client validation (matching backend where known) and UX messages. Backend 422 details are still authoritative and mapped onto fields when their shape is reliable; otherwise show a form-level error.
- Unknown response keys are ignored by Zod objects by default (forward-compatible); missing required fields cause `CONTRACT_ERROR`, which is a bug to fix, not a blank screen.
- Dates/timestamps remain strings (ISO); parse only for display/formatting. Do not coerce silently.

## 5. Errors, retries, and Query integration

HTTP layer normalizes errors; Query/UI decides presentation.

| Status / code | HTTP layer behavior | Query/UI behavior |
| --- | --- | --- |
| `CANCELLED` | Convert to typed cancellation; no log noise | Do not display; do not count as failure |
| 401 `UNAUTHORIZED` | Single-flight refresh (except excluded `/auth/*` routes); retry original once. Refresh HTTP 401, or retry still 401 → injected `onDefinitiveAuthFailure` (coordinator owns cleanup/redirect). Refresh 2xx malformed → `CONTRACT_ERROR`; refresh network/5xx/429 → retryable error | Definitive failure: coordinator reset/redirect (probe failures leave navigation to guard). Malformed/transient refresh: error with retry; keep session/cache/profile; never claim logout |
| 403 `FORBIDDEN` | No refresh/retry | Permission/CSRF/verification message as appropriate; route access-denied state where applicable; backend remains authoritative |
| 404 `NOT_FOUND` | No retry | Not-found state; never render stale cached entity |
| 409 `CONFLICT` | No retry | Contextual conflict UI (e.g., cascade confirm for node delete) |
| 422 `VALIDATION_ERROR` | No retry | Map `details` to form fields when possible; otherwise form-level error with request ID |
| 429 `TOO_MANY_REQUESTS` | No automatic retry loop | Rate-limit message; user may retry later; honor `retryable` only for explicit UI action |
| 5xx/503 / `NETWORK_ERROR` | No global redirect | Retryable backend-unavailable state; Query may retry idempotent GETs once if configured; no aggressive polling |
| `CONTRACT_ERROR` | Log request ID/redacted schema issues in dev | Generic unexpected-response error with retry; test/fix contract schema; never treated as logout/unauthorized |

- TanStack Query defaults: `refetchOnWindowFocus: false`, explicit `staleTime` per data type (no blanket polling), mutations `retry: 0`, queries retry only retryable GET/network/5xx failures at most once. `platform-info` and health are not polled.
- **`authKeys.me` freshness policy (explicit, not Infinity):** `retry: false`, `refetchInterval: false`, `staleTime: SESSION_REVALIDATION_STALE_MS = 30_000`, `refetchOnWindowFocus: true`, `refetchOnReconnect: true`; observed by `useSession()` in the authenticated layout. Returning to the tab after the stale window revalidates once; within the window cache is reused; no polling. See [`authentication.md`](./authentication.md) §3 and [`state-management.md`](./state-management.md) §2.
- Query keys, user-scoped private namespaces, invalidation, and cache isolation are specified in [`state-management.md`](./state-management.md) §3–4 and §8. Every private key includes `userId`; workspace resources also include `workspaceId`.
- **Cancellation ownership:** TanStack Query owns Query cancellation via `AbortSignal` passed through service calls to Axios. The preserved `cancellation.ts` helper covers non-Query/imperative requests and explicit supersession only; do not run both systems on the same request. Do not blanket-cancel on navigation; preserve valid cache for revisit. See §2.2 item 5.

## 6. Observability stream (SSE)

- Use native `EventSource` through the preserved `useObservatoryStream` hook logic (workspace-scoped URL `${apiBaseUrl}/workspaces/:workspaceId/observatory/events`).
- Existing behavior to retain: `Last-Event-ID` replay via `last_event_id` query parameter, `connected` and `agent_event` listeners, dedupe set (bounded 1000), live events capped at 200, reconnect after ~3s, lifecycle callback.
- Hardening in Phase 5 (do **not** preserve existing hook defects):
  - **Fix dedupe eviction:** current `useObservatoryStream.ts` clears the entire `seenIdsRef` Set at >1,000 events, which can cause duplicates on replay; replace with FIFO/LRU bounded eviction.
  - **Fix auth/authz reconnect loop:** current `source.onerror` unconditionally reconnects every 3 seconds forever; stop or pause reconnect on definitive auth/authorization failures and use bounded backoff for transient errors.
  - Close stream on workspace change, route unmount, logout, auth reset, and account transitions.
  - Validate every parsed event with `sseAgentEventSchema`; malformed JSON/events are ignored safely.
  - Do not put credentials in the SSE URL. `EventSource` sends cookies (`withCredentials: true`); the endpoint is authenticated by cookie/CSRF not required for GET.
  - If lifecycle events trigger cache invalidation, coalesce/throttle invalidations (e.g., schedule summary/agent-list refresh) instead of issuing one request per event.
  - Keep live event state in memory only; never persist it.

## 7. Security requirements for API integration

- **Secrets (one-time MCP lifecycle):** agent create/rotate responses contain a one-time `secret` that TanStack Query `MutationCache` could otherwise retain. Required lifecycle:
  1. Receive the one-time secret response.
  2. Extract the secret into transient component/UI state for the reveal modal.
  3. Store **only** the non-secret `AgentDTO` in Query cache.
  4. Immediately reset/remove the mutation result containing the secret from `MutationCache`.
  5. Clear the transient secret when the modal/display lifecycle ends (close/unmount/navigation).
  6. Never log, persist, serialize, or expose the secret through diagnostics (keep `logResponse: false` on create/rotate).
- **Email tokens:** all three `SMTPMailer` templates send raw tokens only. Support pasted tokens; for optional `?token=`, read and validate, immediately replace URL to strip token from history, submit without logging/persisting, exclude from analytics/error reports/diagnostics, and send `Referrer-Policy: no-referrer` on auth/token-bearing pages.
- **In-flight mutation protection:** `queryClient.clear()` / clearing `MutationCache` does **not** cancel running HTTP mutations. Associate in-flight operations with a session/reset generation so old-session callbacks cannot update UI or cache after logout/account switching.
- **Reverse-proxy deployment:** distinguish mandatory `Config.Validate()` checks (`COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS` even same-origin, `TRUSTED_PROXIES` when `TRUST_PROXY=true`) from recommended config (`TRUST_PROXY=true` for client IP/rate limiting, host-only `COOKIE_DOMAIN`). See [`authentication.md`](./authentication.md) §8.1.
- **Redaction:** keep and expand `redactSensitivePayload` for nested request/response bodies; never log cookies, authorization headers, passwords, verification/reset/invite tokens, or CSRF values.
- **CSRF/cookies:** no manual cookie storage; auth cookies are HttpOnly and backend-managed. Only the CSRF cookie is read in JS by design and attached as header.
- **Input/output:** React escaping for all text; no `dangerouslySetInnerHTML` for agent/catalog/icons unless processed through the existing sanitizer; restrict external URLs to backend-validated fields and render via safe `img` attributes.
- **Auth is server-side:** hide/disable actions only as affordance hints (`my_role`); always handle backend 403 from actual requests. No client-side policy claims.
- **Cache isolation:** every private key includes the authenticated `userId`; workspace-scoped keys include `workspaceId` beneath it. All caches are cleared on logout/identity transitions via coordinator reset. One-time secret is never cached.
- **Endpoint honesty:** no undocumented query fields or fabricated payload defaults. When the Go DTO changes, update the corresponding Zod schema and tests in the same phase.

## 8. Testing requirements

Unit tests (Vitest + existing Node tests where possible):

- Envelope success/error parsing, `CONTRACT_ERROR` on malformed data, request ID propagation.
- CSRF attached on state-changing methods and omitted on GET; CSRF not required/attached for refresh.
- Cancellation ownership: Query `signal` forwarded to Axios and aborts; non-Query supersession uses helper; navigation cancels obsolete query keys only and keeps cached data; background requests survive only when explicit; cancellation not surfaced as error/log.
- Single-flight refresh and retry-once; refresh 2xx malformed → `CONTRACT_ERROR` (no callback/reset); refresh network/5xx → retryable (no callback/reset); only refresh 401/retry 401 invokes the injected auth-failure callback; HTTP modules import no app/Query/Zustand/router/SSE modules.
- Redaction for nested tokens/secrets/passwords; sensitive response logging disabled for create/rotate agent.
- Query param builders (`ActivityQueryFilters`, node list query, geography query) encode values and omit empty fields.
- SSE parser/helper tests preserved; add logout/unmount cleanup test.
- Schema tests against representative real backend fixture payloads captured from integration tests/dev responses (no invented values in production code).
- Session freshness/revalidation tests as listed in [`authentication.md`](./authentication.md) §9 and [`state-management.md`](./state-management.md) §10.

Integration/E2E (Phase 4–7):

- Real backend flows for workspaces/spaces/nodes/agents/account/sessions; no mock API in product code. E2E seeds/uses backend test fixtures.
- Canvas position save/reload uses real bulk positions endpoint and handles 409/422; serialized batches and skipped-chunk reconciliation verified.
- Agent create/rotate shows secret once; it is absent after modal close, reload, and in logs.
- Session expiry mid-session triggers one refresh and transparent retry; forced refresh HTTP 401 failure redirects to sign-in with cleared data; malformed/transient refresh keeps session and shows retry state.
