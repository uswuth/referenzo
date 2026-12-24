# Routing Plan

**Status:** Phase 0 proposal — revised after review; awaiting Phase 1 approval. Not implemented.
**Stack:** TanStack Router (code-based route tree), Zod-validated params/search, TanStack Query in router context.
**Target runtime:** hosted web `app.referenzo.xyz` with same-origin `/api` (relative `/api/v1`); desktop Wails verification is **Phase 1a** (after Phase 1 and before Phase 3).
**Related:** [`architecture.md`](./architecture.md) · [`authentication.md`](./authentication.md) · [`state-management.md`](./state-management.md)

## 1. Principles

- The URL is the source of truth for **which entity and view** is open. Zustand does not store the active section/tab.
- Every canonical entity route uses the **UUID** returned by the backend. Backend route params are UUID-based and there are no get-by-slug endpoints. Slugs are displayed in the UI, never substituted into URLs unless the backend later adds slug lookup.
- All path params and search params are validated with Zod **before** any API request or rendering assumption. Invalid UUIDs render the route not-found/invalid state and make no network call.
- Navigation uses typed router `Link`/`navigate`; manual `window.history.pushState` handling is removed.
- No auth gating in components or `useEffect`. Session and workspace access are resolved in `beforeLoad` guards.
- Marketing routes for `referenzo.xyz` are out of scope until Phase 8.

## 2. Route tree

Conceptual tree (code-based; names are organizational, not file-based route conventions):

```text
rootRoute (errorComponent, notFoundComponent)
├─ indexRoute "/"                     → session resolver: redirect /workspaces or /sign-in
├─ guestLayout
│  ├─ /sign-in                        ?redirect=
│  ├─ /sign-up
│  ├─ /verify-email                   ?token=
│  ├─ /forgot-password
│  └─ /reset-password                 ?token=
├─ authenticatedLayout
│  ├─ /invitations/accept             ?token=
│  ├─ /workspaces
│  ├─ /workspaces/$workspaceId        (workspace guard)
│  │  ├─ index                        overview
│  │  ├─ /members
│  │  ├─ /agents
│  │  ├─ /agents/$agentId
│  │  ├─ /observatory
│  │  ├─ /context-spaces
│  │  └─ /context-spaces/$spaceId     (canvas layout; space guard; ?node=)
│  ├─ /account
│  │  ├─ index → redirect /account/profile
│  │  ├─ /profile
│  │  ├─ /security
│  │  └─ /sessions
│  └─ /settings
│     ├─ index → redirect /settings/appearance
│     └─ /appearance
└─ devLayout (registers route only when import.meta.env.DEV)
   └─ /dev/diagnostics                 retained dev-only; health + redacted API logs; never in production nav
```

`/dev/style-guide` is intentionally **not** in the target tree. It is removed in Phase 2 once Storybook covers the design system. `/dev/diagnostics` is retained as a dev-only route (registered only under `import.meta.env.DEV`, guarded from production navigation, not linked from product pages); it is the only home for health/API-log tooling. `/dev/diagnostics` is not included in production builds' navigation state.

## 3. Canonical route inventory

| Route | Access | Primary data / endpoints | Layout | Phase |
| --- | --- | --- | --- | --- |
| `/` | Session resolver | `GET /profiles/me` only to resolve landing redirect | none | 1 |
| `/sign-in` | Guest guard | `POST /auth/login`; on 403 unverified show resend-verification path | Auth | 1 |
| `/sign-up` | Guest guard | `POST /auth/register` → navigate to `/verify-email` info state | Auth | 1 |
| `/verify-email` | Public; optional token | `POST /auth/verify-email {token}`, `POST /auth/resend-verification {email}` | Auth | 1 |
| `/forgot-password` | Public | `POST /auth/forgot-password {email}` | Auth | 1 |
| `/reset-password` | Public; token required to submit | `POST /auth/reset-password {token,new_password}` → `/sign-in` | Auth | 1 |
| `/invitations/accept` | Authenticated + verified email (backend enforced) | `POST /workspaces/invitations/accept {token}` | Auth/app | 3 |
| `/workspaces` | Auth | `GET /workspaces`, `POST /workspaces {name,description}` | App shell | 3 |
| `/workspaces/$workspaceId` | Auth + workspace guard | `GET /workspaces/:id`; optional `GET /observatory/summary` if real data is shown; links only to real sub-areas | App shell | 3 |
| `/workspaces/$workspaceId/members` | Auth + workspace guard | `GET /workspaces/:id/members`, `POST /workspaces/:id/invitations {email,role}` | App shell | 3 |
| `/workspaces/$workspaceId/context-spaces` | Auth + workspace guard | `GET/POST /workspaces/:workspaceId/context-spaces`; `PATCH/DELETE` per space; `?includeArchived=` | App shell | 3 |
| `/workspaces/$workspaceId/context-spaces/$spaceId` | Auth + workspace + space guard | `GET .../context-spaces/:spaceId`; node list/mutations under its `graph.id`; `?node=<uuid>` selection | Canvas (full viewport) | 4 |
| `/workspaces/$workspaceId/agents` | Auth + workspace guard | `GET /agent-catalog` (lazy), `GET/POST /workspaces/:workspaceId/agents` | App shell | 5 |
| `/workspaces/$workspaceId/agents/$agentId` | Auth + workspace + agent guard | agent matched from `GET /workspaces/:workspaceId/agents` (no single-agent GET exists); `GET .../connections`, `GET .../activity`, `GET .../summary`; rotate/permissions/revoke mutations | App shell | 5 |
| `/workspaces/$workspaceId/observatory` | Auth + workspace guard | `GET .../observatory/summary`, `/activity`, SSE `/events` | App shell | 5 |
| `/account/profile` | Auth | `GET/PATCH/PUT /profiles/me`, address PUT/PATCH, lazy geography lists | App shell | 6 |
| `/account/security` | Auth | change-email, forgot/reset entry, deactivate, delete account, logout-all entry if grouped here | App shell | 6 |
| `/account/sessions` | Auth | `GET /sessions`, `DELETE /sessions/:id`, `POST /sessions/revoke-all` | App shell | 6 |
| `/settings/appearance` | Auth | Local appearance store only (no API) | App shell | 6 |
| `/dev/diagnostics` | Dev only (`import.meta.env.DEV`); never in production navigation | `GET /health`, redacted in-memory dev logs | Dev | 1 / 3 |

Deliberately absent routes until backend support exists:

- `/workspaces/$workspaceId/settings` for editing/deleting a workspace or managing members beyond invite/list — only endpoints are list/create/get/members/invite/accept.
- Context-space restore/reorder screens — only archive is supported.
- Billing/usage/plans/invoices.
- Rich node document editor routes — nodes have `description` and `metadata`, not a document field.
- Graph edge/constraint/relationship creation — no backend model.

## 4. Parameter and search validation

| Param | Location | Rule | Behavior on failure |
| --- | --- | --- | --- |
| `workspaceId` | path | backend UUID format (`uuidSchema`) | Route not-found/invalid; no API call |
| `spaceId` | path | UUID | Same |
| `agentId` | path | UUID | Same |
| `node` | search on canvas | UUID (optional) | Drop/flag invalid selection without breaking canvas; show inspector not-found state |
| `redirect` | search on auth routes | internal relative path only: starts with single `/`, no `//`, no scheme, no backslash/control chars, bounded length | Ignore and fall back to `/workspaces` |
| `token` | search on verify/reset/invite routes | non-empty bounded string; never logged or persisted | Render invalid/missing-link state with recovery action |
| `includeArchived` | search on context spaces | boolean union (`true`/`false`), default false | Fall back to default or validation error |
| Observatory filters/cursor | search | optional bounded strings/enums; only fields the API accepts | Reject/clean invalid values; do not send unknown query params |
| `email` | not placed in URL | Prefer in-memory navigation state for "check your email"; never persist | User re-enters email on resend if in-memory context is gone |

Token handling:

- Verification, reset, and invitation tokens **currently arrive as raw tokens in email** (not clickable URLs) because all three templates in `backend/internal/platform/mailer/mailer.go` emit raw token text only. All three routes (`/verify-email`, `/reset-password`, `/invitations/accept`) must support a **pasted token** field plus an optional `?token=` query param. Adding clickable URLs to any email requires an approved backend mailer change.
- For optional `?token=` support: (1) read and validate the token, (2) **immediately remove it from browser history via URL replacement**, (3) submit it without logging or persisting it, and (4) exclude it from analytics, error reports, and diagnostics. Set `Referrer-Policy: no-referrer` on authentication/token-bearing pages.
- Invitation acceptance (`/invitations/accept`) submits `{token}` to `POST /workspaces/invitations/accept`. Do not assume existing emails contain a working link.

## 5. Guards and session resolution

Shared helper `resolveSession()` in `src/app/guards/resolve-session.ts`:

1. If the session coordinator's non-persistent in-memory status is `anonymous` (set by explicit logout or a definitive auth failure), return unauthenticated **without a network probe** — this avoids duplicate probes/refresh loops on guest routes.
2. Otherwise call `queryClient.ensureQueryData(authMeQueryOptions())`: `GET /profiles/me`, `retry: false`, `refetchInterval: false`, `staleTime: 30_000` (`SESSION_REVALIDATION_STALE_MS`), with `refetchOnWindowFocus: true` and `refetchOnReconnect: true` observed by `useSession()` in the authenticated layout. The guard probe is marked as a session probe (`authProbe: true`) on its request options.
3. If it returns a profile → mark coordinator status `authenticated`; resolve authenticated.
4. If the outcome is a **definitive auth failure** (refresh HTTP 401 or retry-after-success 401) → the HTTP layer notifies the coordinator with `isSessionProbe: true`; the coordinator clears cache/UI state and marks anonymous **without navigating**. Return unauthenticated so the guard redirects/allows.
5. If the refresh response is a 2xx malformed payload (`CONTRACT_ERROR`), or the failure is network/5xx/429/timeout → **rethrow** so the route `errorComponent` shows a retryable backend-unavailable/contract error. Never redirect to sign-in and never clear the session for these.

The HTTP layer never clears cache or navigates. Non-probe definitive failures call the same injected coordinator callback without `isSessionProbe`, and the coordinator (not the HTTP layer) performs cleanup and one navigation to `/sign-in?redirect=<validated internal path>`. See [`authentication.md`](./authentication.md) §3–§5.

Guards:

- **Index `/`:** resolve session → `redirect('/workspaces')` if authenticated, else `redirect('/sign-in')`.
- **`requireGuest`:** resolve session. If authenticated → redirect to validated `redirect` search or `/workspaces`. If unauthenticated → allow without re-probing. Contract/network/5xx errors propagate to error UI.
- **`requireAuth`:** resolve session. If unauthenticated → redirect to `/sign-in` with `redirect` equal to the validated current internal `pathname + search + hash`. If authenticated → continue.
- **`requireWorkspace`:** validate `workspaceId`; `ensureQueryData(workspace detail)` via `GET /workspaces/:id` (key includes `userId` + `workspaceId`). 403/404 → access denied / not-found route state and remove stale workspace-scoped cache for that user/workspace; network/5xx → route error. `my_role` is for affordance hints only; backend remains authoritative.
- **`requireSpace`:** after workspace guard, validate `spaceId`, load context-space detail (includes `graph.id`), verify it belongs to the current workspace, 404/403 otherwise.
- **Agent guard:** validate `agentId`; resolve the agent from the workspace agents list query (`GET /workspaces/:workspaceId/agents`; there is no single-agent GET endpoint). A missing agent shows workspace not-found. Connections/activity/summary load via their own endpoints.

Redirect safety:

- Never pass a raw absolute URL into `navigate`. Validate `redirect` with Zod and resolve only same-origin internal paths.
- Example accepted: `/workspaces/3f.../context-spaces/8a...?node=...`.
- Rejected: `https://evil.example`, `//evil.example`, `javascript:...`, `\\evil`, encoded backslashes.

Cache/session interaction:

- The app-level session coordinator (`app/auth/session-coordinator.ts`) owns `resetSession`: idempotent; cancels queries, aborts non-background non-Query requests, closes SSE, `queryClient.clear()`, resets per-account UI stores, and navigates once. The HTTP layer only invokes injected callbacks. See [`authentication.md`](./authentication.md) §5.
- Every private query key includes the authenticated `userId` namespace; workspace resources include `workspaceId` beneath it (see [`state-management.md`](./state-management.md) §3). The workspace guard never renders cached data from a user/workspace after a 403/404; it clears the stale entries for that scope.
- Session freshness: `authKeys.me()` stale window is 30s with focus/reconnect revalidation and no polling; a transient revalidation failure keeps the cached session and surfaces a retryable error rather than signing out.

## 6. URL state, history, and navigation

- **Canvas selection:** `?node=<uuid>` drives inspector visibility. Selecting a node updates the search param; closing the inspector removes it. Missing/invalid nodes show a recoverable state.
- **Context space archived view:** `?includeArchived=true` so the view can be refreshed/deep-linked; maps to API `include_archived`.
- **Observatory filters:** prefer validated search params when they improve deep-linking/shareability; otherwise keep transient filters in component state. Never mirror server data into the URL.
- **No tab store:** the old `useInspectorStore.activeTab` is removed as navigation state. Dev diagnostics logs live in a non-persistent, dev-only store.
- **Route transitions and cancellation ownership:** TanStack Query owns query lifecycle cancellation via `AbortSignal` → service → Axios. The cancellation utility (`cancelPendingRequests`) is used only for non-Query/imperative requests, explicitly superseded non-Query operations, and the coordinator's reset; do not put `cancelKey`/`cancelPrevious` on Query calls. Navigation cancels only obsolete in-flight requests and preserves valid cached data for revisit; background requests continue only when explicitly flagged `background: true`.
- **Canvas navigation blocker:** while the canvas has dirty/unflushed/failed node positions, internal navigation is blocked/deferred until the autosave queue drains, or the user explicitly chooses "Discard changes and leave." Route-leave saving is best-effort and never treated as a persistence guarantee; browser close/reload gets a `beforeunload` warning where supported.
- **Mobile canvas baseline:** minimum supported mobile behavior is pan/zoom and node inspection (with an overlay inspector); full mobile editing scope is decided before Phase 4.
- **Scroll:** canvas routes never attach smooth scrolling. Standard pages may use a route-scoped Lenis hook only on long editorial/readable content and never under reduced motion.

## 7. Loading, error, and not-found ownership

| Condition | UI owner |
| --- | --- |
| Initial session probe / auth redirect | Route pending state (minimal, layout-stable) |
| Route entity fetch (workspace/space) | Route pending component or parent skeleton, not entire app blanking |
| Backend unreachable / 5xx / contract error | Route `errorComponent` with Retry; preserves current URL |
| Refresh 2xx malformed (`CONTRACT_ERROR`) or refresh network/5xx/429/timeout | Route/section error with Retry; session/cache preserved; no redirect or logout |
| Canvas position autosave failed | Visible failed status with Retry in canvas chrome; dirty state kept; navigation blocked until drained or explicit discard |
| Invalid UUID | Route not-found/invalid state; no request |
| Entity 403 | Access-denied state with link to `/workspaces`; no leaked cached details |
| Entity 404 | Not-found state; no leaked cached details |
| Child query failure (e.g., observatory summary) | Section-level error card with retry; rest of page remains usable |
| Unverified login 403 | Sign-in form error plus action to resend verification (verify/resend screen) |
| Unverified invite acceptance 403 | Message explaining email verification is required, with link to verification/resend flow |

## 8. Code splitting and prefetching

- Route components are lazy-loaded, with the canvas/React Flow route isolated in its own chunk.
- Observatories, agent detail, account pages, and dev diagnostics are separate lazy chunks.
- No global prefetch of all workspaces' nested data. Optional intent prefetch is limited to the clicked workspace/space shell if it does not multiply requests.
- Provider/router creation remains testable: tests mount `createMemoryHistory` with `createAppRouter`.

## 9. Verification requirements

Unit/component tests:

- UUID validation prevents fetch on invalid params.
- `requireAuth` redirects unauthenticated users with a safe redirect; `requireGuest` sends authenticated users onward; network failures render error, not a sign-in redirect.
- `resolveSession` with coordinator `anonymous` status skips probing; a probe-triggered definitive failure marks anonymous and delegates navigation to the guard; non-probe definitive failure navigates once with safe internal redirect.
- Malformed 2xx refresh (`CONTRACT_ERROR`) and transient refresh failures keep cached session and render retryable error, not a sign-in redirect.
- Open-redirect attempts are rejected.
- `?node=` selects/closes the inspector and survives reload.
- Workspace guard clears/does not render stale data on 403/404; private keys include `userId`/`workspaceId`.
- Canvas navigation blocker defers internal navigation while positions are dirty/in-flight/failed and allows leave on explicit discard; `beforeunload` warning registered when dirty.
- Autosave serialization: single in-flight per graph, client-side ID dedupe, dirty generations protect newer edits, matching `skipped_count` treated as already persisted (refetch only on actual reconciliation failure).
- Invitation acceptance handles both pasted token and `?token=`; token is never persisted/logged.

Playwright E2E:

- Deep-link reload works for workspace, context space canvas, agent detail, account page.
- Back/forward navigates between workspace/context-space/node selection.
- Invalid UUID and unauthorized workspace show not-found/access-denied without a blank screen.
- Login return-to honors a safe internal redirect and rejects external URLs.
- Canvas drag → reload restores positions; navigation with dirty positions is blocked until saved or explicitly discarded.

## 10. Decision status

### Adopted defaults (no further action unless challenged)

1. **UUID canonical routes:** `/workspaces/$workspaceId/context-spaces/$spaceId?node=<uuid>` with Zod-validated params; slugs are display-only. Slug lookup requires an approved backend change.
2. **Dev diagnostics retained dev-only:** `/dev/diagnostics` exists only when `import.meta.env.DEV`, never linked in production navigation; `/dev/style-guide` is removed in Phase 2 regardless.
3. **Email token acceptance:** `/verify-email`, `/reset-password`, and `/invitations/accept` all support pasted token + optional `?token=`. Backend `SMTPMailer` currently sends raw tokens only for all three flows; adding URLs requires a confirmed backend change.
4. **Canvas scope:** nodes-only graph with hierarchy (no fabricated edges); typed edges/constraints require an approved backend contract.
5. **Billing/usage omitted** until backend endpoints exist.
6. **Mobile canvas baseline:** pan/zoom and inspection; full editing scope decided before Phase 4.

### Remaining confirmations

1. **Hosted web proxy & backend config:** confirm production `app.referenzo.xyz` serves `/api/*` same-origin through a reverse proxy (relative `/api/v1`) and verify `CORS_ORIGINS`, `TRUST_PROXY`, `TRUSTED_PROXIES`, `COOKIE_SECURE=true`, host-only `COOKIE_DOMAIN`, and client IP forwarding before Phase 1 exit.
2. **Phase 1a — Desktop follow-up gate:** Wails WebView origin, `platform.ts` bridge existence, and cross-origin cookie/CSRF behavior must be verified after Phase 1 and before Phase 3; any desktop same-origin proxy/embedded serving change requires approval.
3. **Cross-tab auth sync:** decide whether Phase 1 includes cross-tab logout/account-switch sync or defers it.
4. **Storybook restoration + TypeScript 7:** `.storybook/` was deleted in `4cad10c`; decide whether to recreate it and test Storybook 11 with TS 7 before approving any conditional TS 6 side-by-side install.
5. **Mobile full-editing scope** before Phase 4 implementation.
