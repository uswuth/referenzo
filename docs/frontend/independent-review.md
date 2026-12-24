# Independent Phase 0 Review — Referenzo Frontend

**Reviewer role:** Senior Frontend Architect & Independent Code Reviewer
**Date:** 2026-12-24
**Branch:** `feat/frontend` (created from `main` at `0da4c03`)
**Scope reviewed:** All 8 documents under `docs/frontend/`, verified against `apps/frontend/`, `apps/desktop/`, `backend/`, and `shared/api-contracts/api.ts`.
**Code changes made during review:** None. Only this report was created.

---

## 1. Executive Verdict

### **APPROVED WITH CONDITIONS**

The **target architecture** proposed in the revised Phase 0 documentation is sound, coherent, and suitable for a production-grade application:

- Separating `services/http/*` from app state via an injected `app/auth/session-coordinator.ts` is the right boundary.
- Narrowing definitive auth failure to refresh HTTP 401 and retry-after-success 401 while keeping sessions alive on `CONTRACT_ERROR` / network / 5xx / 429 is correct.
- Scoping private TanStack Query keys by `userId` (and `workspaceId` beneath it) plus `queryClient.clear()` on identity transitions is strong defense in depth.
- Serialized single-in-flight `PATCH .../nodes/positions` with per-node dirty generations, navigation blocking, and `beforeunload` warning addresses real data-loss risks.
- Nodes-only React Flow canvas with viewport culling, zero-radius density-free tokens, and omitting unsupported backend features keeps the plan honest.

However, **the documentation contains factual inaccuracies and unverified baseline claims** that would cause Phase 1 failures or broken UX if followed literally. Most importantly:

1. `apps/frontend/.storybook/` **does not exist** (deleted in commit `4cad10c`). Because `vitest.config.ts` still references it, **`pnpm exec vitest run --project unit` currently exits 1** (`MainFileMissingError`), contradicting the documented "5 files / 18 tests passed, exit 0".
2. **`pnpm exec vp lint` exits 1** (2 errors, 11 warnings), contradicting the documented "Exit 0".
3. **`healthSchema` guidance is backwards**: `src/lib/api.ts` already matches the Go backend (`backend/internal/modules/health/model_health.go`). `shared/api-contracts/api.ts` is the stale file. Following `api-integration.md` §4 would break `GET /health` with `CONTRACT_ERROR`.
4. **All three SMTP email templates send raw tokens only** (`SendVerificationEmail`, `SendPasswordResetEmail`, and `SendWorkspaceInvitation` in `backend/internal/platform/mailer/mailer.go`), not URLs. The docs only flagged invitations.
5. **Production reverse-proxy backend requirements are missing** from the hosted-web checklist (`CORS_ORIGINS` is required even same-origin by `Config.Validate()`, and `TRUST_PROXY`/`TRUSTED_PROXIES` are required so rate limits do not collapse across all users onto the proxy IP).

Phase 1 may begin **only after the blocking conditions in §12 and §13 are acknowledged/resolved**.

---

## 2. Repository Facts Independently Verified

| Claim / area | Verified status | Evidence |
| --- | --- | --- |
| 65 REST endpoints under `/api/v1` | **Verified (exact)** | Counted across router files: health (1) + auth (12) + sessions (3) + profiles (6) + geography (6) + workspaces (6) + catalog (2) + agents (9) + observatory (3) + context spaces (5) + nodes (12) = **65**. |
| `apps/frontend/src/App.tsx` line count & monolith | **Verified** | 273 lines; uses `["me"]` with `staleTime: Number.POSITIVE_INFINITY`, `retry: false`, tab state in `useInspectorStore`, manual `pushState` only for `/dev/style-guide`. |
| `apps/frontend/src/lib/api.ts` line count | **Verified** | 540 lines; Axios + Zod envelopes, CSRF header from `rfz_csrf`, cancellation map, key-based redaction, logs to `useInspectorStore`. |
| `apps/frontend/src/styles/tokens.css` line count | **Verified** | 301 lines. |
| `apps/frontend/src/index.css` line count | **Verified** | 267 lines. |
| `apps/frontend/src/App.css` line count & unused | **Verified** | 182 lines; no import matches found under `apps/frontend/src`. |
| `apps/frontend/src/features/profiles/ProfilePage.tsx` | **Verified** | 496 lines. |
| `apps/frontend/src/components/ui/` count | **Verified** | 20 `.tsx` files (19 primitives + `searchable-combobox.tsx`). |
| `apps/frontend/src/components/ui/components.json` | **Verified** | `style: "base-mira"`, `baseColor: "slate"`, `css: "src/index.css"`. |
| `apps/frontend/package.json` dependencies | **Verified** | Matches versions listed in `phase-0-audit.md` §2.1; `@tanstack/react-router`, `@xyflow/react`, RTL, `jsdom`, `@playwright/test` are not installed. |
| `apps/frontend` TypeScript check | **Verified (Exit 0)** | `pnpm exec tsc -b --pretty false` exited **0**. |
| `apps/frontend` unit tests | **CONTRADICTED (Exit 1)** | `pnpm exec vitest run --project unit` failed with `SB_CORE-SERVER_0006 (MainFileMissingError)` because `.storybook/` was deleted in commit `4cad10c`. |
| `apps/frontend` lint check | **CONTRADICTED (Exit 1)** | `pnpm exec vp lint` exited **1** with 2 errors and 11 warnings. |
| `apps/frontend/.storybook` directory | **CONTRADICTED (Missing)** | `Test-Path apps/frontend/.storybook` returned `False`. Deleted in commit `4cad10c`. |
| `apps/frontend/src/assets/mcp-agents/catalog/*.svg` | **Minor mismatch** | Actual count is **39** SVGs (docs state 40). |
| `apps/desktop/` Wails v3 integration | **Verified** | `apps/desktop/main.go` serves `../frontend/dist` via `application.AssetFileServerFS`; `app_service.go` returns `apiBaseUrl: "http://" + cfg.Address() + "/api/v1"`; window title is `"Referenzo — Dev Validation Console"`; no `window.__referenzoDesktop` bridge is defined. |
| `backend/internal/modules/contextspaces` | **Verified** | Contains only `spaces/` and `nodes/`; no edges/constraints/relationships routes. |
| `BulkUpdatePositions` behavior | **Verified (with nuance)** | `backend/internal/modules/contextspaces/nodes/repository_nodes.go`: accepts 1–500 items, returns `{updated_count, skipped_count}`, skips unchanged position/size, returns `ErrCrossGraphNode` if any ID is missing from graph. Deduplicates IDs via `byID[id] = item`. Does not lock graph or bump `graph_version`. |
| Auth cookies (`rfz_session`, `rfz_refresh`, `rfz_csrf`) | **Verified** | `backend/internal/modules/auth/controller_auth.go`: HttpOnly session (`/`), HttpOnly refresh (`/api/v1/auth`), readable CSRF (`/`). |
| CSRF validation | **Verified** | `backend/internal/middleware/auth.go`: constant-time comparison on `X-CSRF-Token` for `POST/PUT/PATCH/DELETE` cookie-authenticated requests; missing/mismatched returns 403. |
| Markdown relative links in `docs/frontend/*.md` | **Verified (0 broken)** | Regex check across all 8 files found `BROKEN_LINKS: 0`. |

---

## 3. Incorrect or Unsupported Claims in Existing Documentation

### Finding 1 — Deleted `.storybook/` directory reported as "working infrastructure"
- **Severity:** High
- **Exact files/sections:**
  - `docs/frontend/phase-0-audit.md` §0, §4, §7, §8.3
  - `docs/frontend/design-system.md` §9, §10
  - `docs/frontend/implementation-status.md` §2
- **Actual evidence:** Commit `4cad10c Delete apps/frontend/.storybook directory` removed `apps/frontend/.storybook/`. `Test-Path apps/frontend/.storybook` returns `False`. `apps/frontend/vitest.config.ts:26` still passes `configDir: path.join(__dirname, ".storybook")` to `storybookTest(...)`.
- **Why it matters:** Both `pnpm storybook` / `pnpm build-storybook` and `pnpm exec vitest run --project unit` fail immediately. Phase 1 cannot "preserve" or "edit `.storybook/preview.tsx`" — it must either recreate `.storybook/` intentionally or decouple the `storybook` project from `vitest.config.ts` so unit tests can run.
- **Recommended correction:** Update all docs to state that `.storybook/` was deleted in `4cad10c`, decide explicitly whether to recreate `.storybook/` in Phase 1/2 (without density), and fix `vitest.config.ts` so the `unit` project runs independently.
- **Blocks Phase 1:** **Yes** (unit tests cannot run as documented until resolved).

### Finding 2 — Baseline `vitest` and `vp lint` exit codes inaccurately recorded
- **Severity:** High
- **Exact files/sections:**
  - `docs/frontend/phase-0-audit.md` §0 ("Baseline verification")
  - `docs/frontend/implementation-status.md` §2 ("Baseline quality evidence")
- **Actual evidence:**
  - `pnpm exec vitest run --project unit` → **Exit 1** (`MainFileMissingError: No configuration files have been found in your configDir: C:/VScode/referenzo/apps/frontend/.storybook`).
  - `pnpm exec vp lint` → **Exit 1**, 2 errors (`vite-plus/prefer-vite-plus-imports` in `vitest.config.ts:5-6`), 11 warnings (including `useDebouncedValue.ts:28,31`, `ObservatoryPage.tsx:76`, `ObservatoryConnectionSection.tsx:29-30`, `ProfilePage.tsx:113`, `switch.stories.tsx:48`, and `useObservatoryStream.ts`).
- **Why it matters:** Phase 0 baseline evidence must reflect actual command outputs so Phase 1 regressions and fixes are measurable.
- **Recommended correction:** Record the real baseline exit codes and exact warning count (11 warnings, 2 errors).
- **Blocks Phase 1:** **Yes** (prerequisite for accurate Phase 1 exit verification).

### Finding 3 — `healthSchema` guidance contradicts the actual Go backend
- **Severity:** High
- **Exact files/sections:**
  - `docs/frontend/phase-0-audit.md` §1.2
  - `docs/frontend/api-integration.md` §3, §4
- **Actual evidence:**
  - `backend/internal/modules/health/model_health.go` defines `HealthResponse` with exactly 5 fields: `status`, `app_name`, `version`, `database`, `timestamp`.
  - `apps/frontend/src/lib/api.ts:26-32` defines `healthSchema` with those exact 5 fields.
  - `shared/api-contracts/api.ts:23-34` is **stale** (adds `environment`, `go_version`, `platform`, `goroutines`, `uptime_seconds`, plus unused `userSchema`, `recordSchema`, `taskSchema`).
- **Why it matters:** Instructing Phase 1 to "align" `healthSchema` to `shared/api-contracts/api.ts` will cause Zod validation to throw `CONTRACT_ERROR` on every `GET /health` call.
- **Recommended correction:** Reverse the finding: `src/lib/api.ts` is accurate; `shared/api-contracts/api.ts` is stale and should not be used as a schema source.
- **Blocks Phase 1:** **Yes** (if followed blindly, breaks `/health`).

### Finding 4 — Verification and password-reset emails send raw tokens, not URLs
- **Severity:** High
- **Exact files/sections:**
  - `docs/frontend/phase-0-audit.md` §6.1
  - `docs/frontend/authentication.md` §6
  - `docs/frontend/routing.md` §4
- **Actual evidence:** `backend/internal/platform/mailer/mailer.go`:
  - `SendVerificationEmail` (line 42): `"Verify your Referenzo email address using this token:\n\n%s\n\nThis token expires in 24 hours."`
  - `SendPasswordResetEmail` (line 47): `"Reset your Referenzo password using this token:\n\n%s\n\nThis token expires in 1 hour."`
  - `SendWorkspaceInvitation` (line 52): `"You have been invited to join the Referenzo workspace %q.\n\nAccept token:\n%s\n\nThis invitation expires in 72 hours."`
- **Why it matters:** Docs claim verification and reset tokens "arrive in the URL" and only warn about raw tokens for invitations. In reality, `/verify-email` and `/reset-password` must **also** accept a pasted token (or require an approved backend mailer change before shipping URL-based email flows).
- **Recommended correction:** Update all three docs so `/verify-email`, `/reset-password`, and `/invitations/accept` all support pasted token + optional `?token=`, and note that all three SMTP templates currently emit raw tokens only.
- **Blocks Phase 1:** **Yes** (Phase 1 includes `/verify-email` and `/reset-password` UX).

### Finding 5 — Minor catalog SVG count mismatch
- **Severity:** Low
- **Exact files/sections:** `docs/frontend/phase-0-audit.md` §1.3, §4; `docs/frontend/architecture.md` §3
- **Actual evidence:** `Get-ChildItem apps/frontend/src/assets/mcp-agents/catalog/*.svg` returns **39** files (not 40).
- **Why it matters:** Minor accuracy defect.
- **Recommended correction:** Change "40 SVGs" to "39 SVGs".
- **Blocks Phase 1:** No.

### Finding 6 — `POST /auth/refresh` does not clear cookies when refresh cookie is missing
- **Severity:** Low
- **Exact files/sections:** `docs/frontend/phase-0-audit.md` §6.1; `docs/frontend/authentication.md` §1
- **Actual evidence:** `backend/internal/modules/auth/controller_auth.go:55-68` returns 401 immediately when `rfz_refresh` is empty without calling `ctrl.clearAuthCookies(c)`. It only calls `clearAuthCookies` when `ctrl.Service.Refresh` returns an error.
- **Why it matters:** Stale `rfz_session`/`rfz_csrf` cookies may remain if only `rfz_refresh` is missing/expired. Client-side coordinator cleanup handles UI/cache reset, so the user still sees signed-out state, though backend cookie hygiene is slightly inaccurate in the docs.
- **Recommended correction:** Document this accurately; no frontend blocker.
- **Blocks Phase 1:** No.

---

## 4. Architecture Review

1. **TanStack Router (code-based) & route-level guards:** Appropriate choice. Explicitly keeps router context (`{ queryClient }`), guards, and code splitting auditable without plugin magic. Replacing `useInspectorStore.activeTab` and manual `pushState` fixes real deep-linking and back/forward defects.
2. **TanStack Query ownership:** Clear and idiomatic. Keeping `authKeys.me()` as the single session discovery entry with a 30s stale window and focus/reconnect revalidation avoids both `Infinity` staleness and wasteful polling.
3. **Zustand restrictions:** Properly scoped to device-level appearance (`theme`, `transparency`, `reducedMotion`), with canvas ephemeral state kept instance-local or reset per graph/session.
4. **HTTP / API boundaries:** Clean split (`services/http/*` → `services/api/*` → feature hooks → components). Ensuring `services/http/*` never imports Query/Zustand/router/SSE is a strong structural invariant; enforce it with a unit/lint check in Phase 1.
5. **Cancellation ownership:** Delegating Query lifecycle cancellation exclusively to TanStack Query's `AbortSignal` and reserving `cancellation.ts` for non-Query imperative calls and session reset eliminates double-cancellation bugs.
6. **Legacy `api.logout` side-effect bug (worth noting):** `apps/frontend/src/lib/api.ts:435-440` calls `cancelPendingRequests()` and `useInspectorStore.getState().clearLogs()` **before** awaiting `POST /auth/logout`. If logout fails with a network/5xx error, it has already aborted unrelated requests and wiped logs. The new coordinator-owned flow (cleanup only on success or 401) correctly fixes this.
7. **Legacy `useObservatoryStream.ts` defects (must fix in Phase 5, not just relocate):**
   - Lines 107–110: `if (seenIdsRef.current.size > 1000) { seenIdsRef.current.clear(); seenIdsRef.current.add(dedupId); }` wipes the entire dedupe set at 1,001 events instead of FIFO/LRU eviction, enabling duplicate events on reconnect.
   - Lines 131–137: `source.onerror` unconditionally schedules a 3-second reconnect forever — even on 401/unauthenticated or persistent 403/404.
   - Docs say "preserve `useObservatoryStream` behavior", which could unintentionally preserve these two defects unless explicitly noted.
8. **Design-system & shadcn separation:** Treating shadcn as accessible mechanics only with Referenzo semantic tokens and zero-radius geometry is sound. Note that `apps/frontend/src/hooks/useSmoothScroll.ts` currently mounts a global Lenis loop from `App.tsx`; moving it to route-scoped usage away from the canvas is essential.
9. **Vite+ tooling:** `vp lint` enforces `vite-plus/prefer-vite-plus-imports`, so Phase 1 must update `vitest.config.ts` imports alongside fixing the missing `.storybook/` reference.

---

## 5. Authentication & Security Review

- **Cookie model & CSRF:** Verified against `backend/internal/modules/auth/controller_auth.go` and `backend/internal/middleware/auth.go`. `withCredentials: true`, reading `rfz_csrf` per request, and attaching `X-CSRF-Token` on `POST/PUT/PATCH/DELETE` matches the backend contract.
- **Refresh-on-401 state machine:** Properly excludes `/auth/*`, uses single-flight `refreshPromise`, retries at most once, re-reads `rfz_csrf` before retrying state-changing requests, and treats only refresh HTTP 401 / retry 401 as definitive auth failure.
- **`CONTRACT_ERROR` & transient failures:** Malformed 2xx refresh responses and network/timeout/429/5xx failures do **not** destroy the session or redirect. Sound.
- **Session coordinator & probe separation:** `isSessionProbe: true` prevents the coordinator from double-navigating while `beforeLoad` handles redirect/allow. Good design.
- **Identity mismatch:** Checking `refresh.user_id` against the cached user and triggering full reset before rendering new data prevents subtle cross-account mixing.
- **One-time MCP secrets:** Disabling response logging (`logResponse: false`) for create/rotate agent endpoints in addition to key-based redaction is the right defense in depth.
- **Gap — Cross-tab session transitions (Medium):** The docs do not specify cross-tab logout/login coordination (e.g., `BroadcastChannel` or storage-event signal). If a user logs out in Tab B or switches accounts in Tab B, Tab A remains visually authenticated with the old user's cache until focus after the 30s stale window or the next 401. Document whether cross-tab sync is in scope for Phase 1 or explicitly deferred.
- **Gap — `refresh` endpoint rate limiting (Medium):** `backend/internal/modules/auth/router_auth.go:10` applies `rateLimit` (default 20 req/min per IP) to `POST /auth/refresh`. Without `TRUST_PROXY=true` and `TRUSTED_PROXIES` behind the production reverse proxy, legitimate refreshes from different users can trigger 429s. See §9.
- **Security check — `api.ts` `logout` / `deactivate`:** Ensure the coordinator cancels in-flight requests and resets state only **after** success or 401, not before the request leaves (fixing the legacy `api.ts:435` bug).

---

## 6. API Integration Review

- **Envelope contract:** Verified in `backend/internal/shared/response.go` and controllers (`{success: true, data, request_id}` / `{success: false, error: {code, message, details, retryable}, request_id}`).
- **`GET /health`:** See Finding 3 — `src/lib/api.ts` is correct; `shared/api-contracts/api.ts` is stale.
- **Raw SVG endpoint:** `GET /agent-catalog/:slug/icon` exception is properly documented.
- **No duplicate DTOs:** Consolidating `observatoryApi.ts` schemas into `services/api/*` eliminates current drift (`workspaceSummarySchema` making required `WorkspaceDTO` fields optional).
- **`BulkUpdatePositions` contract:**
  - `model_nodes.go:123`: `validate:"required,min=1,max=500,dive"`, `PositionItem.ID` validated as `uuid`.
  - `repository_nodes.go:397-460`: deduplicates IDs with `byID[id] = item` before querying and counting `updated` / `skipped`.
  - Docs must clarify that the client should **deduplicate node IDs before submitting** so the sanity check `updated_count + skipped_count === submittedUniqueCount` does not falsely fail on duplicates.
  - Also note `BulkUpdatePositions` does not acquire `lockGraphTx` or bump `graph_version`, so `graph_version` cannot be used as a freshness signal for position-only updates.

---

## 7. State Management & Cache Isolation Review

- **Single source of truth:** Good separation across TanStack Query, TanStack Router URL state, RHF, Zustand (appearance only), and plain-module session coordinator.
- **`userId`-scoped private keys:** Strong pattern. Nesting `workspaceKeys.scope(userId, workspaceId)` beneath `userKeys.all(userId)` makes targeted cleanup on 403/404 clean and safe.
- **Late response safety:** Combining `queryClient.cancelQueries()`, `AbortSignal` forwarding, and coordinator reset generation prevents post-logout cache repopulation.
- **Unverified edge case — `queryClient.setQueryData` from non-Query callbacks:** Phase 1 should ensure any imperative helper (e.g., login seeding, SSE invalidation) checks the coordinator's reset generation before writing to Query cache.

---

## 8. Canvas Autosave & Performance Review

- **Strengths:** Immediate local drag updates, 350–500ms debounce after drag stop, serialized one-in-flight `PATCH` per graph, ≤500 nodes/chunk, per-node dirty generations, failed saves remain dirty with retry, internal navigation blocker + `beforeunload`, visible pending/saved/failed status.
- **Issue — Potential N+1 refetch storm on `skipped_count > 0` (High):**
  - **Exact file/section:** `docs/frontend/state-management.md` §6.2
  - **Evidence:** There is **no** batch `GET /nodes?ids=...` endpoint in `backend/internal/modules/contextspaces/nodes/router_nodes.go`. The doc suggests *"per-node `GET` bounded by concurrency or the list pages covering those IDs"*.
  - **Why it matters:** If a 500-node drag chunk returns `skipped_count: 1`, per-node `GET`s could trigger up to **500 HTTP requests** (an N+1 storm) just to find 1 unchanged node.
  - **Recommended correction:** Make refetching affected list pages (`limit=500`, `offset=...`) the **primary** strategy for `skipped_count > 0` (or keep a small threshold like ≤5 nodes for per-node `GET`s), and document the request cap explicitly.
- **Issue — Duplicate IDs in bulk sanity check (Medium):**
  - **Exact file/section:** `docs/frontend/state-management.md` §6.2
  - **Evidence:** `repository_nodes.go:398-408` deduplicates IDs in `byID`, so `updated_count + skipped_count` equals unique IDs, not raw array length.
  - **Recommended correction:** Deduplicate per chunk before sending and assert against `chunkUniqueCount`.
- **Large-graph performance:** Viewport culling (`onlyRenderVisibleElements` or equivalent), memoized `nodeTypes`, and progressive `limit=500` loading with a generated large-graph fixture measurement in Phase 4 is the right plan.

---

## 9. Deployment & Desktop Compatibility Review

### Hosted web (`app.referenzo.xyz` with same-origin `/api`)
- Relative `/api/v1`, `withCredentials: true`, `COOKIE_SECURE=true`, `SameSite=Lax`, and `rfz_refresh` scoped to `/api/v1/auth` are **compatible** with a same-origin `/api` reverse proxy.
- **Missing backend production config requirements (High):**
  - **Evidence:** `backend/internal/platform/config/config.go:82-116` (`Config.Validate()`).
  - `CORS_ORIGINS` **must** be explicitly set (non-empty, no `*`) outside dev/test even when hosted same-origin, or backend startup fails validation.
  - `TRUST_PROXY=true` and `TRUSTED_PROXIES` (explicit IPs/CIDRs, no `0.0.0.0/0`) are required behind a reverse proxy so auth rate limits (including `/auth/refresh` at 20 req/min default) and session IPs identify real clients rather than the proxy.
  - Confirm `COOKIE_DOMAIN` is left empty (host-only cookie) for single-host `app.referenzo.xyz` unless subdomain sharing is explicitly intended.

### Desktop (Wails v3)
- **Correctly deferred as Phase 1a gate.**
- Confirmed from `apps/desktop/main.go` and `apps/desktop/app_service.go`: Wails serves `../frontend/dist` from its own WebView asset handler while the embedded backend runs on `http://<addr>/api/v1` (cross-origin), and `window.__referenzoDesktop.GetAppInfo` expected by `src/lib/platform.ts` does not exist.
- Desktop cookie/CSRF behavior remains **Unverified** until Phase 1a.

---

## 10. Cross-Document Consistency Review

- **Relative Markdown links:** Verified programmatically across all 8 files in `docs/frontend/` — **0 broken links**.
- **Consistent across all docs:** Route tree (UUID canonical), `session-coordinator.ts` boundary, refresh 401-only definitive failure, `CONTRACT_ERROR` / transient retention, 30s `me` freshness, `userId`-scoped query keys, cancellation ownership, nodes-only canvas, density removal, billing omission, dev-only `/dev/diagnostics`.
- **Inconsistencies / gaps found:**
  1. `.storybook/` existence and baseline `vitest` / `vp lint` exit codes disagree with the actual repository state across `phase-0-audit.md`, `design-system.md`, and `implementation-status.md`.
  2. `healthSchema` direction is wrong in both `phase-0-audit.md` and `api-integration.md`.
  3. Raw-token email limitation is documented only for invitations, omitting `SendVerificationEmail` and `SendPasswordResetEmail` in `phase-0-audit.md`, `authentication.md`, and `routing.md`.
  4. `phase-0-audit.md` and `architecture.md` state 40 catalog SVGs (actual: 39).
  5. `routing.md` §10 refers to the desktop follow-up gate without using the "Phase 1a" label used in `phase-0-audit.md` and `implementation-status.md` (minor).

---

## 11. Missing Tests & Acceptance Criteria

Add the following to the Phase 1 / Phase 4 / Phase 5 test plans:

1. **Phase 1 — `vitest.config.ts` isolation:** `unit` project passes independently even when `.storybook/` is absent (or `.storybook/` is recreated and verified).
2. **Phase 1 — `services/http/*` import boundary test:** Static check verifying no imports of `@tanstack/react-query`, `zustand`, `@tanstack/react-router`, or SSE modules.
3. **Phase 1 — Logout network-failure regression:** Ensure unrelated in-flight requests and dev logs are **not** cleared before `POST /auth/logout` succeeds (guards against legacy `api.ts:435` bug).
4. **Phase 1 — Verify/reset raw-token input tests:** Both pasted token and `?token=` query param work on `/verify-email` and `/reset-password`, matching `mailer.go`.
5. **Phase 1 — Cross-tab policy test (if in scope) or explicit deferral note.**
6. **Phase 4 — `BulkUpdatePositions` duplicate-ID dedupe & list-page refetch cap test:** Verify `skipped_count > 0` does not fire 500 per-node `GET`s.
7. **Phase 5 — `useObservatoryStream` dedupe eviction & auth-failure stop:** Verify FIFO/LRU eviction at >1000 events (no full clear) and bounded backoff / stop on definitive auth failure.

---

## 12. Prioritized Blockers & Recommendations

| Priority | Severity | Finding | Blocks Phase 1? | Action |
| --- | --- | --- | --- | --- |
| 1 | **High** | Deleted `.storybook/` breaks `vitest run --project unit` (exit 1) | **Yes** | Fix `vitest.config.ts` (decouple or recreate `.storybook/`) and update baseline docs. |
| 2 | **High** | Baseline `vp lint` exit 1 (2 errors, 11 warnings) misreported as exit 0 | **Yes** | Record accurate baseline; fix `vitest.config.ts` lint errors in Phase 1. |
| 3 | **High** | `healthSchema` alignment instruction points to stale `shared/api-contracts/api.ts` | **Yes** | Keep 5-field `healthSchema` matching Go `HealthResponse`. |
| 4 | **High** | `SendVerificationEmail` & `SendPasswordResetEmail` send raw tokens only | **Yes** | Support pasted token + `?token=` on all 3 email-token routes (or approve backend mailer update). |
| 5 | **High** | Hosted-web checklist omits `CORS_ORIGINS`, `TRUST_PROXY`/`TRUSTED_PROXIES`, `COOKIE_DOMAIN` | **Yes (for Phase 1 exit)** | Verify production backend env matches `Config.Validate()` and proxy IP forwarding. |
| 6 | **High** | `skipped_count > 0` per-node `GET` risks N+1 storm | No (Phase 4) | Default to refetching list pages (`limit=500`) instead of per-node `GET`s. |
| 7 | **Medium** | `useObservatoryStream` wipes dedupe Set & loops forever on 401 | No (Phase 5) | Fix FIFO/LRU eviction and auth-stop when migrating hook in Phase 5. |
| 8 | **Medium** | No cross-tab logout/account-switch policy | No | Decide explicit BroadcastChannel/storage-event sync vs. 30s focus-revalidation acceptance. |
| 9 | **Medium** | `BulkUpdatePositions` ID dedupe + no `graph_version` bump | No (Phase 4) | Deduplicate IDs before submitting; assert against unique count. |
| 10 | **Low** | 39 vs 40 catalog SVGs; `Refresh()` missing-cookie clear behavior; Phase 1a label | No | Correct in next doc touch. |

---

## 13. Final Phase 1 Approval Decision

### **APPROVED WITH CONDITIONS**

Phase 1 may begin once the following **prerequisites** are accepted:

1. **Unblock unit tests & record true baseline:** Fix the broken `.storybook` reference in `vitest.config.ts` (either recreate `.storybook/` cleanly or decouple it from the `unit` project) and acknowledge that actual baseline is `tsc -b` exit 0, `vitest run --project unit` exit 1 (until fixed), `vp lint` exit 1 (2 errors, 11 warnings).
2. **Keep the real `healthSchema`:** Do **not** expand `healthSchema` to match stale `shared/api-contracts/api.ts`; keep the 5 fields matching `backend/internal/modules/health/model_health.go`.
3. **Support pasted tokens on `/verify-email` and `/reset-password`:** Do not assume backend emails contain clickable URLs unless a backend mailer change is explicitly approved.
4. **Verify production reverse-proxy backend config before Phase 1 exit:** Confirm `CORS_ORIGINS`, `TRUST_PROXY`, `TRUSTED_PROXIES`, `COOKIE_SECURE=true`, and host-only `COOKIE_DOMAIN` against `backend/internal/platform/config/config.go`.
5. **Fix legacy `api.logout` premature cleanup** when replacing with `session-coordinator.ts`.

Phase 1 is **not** required to re-architect any part of the target design. The core Phase 0 architecture is sound.

---

## Addendum — Final Architecture Corrections (2026-12-24)

The original findings above are preserved as historical review evidence. Subsequent final architecture corrections were applied across the other 8 documents in `docs/frontend/` to align them with repository source code:

1. **Runtime target consistency:** `architecture.md` and `phase-0-audit.md` no longer describe the app as `local-runtime-first` (Go/SQLite). Phase 1 is explicitly **hosted-web-first** (`https://app.referenzo.xyz`, same-origin `/api`, relative `/api/v1`, PostgreSQL prod); Wails desktop is a separate future target verified in **Phase 1a**.
2. **`BulkUpdatePositions` semantics:** Per `repository_nodes.go`, `skipped_count` means unchanged position/size values (not failed updates); invalid/cross-graph IDs error. Docs now treat matching `skipped_count` as already persisted and refetch **only** on actual reconciliation failures, while noting backend `lockGraphTx` / `RowsAffected` / concurrent archive-delete risks require separate approval.
3. **In-flight mutation protection:** Docs explicitly distinguish Query cancellation, HTTP request cancellation, mutation network cancellation (`queryClient.clear()` / clearing `MutationCache` does not cancel running HTTP mutations), and generation-guarded mutation callbacks.
4. **MCP one-time secret lifecycle:** Added explicit 6-step lifecycle including resetting/removing the mutation result from `MutationCache` and adding `MutationCache` retention tests.
5. **Email token sequence & `Referrer-Policy`:** Optional `?token=` flows specify immediate URL replacement, no logging/persistence, and `Referrer-Policy: no-referrer` on auth/token-bearing pages.
6. **Cross-tab session sync:** Recommended for Phase 1 via `BroadcastChannel` (with fallback) broadcasting identity transitions only (no tokens/credentials) with loop guards and two-tab tests.
7. **Reverse-proxy config validation accuracy:** Distinguished mandatory `Config.Validate()` rules (`COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS`, `TRUSTED_PROXIES` when `TRUST_PROXY=true`) from recommended operational config (`TRUST_PROXY=true`, host-only `COOKIE_DOMAIN`).
8. **Storybook & Vitest baseline:** Kept exact factual baseline (`.storybook/` absent, `vitest run --project unit` exit 1, `vp lint` exit 1 with 2 errors and 11 warnings) with restore-vs-remove as an explicit Phase 1/2 decision.

---

## Addendum — Storybook Removal Decision (2026-12-24)

The project owner has decided to **remove Storybook entirely** from Referenzo (no `.storybook/`, dependencies, stories, or replacement component-docs platform). Phase 1 removes the broken `storybook` project from `vitest.config.ts` and cleans up Storybook dependencies/scripts/stories. Component QA uses Vitest + React Testing Library + Playwright + visual inspection in the actual running application. Original findings above remain preserved as historical evidence.
