# Authentication Integration Plan

**Status:** Phase 0 plan — revised after review; awaiting Phase 1 approval. Backend auth behavior is authoritative and unchanged.
**Sources inspected:** `backend/internal/modules/auth/*`, `backend/internal/platform/mailer/mailer.go`, session/profile middleware, `src/lib/api.ts`, `src/lib/platform.ts`, `src/App.tsx`, `src/features/auth/AuthPage.tsx`, `src/features/profiles/ProfilePage.tsx`, `src/features/sessions/SessionsPage.tsx`, `apps/desktop/main.go`, `apps/desktop/app_service.go`.
**Related:** [`routing.md`](./routing.md) · [`api-integration.md`](./api-integration.md) · [`state-management.md`](./state-management.md)

## 1. Backend auth contract (authoritative)

### Cookies

| Cookie | HttpOnly | Path | Purpose |
| --- | --- | --- | --- |
| `rfz_session` | Yes | `/` | Short-lived session credential; backend validates against DB on every request |
| `rfz_refresh` | Yes | `/api/v1/auth` | Refresh credential; only sent to auth endpoints |
| `rfz_csrf` | No (JS-readable by design) | `/` | CSRF token; frontend copies it into `X-CSRF-Token` for state-changing methods |

- `COOKIE_SECURE=true` is required in production. Local default `SameSite` is `Lax`; Phase 1 targets hosted web with a same-origin `/api` reverse proxy, so the same-origin cookie/CSRF model applies (see §8). Desktop/Wails cookie behavior is a deferred verification gate, not a Phase 1 assumption.
- Auth middleware accepts cookie sessions or `Authorization: Bearer` JWTs (the latter is useful for tests/automation, not used by the browser app).
- State-changing authenticated methods (`POST`, `PUT`, `PATCH`, `DELETE`) require `X-CSRF-Token` matching the session's CSRF token (constant-time comparison). Missing/invalid session → `401 UNAUTHORIZED`; missing/mismatched CSRF → `403 FORBIDDEN`.
- Context Spaces also accept MCP agent credentials (`Authorization: Bearer rfz_mcp_*` or `X-MCP-Token`) server-side. The human frontend must never store or handle MCP agent secrets except the one-time create/rotate reveal modal.

### Endpoints and payloads

| Flow | Endpoint | Request | Response / side effects |
| --- | --- | --- | --- |
| Register | `POST /auth/register` | `{full_name, display_name?, email, password}` | 201 `{user_id, email_verification_required: true}`; **does not sign in** and sets no session cookies |
| Sign in | `POST /auth/login` | `{email, password}` | 200 `{user_id, session_id}`; sets `rfz_session`, `rfz_refresh`, `rfz_csrf`; unverified/pending/inactive → **403** (`Please verify your email address before signing in` for unverified), bad credentials → 401, lockout/rate limit → 429 |
| Refresh | `POST /auth/refresh` | no body | Uses refresh cookie; returns `{user_id, session_id}` and refreshes cookies. If the refresh cookie is missing, returns 401 **without clearing other cookies**; on `Service.Refresh` failure, returns 401 and clears auth cookies. Public route, no CSRF middleware; `rateLimit` applies (default 20/min per IP) |
| Sign out | `POST /auth/logout` | — | `{logged_out: true}`; revokes current session and clears cookies |
| Sign out all | `POST /auth/logout-all` | — | `{logged_out_all: true}`; revokes sessions and clears cookies |
| Verify email | `POST /auth/verify-email` | `{token}` | `{verified: true}` |
| Resend verification | `POST /auth/resend-verification` | `{email}` | `{accepted: true}`; enumeration-safe |
| Forgot password | `POST /auth/forgot-password` | `{email}` | `{accepted: true}`; enumeration-safe |
| Reset password | `POST /auth/reset-password` | `{token, new_password}` | `{password_reset: true}`; revokes sessions server-side and clears cookies |
| Change email | `POST /auth/change-email` | `{new_email}` | `{verification_sent: true}`; verifies new address; does not clear cookies |
| Deactivate | `POST /auth/deactivate` | — | `{deactivated: true}`; revokes sessions and clears cookies |
| Delete account | `DELETE /auth/account` | — | `{deleted: true}`; clears cookies |
| Current profile | `GET /profiles/me` | — | `PersonalAccountDTO`; used as the session probe and profile source |

- Workspace creation requires verified email. Invitations use role `admin|member|viewer`; accepting requires an authenticated, verified user (`POST /workspaces/invitations/accept {token}`).
- Rate-limited public auth endpoints return `429`; UI must present a calm retry-later message and never auto-retry loops.
- There is no password-change-while-signed-in endpoint. The security UI links to the forgot/reset flow instead of pretending to support current-password change.

## 2. Current frontend gaps

- `App.tsx` treats presence of `GET /profiles/me` data as auth; there is no router guard, no return-to URL, and no distinction between 401 and backend outage.
- No refresh-on-401: expired sessions leave authenticated queries failing until manual reload.
- Logout removes only `["me"]`; other account/workspace/agent/observatory queries remain cached. UI stores are not reset; no central cleanup. Additionally, `api.logout` (and `logoutAll` / `deactivateAccount`) cancels pending requests and clears inspector logs **before** awaiting the network response, so a failed logout still disrupts in-flight work.
- `authKeys.me`-equivalent data is held with `staleTime: Infinity` and window-focus refetching is disabled, so a session revoked elsewhere can leave stale authenticated UI on screen.
- Auth UI supports only login/register. Verify-email, resend, forgot, reset, change-email, logout-all, deactivate, and delete-account are missing or lack UI.
- 403 unverified-login errors are shown as raw `ApiClientError` text.
- No tests cover refresh races, cache purge, redirects, session freshness, or sequential-user cache isolation.

## 3. Target auth architecture

- **No auth token in JS state.** The only client-visible auth artifact is the backend-managed cookie jar plus the readable `rfz_csrf` cookie (read per request, never persisted).
- **Session source of truth:** TanStack Query entry `authKeys.me()` = `GET /profiles/me` (`retry: false`, `refetchInterval: false`). It gives `user_id`, display name, email/verification status, and profile data. Backend responses remain authoritative. An authenticated-layout `useSession()` observer keeps this query observed so freshness triggers can run.
- **Session freshness (explicit, not polling):** `authKeys.me()` uses `SESSION_REVALIDATION_STALE_MS = 30_000` instead of `Infinity`, plus per-query `refetchOnWindowFocus: true` and `refetchOnReconnect: true`. TanStack Query's focus manager covers window focus and visibility transitions. Returning to the tab after the stale window revalidates `/profiles/me`; within the window the cache is reused. No interval polling is enabled, and the global default `refetchOnWindowFocus: false` stays in place for other queries. A revalidation 401 goes through the same refresh-once path below; a transient failure keeps the cached profile and session in place and surfaces a retryable backend-unavailable state rather than signing out. Profile/auth mutations update or invalidate `me` explicitly.
- **Boundary between HTTP and app state:** `services/http/*` must not import QueryClient, Zustand stores, router, or SSE code. The HTTP client receives injected auth hooks from the app composition root: `onDefinitiveAuthFailure(event)` and an optional known-user getter / `onIdentityMismatch(event)`. It reports terminal events; it never clears caches or navigates itself.
- **App session coordinator:** `src/app/auth/session-coordinator.ts` is created once at bootstrap and wired into the HTTP client and router. It owns `resetSession({ reason, redirectTo? })`: cache cancellation, non-Query request cancellation, SSE closure, Query cache clear, per-account UI store reset, and single navigation. It is called by app mutation hooks on logout/logout-all/deactivate/delete/reset-password success and by the injected HTTP auth-failure callback. It also tracks a non-persistent in-memory session status (`unknown | authenticated | anonymous`) used only to avoid redundant probes/redirect loops on guest routes; it is not authorization and is never persisted.
- **Route gating:** in `beforeLoad` via shared helpers in `src/app/guards/resolve-session.ts`. No `useEffect` redirects in components.
- **Mutations:** `POST /auth/refresh` is handled by `services/http/refresh.ts` through an injected callback contract, not by feature components.
- **API functions stay pure-ish:** `services/api/auth.ts` sends requests and returns typed DTOs; `features/auth` mutation hooks and the coordinator own cache cleanup/navigation so API modules remain unit-testable.

## 4. Refresh-on-401 state machine

Applies only to authenticated API calls through the shared client, never to `/auth/*` endpoints. The refresh module is transport-only; all app cleanup is requested via the injected callback.

```text
request → 401
  ├─ path starts with /auth/              → return error (no refresh)
  ├─ request already retried once         → notify definitive auth failure (no refresh)
  ├─ refreshPromise exists?               → await shared refreshPromise
  └─ otherwise create shared refreshPromise:
        POST /auth/refresh (cookie only, no body, no CSRF, no auth-retry)
          ├─ valid 2xx envelope + {user_id, session_id}: resolve; clear shared promise
          ├─ HTTP 401: definitive auth failure; reject waiters; notify once
          ├─ 2xx malformed payload/schema: CONTRACT_ERROR; reject waiters; do NOT notify auth failure
          └─ network/5xx/429/timeout: retryable error; reject waiters; do NOT notify auth failure
  on refresh success:
      - if a known user_id differs from refresh.user_id:
            notify onIdentityMismatch → coordinator full reset before any new data renders
      - retry original request exactly once (re-read rfz_csrf before state-changing retry)
  on retry 401:
      - notify definitive auth failure (no second refresh)
```

Details:

- **Only HTTP 401 is definitive.** A 2xx refresh response that fails schema validation is a contract bug (`CONTRACT_ERROR`), not evidence the user is signed out. The session/cookies/cache stay; the requesting screen shows a contract/unexpected-response error with retry. Likewise a network failure, timeout, 429, or 5xx during refresh is transient: keep the session and caches and surface a backend-unavailable/retryable error. The next request may attempt refresh again, still single-flight.
- **Single-flight:** module-scoped/injected `refreshPromise` ensures 5 concurrent 401s issue one `POST /auth/refresh`; all waiters receive the shared outcome. Provide a reset/injection seam for tests.
- **Definitive event payload:** notify `onDefinitiveAuthFailure({ reason: "refresh_401" | "retry_401", requestPath, isSessionProbe })` once per failure wave. The coordinator dedupes; `isSessionProbe` (the `GET /profiles/me` call originating from `resolveSession`) tells the coordinator not to navigate — the route guard decides redirect/allow. Other failures trigger a single redirect from the coordinator.
- **No loops:** `/auth/*` never trigger refresh; already-retried requests never refresh again; on guest routes the coordinator's in-memory `anonymous` status makes `resolveSession` skip the probe and avoids repeated refresh calls after logout/definitive failure.
- **Cancellation and in-flight mutation protection on definitive failure:** distinguish four separate mechanisms:
  1. **Query cancellation:** `queryClient.cancelQueries()` aborts active queries via TanStack Query's `AbortSignal`.
  2. **HTTP request cancellation:** `cancelPendingRequests()` aborts tracked non-background, non-Query HTTP requests.
  3. **Mutation network cancellation:** `queryClient.clear()` / clearing `MutationCache` does **not** cancel running underlying HTTP mutations! Operations that support cancellation must wire an `AbortController`/signal explicitly.
  4. **Mutation callbacks & cache updates:** associate in-flight operations with the coordinator's monotonic **session/reset generation**. On completion/error, old-session callbacks compare their captured generation against the current coordinator generation and bail out without updating UI, Query cache, or navigating.
- **Concurrent/late responses:** Query cancellation plus the coordinator's reset generation ensures responses arriving after cleanup cannot repopulate cleared account state. Tests must cover identity transitions while mutations are in flight.
- **State-changing retries:** safe because the backend rejects before executing when the session is invalid; only one retry; CSRF is re-read after refresh.
- **Identity mismatch:** if refresh returns a different valid `user_id` than the one currently cached, the HTTP layer only notifies `onIdentityMismatch`; the coordinator performs the full reset before any response for the new identity is used/rendered. Never reuse the prior user's cache.
- **CSRF failure is not a refresh trigger:** 403 does not call refresh; show permission/CSRF error as appropriate.
- **Wails/desktop:** not a Phase 1 acceptance target. Runtime/cookie behavior is verified in the follow-up desktop gate (§8.2).

## 5. `resetSession` cleanup sequence (coordinator-owned)

`resetSession` lives in `app/auth/session-coordinator.ts`; the HTTP layer only invokes the injected callback. Triggered by explicit logout/logout-all/deactivate/delete success, reset-password session revocation, definitive refresh/retry 401, or identity mismatch.

1. Mark in-memory status `anonymous`; make reset idempotent during an in-progress reset so duplicate callbacks do not navigate twice.
2. `queryClient.cancelQueries()` — stop all Query fetches through their AbortSignals.
3. `cancelPendingRequests()` — abort remaining non-background, non-Query HTTP calls; explicitly designated background requests are not auto-aborted.
4. Close active observatory SSE connection(s).
5. `queryClient.clear()` — remove all queries and mutations (account, workspace, members, spaces, nodes, agents, observatory, secret-free metadata, derived caches). No Query persister exists.
6. Reset per-account Zustand/ephemeral state: canvas stores/dirty position map, selection state, account-scoped dev diagnostics, transient secret modal state. Auth failure intentionally discards dirty positions because the session can no longer authorize a save. Appearance preferences remain device-level.
7. Navigate once when `redirectTo` is supplied: explicit logout goes to `/sign-in` without `redirect`; protected-route failures go to `/sign-in?redirect=<validated internal path>`; probe failures skip navigation so the guard's redirect/allow applies. Use `replace`. Never navigate from a guest/auth page to avoid loops.
8. No protected data renders while unauthenticated; `useSession`/guards see anonymous/null.

Logout failure behavior:

- `POST /auth/logout` success (or 401 already-invalid session) → coordinator cleanup; navigate to `/sign-in`.
- Network/5xx failure → keep the current session view and show a retryable "could not sign out" error; do not clear local state and pretend the HttpOnly cookies are gone.
- `logout-all`, `deactivate`, and account deletion follow the same rule; after success run coordinator cleanup. `reset-password` success runs cache/state cleanup without relying on the response to include a session, then navigates to `/sign-in` with a success notice.

## 6. Route and UX flows

### Sign-in (`/sign-in?redirect=`)

- RHF + Zod email/password form; submit `POST /auth/login`.
- Success: mark coordinator authenticated, fetch/seed `me`, clear stale cache first if a different user was previously cached, navigate to validated `redirect` or `/workspaces`. Never navigate to an external URL.
- 403 unverified/pending: show backend message plus action to `/verify-email` with resend form. Until there is a dedicated error code, treat 403 on login as verification/pending guidance while still displaying the returned message.
- 401 invalid credentials: inline form error, no redirect. 429: rate-limit message, no auto retry.
- Authenticated users hitting `/sign-in` are redirected by `requireGuest`.

### Sign-up (`/sign-up`)

- Fields: `full_name`, optional `display_name`, `email`, `password` with confirm; client validation mirrors backend constraints where verified (Phase 1 inspects auth validator).
- 201 means **not signed in**. Navigate to a "check your email" verification state; do not fetch protected queries or assume a session.
- Duplicate/validation errors are mapped to fields or form-level message.

### Verify email (`/verify-email`)

- Backend `SMTPMailer.SendVerificationEmail` currently emails **only the raw token** (no URL). Support both a **pasted token** field and an optional `?token=` query param.
- Optional `?token=` sequence: (1) read and validate the token, (2) **immediately remove it from browser history via URL replacement**, (3) submit it once (`POST /auth/verify-email {token}`, guarded against React StrictMode double-invoke) without logging or persisting it, and (4) exclude it from analytics, error reports, and diagnostics. Set `Referrer-Policy: no-referrer` on authentication/token-bearing pages.
- Success: offer "Continue to sign in"; if already authenticated, invalidate `me` so `email_verified` updates.
- Missing/invalid/expired token: show recovery state with resend form (`POST /auth/resend-verification {email}`) and enumeration-safe success message.
- Resend never reveals whether the email exists.

### Forgot/reset password

- `/forgot-password`: email form; always show generic "if an account exists, a reset link was sent" message from `{accepted: true}` regardless of backend outcome.
- `/reset-password`: backend `SMTPMailer.SendPasswordResetEmail` currently emails **only the raw token** (no URL). Support both a **pasted token** field and an optional `?token=` query param (same immediate URL-replacement, no-log, `Referrer-Policy: no-referrer` sequence), plus new password/confirm. Submits `{token, new_password}`; backend revokes sessions and clears cookies. On success, run coordinator cleanup (cache/state/SSE, mark anonymous) and navigate to `/sign-in` with success notice.
- Missing/invalid/expired token shows recovery link to request a new email.

### Change email, deactivate, delete, logout-all

- **Change email:** form in `/account/security`; success shows "verification sent to new address" and invalidates `me` when appropriate; user stays signed in.
- **Deactivate account:** destructive confirmation with explicit consequences; on success coordinator cleanup + `/sign-in`.
- **Delete account:** destructive confirmation (typed confirmation if appropriate); on success coordinator cleanup + `/sign-in`.
- **Logout all sessions:** in `/account/security` and/or sessions page; confirmation; on success coordinator cleanup + `/sign-in`.
- **Sign out:** profile menu and/or sessions page; uses logout flow above.

### Workspace invitation acceptance

- `/invitations/accept` is authenticated; unauthenticated visitors are redirected to sign-in and returned after login. It accepts a token via `?token=` and also provides a paste-token field (tokens are not logged or persisted).
- Backend `SMTPMailer.SendWorkspaceInvitation` currently emails the raw token (`Accept token:\n<token>`), not a frontend URL. Adding an actual invitation URL to emails requires a backend change (not approved); confirm before Phase 3. Do not assume existing emails contain a working link.
- Verified-email requirement is backend-enforced (403 for unverified); show guidance to verify. On success the returned workspace is added/invalidated into the workspace list and the user navigates to that workspace.
- Token is sent in the POST body only, never persisted or logged.

### Sessions and devices (`/account/sessions`)

- Uses `GET /sessions`; shows `device_label`, `ip_address`, `user_agent`, `current`, `last_seen_at`, `expires_at`, `created_at`.
- Revoke single (`DELETE /sessions/:id`) and revoke all (`POST /sessions/revoke-all`). Revoking the current session should run coordinator cleanup/redirect; other sessions invalidate the sessions list. Backend remains authoritative on current-session behavior.

## 7. Guard integration

As specified in [`routing.md`](./routing.md):

- `resolveSession()`:
  - If the coordinator's in-memory status is `anonymous`, return unauthenticated without a network probe (avoids guest-route refresh/probe loops after logout/definitive failure).
  - Otherwise `ensureQueryData` on `authMeQueryOptions()` (`GET /profiles/me`, `retry: false`, `staleTime: 30_000`; stale data refetches). The guard probe is marked `authProbe: true` on its request options.
  - 401 after the one refresh attempt → coordinator was notified with `isSessionProbe: true`; it cleared cache/stores and marked anonymous without navigating. Return unauthenticated so the guard redirects/allows.
  - Malformed refresh success (`CONTRACT_ERROR`) or network/5xx → rethrow so the route error component shows retry/unavailable; never redirect to sign-in and never clear session for these.
- `requireAuth` redirects to `/sign-in?redirect=<safe internal path>`.
- `requireGuest` sends authenticated users to validated `redirect` or `/workspaces`; anonymous users see the guest page without re-probing.
- Workspace guard loads `GET /workspaces/:id`; 403/404 produces access-denied/not-found and clears stale scoped cache for that user+workspace. `my_role` is an affordance hint only.
- After login/refresh identity change, coordinator cleans all caches; all private query keys also include `userId` and workspace resources include `workspaceId` (see [`state-management.md`](./state-management.md)). Never reuse caches keyed only by workspace ID from a previous user.

## 8. CSRF, cookies, and deployment decisions

### 8.1 Phase 1 target — hosted web runtime first

- **Decision:** Phase 1 targets hosted web at `app.referenzo.xyz` with `/api` reverse-proxied through the same origin. Production API base is relative `/api/v1`; dev continues to use the Vite `/api` → `127.0.0.1:8080` proxy.
- **Runtime config:** one centralized runtime config resolves the API base URL (`VITE_API_BASE_URL`, default `/api/v1`) and platform info. No feature or store reads `import.meta.env`; existing `src/lib/platform.ts` behavior is preserved behind this config.
- Keep `withCredentials: true`; no `document.cookie` writes for session/refresh; only read `rfz_csrf`.
- **Hosted web checklist before Phase 1 exit (verified against `backend/internal/platform/config/config.go`):**
  - **Mandatory `Config.Validate()` checks outside dev/test:**
    - `COOKIE_SECURE=true` is **required**.
    - `CORS_ORIGINS` must be explicitly configured (non-empty, cannot contain `*`) — required even for same-origin reverse-proxy deployments under current backend validation.
    - `TRUSTED_PROXIES` (explicit IPs/CIDRs, no `0.0.0.0/0` wildcard) is **required when `TRUST_PROXY=true`**.
  - **Operational reverse-proxy configuration (recommended, not unconditionally enforced by `Config.Validate()`):**
    - `TRUST_PROXY` is **not** unconditionally required by `Config.Validate()`, but enabling `TRUST_PROXY=true` with explicit `TRUSTED_PROXIES` is operationally important behind a reverse proxy for accurate client IP attribution and rate limiting (including `/auth/refresh` at 20 req/min default).
    - Default to host-only `COOKIE_DOMAIN` (empty) unless cross-subdomain cookie sharing is intentionally required.
  - Production `https://app.referenzo.xyz` serves the SPA and `/api/*` from the same origin over TLS with relative `/api/v1`, Go backend hosted independently behind the reverse proxy, and PostgreSQL for production.
  - `rfz_csrf` is readable by JS on the app origin; `rfz_session`/`rfz_refresh` stay HttpOnly; refresh cookie path `/api/v1/auth` is sent to `POST /api/v1/auth/refresh`.
  - If production actually uses a separate API origin, reopen this decision before Phase 1 exit: exact-origin credentialed CORS, `SameSite=None; Secure` if cross-site, and readable `rfz_csrf` in the app context must be verified, not assumed.

### 8.1b Cross-tab session synchronization (recommended for Phase 1)

- Use `BroadcastChannel` where supported (with a safe `storage`-event fallback for browsers without `BroadcastChannel` if needed).
- Broadcast **identity-transition events only** (e.g., `logout`, `account_changed`) — never credentials, cookies, or tokens.
- Synchronize logout and account switches across open tabs; each receiving tab independently revalidates its session (`authKeys.me()`) or runs coordinator reset for `logout`.
- Prevent stale account data from remaining visible in background tabs.
- Guard against infinite refresh or broadcast loops (receiving a broadcast never re-broadcasts the same transition).
- Include automated tests for **two-tab logout** and **two-tab account switching**.
- On public auth POSTs, refresh explicitly omits the CSRF header and never enters the refresh loop. Other auth mutations use the normal CSRF rule.

### 8.2 Phase 1a — Follow-up desktop verification gate (after Phase 1, before Phase 3)

- Desktop is **not** a Phase 1 acceptance target. A Wails verification gate runs after Phase 1 internals are stable and before Phase 3 backend-dependent workspace flows (it may run alongside Phase 2).
- Current facts to verify, not assume:
  - `apps/desktop/app_service.go` returns `apiBaseUrl: "http://" + cfg.Address() + "/api/v1"` while Wails serves built frontend assets from its own WebView origin. That is cross-origin: cookie acceptance (`SameSite`, `Secure` over HTTP loopback), `withCredentials`, CORS, and CSRF cookie readability are unverified.
  - `src/lib/platform.ts` currently looks for `window.__referenzoDesktop.GetAppInfo`, but the Wails v3 shell in `apps/desktop` does not define that bridge; the actual Wails-generated binding/exposure must be confirmed.
- If the Wails WebView cannot send the HttpOnly refresh cookie with these settings, the fix is a desktop same-origin `/api` proxy or embedded serving change (desktop/backend work requiring explicit approval), not a frontend CSRF bypass or token-in-JS workaround.
- Until this gate passes, desktop behavior is documented as unverified and not claimed.

## 9. Required tests

Unit/component (Vitest + RTL):

- `resolveSession` returns profile on 200, null on 401, rethrows contract/5xx/network; anonymous status skips probing; guards redirect/render error correctly.
- Safe redirect validation rejects external/protocol-relative/backslash URLs.
- Single-flight refresh: two/five concurrent 401s → one refresh call, each retries once; failed refresh resets once and does not loop.
- 401 on auth routes (`login`, `refresh`, etc.) never triggers refresh.
- Refresh 2xx with malformed payload → `CONTRACT_ERROR`; no coordinator auth-failure callback, no cache clear, no redirect.
- Refresh network/5xx/429 → retryable error; no coordinator auth-failure callback, no cache clear, no redirect.
- Only refresh HTTP 401 or retry-after-success 401 notifies the coordinator callback; HTTP layer itself imports no Query/Zustand/router/SSE modules (dependency test).
- Refresh returns a different `user_id` → `onIdentityMismatch` callback; coordinator resets, no mixed cache.
- Retry-once: retried request returning 401 triggers cleanup, not another refresh.
- Probe-triggered definitive failure marks anonymous and does not navigate; non-probe failure navigates once with a safe internal redirect.
- CSRF header present on state-changing requests and re-read after refresh; absent on GET/refresh.
- Session freshness: within 30s stale window focus reuses cache; after stale window focus/visibility/reconnect triggers one `/profiles/me` revalidation; no polling interval; transient revalidation failure keeps cached session; 401 revalidation runs refresh → coordinator path.
- `resetSession` (coordinator): idempotent, cancels queries, clears entire Query cache and mutations, resets UI stores, closes SSE, navigates once.
- Logout network failure keeps session, does **not** cancel unrelated in-flight requests or clear logs before a definitive outcome, and shows error; logout 200 clears; logout 401 clears.
- In-flight mutation protection: identity transition while a mutation is in flight does not let the old-session callback update UI or cache (session/reset generation guard); note clearing `MutationCache` alone does not cancel underlying HTTP requests.
- Cross-tab synchronization: two-tab logout and two-tab account switch propagate via `BroadcastChannel` (with fallback if needed), broadcast no secrets/tokens, trigger independent revalidation without loops, and clear stale account data.
- Email token handling: `/verify-email`, `/reset-password`, and `/invitations/accept` accept pasted token + optional `?token=` with immediate URL replacement, no logging/persistence, and `Referrer-Policy: no-referrer`.
- MCP one-time secret lifecycle: secret is extracted into transient UI state, MutationCache entry is reset/removed, only non-secret DTO enters Query cache, and secret is absent from `MutationCache` and `localStorage` after modal close.
- Auth forms and error mappings: 403 unverified login, 429, validation, forgot/reset generic responses, verify once-only under StrictMode.
- Sequential-user test in one app/router instance: user A loads workspace/agent data → logout/failed refresh → user B signs in → A's cached data never appears; all private query keys include `userId`.

E2E (Playwright, real backend test fixtures):

- Register → verification required → verify via test token/link → sign in.
- Sign in → deep link/redirect → refresh page → session persists.
- Expire/revoke session → next API call refreshes silently; force refresh failure (401) → redirected to sign-in with cache cleared.
- Session revoked elsewhere → return to the tab after the stale window → focus revalidation fails, refresh fails, redirect to sign-in.
- Logout in tab, then Back button; protected route redirects.
- Reset password flow clears sessions and returns to sign-in.
- Invitation acceptance with an unverified account shows verification guidance; verified account joins workspace (token pasted or supplied via URL).
- Deactivate/delete test account flows can be isolated to seeded E2E accounts.

## 10. Deployment follow-ups

1. Confirm production same-origin `/api` reverse proxy and backend env (`COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS`, `TRUSTED_PROXIES` when `TRUST_PROXY=true`, recommended `TRUST_PROXY=true` for client IP/rate limiting, host-only `COOKIE_DOMAIN`) for `https://app.referenzo.xyz`; if a split origin is chosen, reopen §8.1 before Phase 1 exit.
2. **Phase 1a — Desktop follow-up gate (after Phase 1, before Phase 3; may run alongside Phase 2):** confirm Wails binding exposure, WebView origin, and cross-origin cookie behavior; decide whether an approved same-origin desktop proxy is required.
3. Implement and verify **cross-tab session synchronization** (§8.1b) in Phase 1 (recommended default).
4. Confirm whether a distinct backend error code for unverified login is desired later; meanwhile the frontend handles 403 + message + resend affordance without changing backend.
5. Confirm whether backend email templates (verification, password reset, and workspace invitation) should include frontend URLs; currently all three send raw tokens only and the frontend accepts pasted/`?token=` values with immediate URL replacement and `Referrer-Policy: no-referrer`.
