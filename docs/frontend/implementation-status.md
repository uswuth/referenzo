# Implementation Status

**Last updated:** 2026-12-24 (revised after Phase 0 review)
**Current phase:** Phase 0 — audit and plan **revised and awaiting approval**. Phase 1 has **not** started.
**Repository changes so far:** documentation only under `docs/frontend/`. No `apps/frontend` source, backend, dependency, or configuration file was changed for Phase 0.

## 1. Phase ledger

| Phase | Scope | Status | Exit criteria |
| --- | --- | --- | --- |
| **0** | Audit current frontend, dependencies, backend coverage, auth integration; deliver replacement plan; revise for review corrections | **Revised, awaiting approval** | All Phase 0 docs incorporate review corrections; adopted defaults and remaining confirmations recorded; no code changes |
| **1** | Foundation: hosted-web target (`https://app.referenzo.xyz`, same-origin `/api`, Go backend, PostgreSQL prod), TanStack Router, providers, runtime config, coordinator-owned auth boundary, cross-tab sync, refresh/cancellation hardening, typed services, Vitest/lint baseline fixes | **Not started** | See §1.1 Phase 1 acceptance criteria |
| **1a (desktop gate)** | Follow-up Wails verification gate after Phase 1 and before Phase 3 | **Not started** | Separate runtime target: Wails WebView origin, `platform.ts` bridge existence, and cross-origin cookie/CSRF behavior verified or documented unverified; any desktop proxy/embedded-serving change approved before implementation. May run alongside Phase 2 |
| **2** | Design system reset: grayscale semantic tokens, zero-radius standard, clamped type, remove Mira/Lyra density, restyle shadcn primitives, Storybook preview | Not started | New token files active; all density references/attributes/store fields/stories removed; appearance store has only theme/transparency/reducedMotion; Storybook builds with stories under tested TS 7 compatibility; visual/a11y checks pass; grep gate clean |
| **3** | App shell pages, workspaces list/create/overview/members/invite/accept, context spaces list/create/edit/archive, dev-only diagnostics retained | Not started | Users can operate real workspace and context-space endpoints; invitation acceptance handles pasted token + `?token=`; deep links and empty/error/403/404 states tested; old Overview/Inspector removed from product paths; `/dev/diagnostics` registered only under `import.meta.env.DEV` |
| **4** | Canvas editor core with `@xyflow/react`: full-viewport nodes-only graph, custom node types, floating docks/inspector, selection URL, serialized bulk position autosave, large-graph culling | Not started | Create/edit/move/archive/restore/delete nodes with cascade semantics; drag positions persist through reload with one in-flight PATCH per graph, client-side dedupe, dirty generations, matching `skipped_count` treated as already persisted (refetch only on reconciliation failure), navigation blocker; large graph culling measured with generated fixture; no edges fabricated; Lenis absent from canvas; RTL + Playwright canvas flow passes |
| **5** | Agent registry/catalog/lifecycle, one-time secrets (incl. `MutationCache` reset/cleanup), permissions, Observatory with preserved SSE helpers | Not started | All agent endpoints covered; secret shown once, extracted to transient state, MutationCache entry reset/removed, never cached/persisted/logged (verified by test); Observatory live stream fixes legacy dedupe-set full clear (FIFO/LRU eviction) and unconditional auth/authz reconnect loop; filters, reconnect, and cleanup work; preserved helper tests pass |
| **6** | Account/profile/address, security/email change/deactivate/delete, sessions & devices, appearance settings without density | Not started | Real profile/address/session/auth-account endpoints wired; destructive confirms; unsupported password-change/billing not fabricated; new appearance UI works |
| **7** | Hardening: full E2E, accessibility, performance, responsive, error boundaries, cleanup, docs, desktop smoke after gate | Not started | Full quality gates pass (`tsc`, lint, unit/component, Storybook, E2E, `vp build`, desktop load after gate); legacy code/dependencies removed; release candidate |
| **8** | Public website (`referenzo.xyz`) + launch | Deferred | Separate host-aware strategy approved; public experience built with route-scoped motion; app regression suite passes; release approved |

Each phase must follow the reporting protocol in §5. A phase is never marked complete for UI-only work when backend integration or behavior is unverified.

### 1.1 Phase 1 acceptance criteria (explicit)

**Scope:** hosted web first. Production target is `app.referenzo.xyz` with same-origin `/api` reverse proxy and relative `/api/v1`; dev keeps the Vite `/api` → `127.0.0.1:8080` proxy. Desktop Wails behavior is **not** a Phase 1 gate (see Phase 1a).

1. **Dependencies/tooling & test baseline:** approved additions installed without upgrading existing packages (`@tanstack/react-router`, `@xyflow/react`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, `@playwright/test`). Fix the broken `.storybook` reference in `vitest.config.ts` so the `unit` project runs independently. Resolve the 2 `vp lint` errors (`vitest.config.ts:5-6`) and record remaining warnings accurately. Verify Storybook separately if retained (do not install side-by-side TS 6 speculatively).
2. **Router shell & health contract:** `App.tsx` monolith replaced by code-based TanStack Router tree, `app/providers.tsx`, `app/query-client.ts`, layouts, route guards; `App.css` and proven-unused starter assets removed only after checks pass; deep links/back/forward work. Keep the 5-field `healthSchema` matching `backend/internal/modules/health/model_health.go` (do **not** copy stale `shared/api-contracts/api.ts`).
3. **Runtime config:** one centralized `app/config/env.ts` resolves API base URL/platform/DEV gates (preserving `lib/platform.ts` behavior); no feature reads `import.meta.env` directly.
4. **Auth boundary, in-flight mutations & logout regression:** `app/auth/session-coordinator.ts` owns idempotent `resetSession` (cancel queries, abort non-background non-Query requests, close SSE, `queryClient.clear()`, reset per-account UI, navigate once) and tracks non-persistent `unknown | authenticated | anonymous` status plus a monotonic session/reset generation. `services/http/*` imports no Query/Zustand/router/SSE modules and receives injected `onDefinitiveAuthFailure` / `onIdentityMismatch`. `queryClient.clear()` does not cancel running HTTP mutations; old-session mutation callbacks check the generation and bail out without updating UI or cache. **Regression fix:** do not cancel unrelated requests, clear diagnostic logs, or destroy local session state before `POST /auth/logout` returns a definitive outcome; network/5xx failures must not be treated as logout. **Cross-tab sync (recommended):** propagate logout/account-switch identity events only via `BroadcastChannel` (with fallback if needed) so each tab independently revalidates without loops.
5. **Refresh contract:** single-flight `POST /auth/refresh`; only refresh HTTP 401 or retry-after-success 401 is definitive auth failure; 2xx malformed refresh is `CONTRACT_ERROR` (no cleanup/redirect); network/5xx/429/timeout is retryable (session/cache kept, no redirect). Probe-triggered definitive failure marks anonymous without navigation; non-probe failure navigates once with validated internal `redirect`.
6. **Session freshness:** `authKeys.me()` uses `SESSION_REVALIDATION_STALE_MS = 30_000`, `retry:false`, `refetchInterval:false`, `refetchOnWindowFocus:true`, `refetchOnReconnect:true`, observed by authenticated-layout `useSession()`; global focus refetch stays false; no polling; transient revalidation keeps cached session.
7. **Cache isolation and keys:** every private query key includes authenticated `userId` namespace; workspace resources include `workspaceId`; public reference keys user-free; `queryClient.clear()` on identity reset; key tests and sequential-user isolation test pass.
8. **Cancellation ownership:** TanStack Query owns query cancellation via `AbortSignal` → service → Axios; cancellation utility only for non-Query/imperative/superseded ops and reset; no `cancelKey`/`cancelPrevious` on Query calls; navigation cancels only obsolete requests and preserves valid cached data; background only when explicitly designated.
9. **Services and validation:** typed `services/api/*` modules from the endpoint inventory with Zod validation of payloads and route params/search; no invented endpoints/fields/mock data; no component calls Axios directly.
10. **Auth/session screens & email tokens:** sign-in, sign-up, verify-email, resend, forgot/reset password flows with honest error mapping; explicit logout cleanup. `/verify-email` and `/reset-password` support both pasted tokens and optional `?token=` (immediate URL replacement, no logging/persistence, `Referrer-Policy: no-referrer` on auth/token-bearing pages).
11. **Testing:** RTL + jsdom Vitest project configured; `vitest run --project unit` runs independently without requiring `.storybook/`; existing 5 test files pass once unblocked; new tests cover HTTP boundary imports, refresh single-flight and outcome distinctions, coordinator cleanup/idempotence, in-flight mutation generation guard, two-tab logout/account-switch sync, logout failure non-destruction, probe vs non-probe failure, guard redirects/open-redirect rejection, CSRF, session freshness, userId-scoped keys and sequential users, cancellation ownership, and pasted/`?token=` email flows.
12. **Quality gates & production deployment verification:** `pnpm exec tsc -b --pretty false` exits 0; `pnpm exec vp lint` reports 0 errors (remaining warnings triaged/recorded); Vitest unit/component passes; Storybook restore-vs-remove decided explicitly (do not claim Storybook works today); no fake endpoints or mocks of backend data; real-backend manual verification of sign-in, session persistence, refresh, and logout; hosted-web reverse-proxy config verified against `backend/internal/platform/config/config.go` (`COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS` even same-origin, `TRUSTED_PROXIES` when `TRUST_PROXY=true`, recommended `TRUST_PROXY=true` for client IP/rate limiting, host-only `COOKIE_DOMAIN`).

## 2. Baseline quality evidence (before any Phase 1 work)

Run from `apps/frontend` with pnpm 12.30.1 / Vite+ (`vp`):

| Check | Command | Actual result |
| --- | --- | --- |
| TypeScript build | `pnpm exec tsc -b --pretty false` | **Exit 0** |
| Unit tests (Node project) | `pnpm exec vitest run --project unit` | **Exit 1** — `SB_CORE-SERVER_0006 (MainFileMissingError)` because `apps/frontend/.storybook/` was deleted in commit `4cad10c` while `vitest.config.ts` still references it |
| Lint | `pnpm exec vp lint` | **Exit 1** — **2 errors** and **11 warnings** |
| Storybook | — | **`apps/frontend/.storybook/` does not exist** (deleted in `4cad10c`); verify separately only if Storybook is restored |

Baseline lint debt to fix/verify in Phase 1–2:

- Errors (`vite-plus/prefer-vite-plus-imports`) at `vitest.config.ts:5-6` for `@vitest/browser-playwright` and `vitest/config`.
- React ref/compiler/exhaustive-deps warnings in `src/hooks/useDebouncedValue.ts`, `src/features/observatory/useObservatoryStream.ts`, `src/features/observatory/ObservatoryPage.tsx`, `src/features/observatory/ObservatoryConnectionSection.tsx`, `src/features/profiles/ProfilePage.tsx`.
- Promise warning at `switch.stories.tsx:48` (`no-floating-promises`).
- Storybook warns TypeScript 7 lacks the compiler API Storybook expects. Test Storybook 11 with the current TS 7 setup first and record the actual outcome; side-by-side TS 6 packages (`@typescript/native`, `typescript@npm:@typescript/typescript6`) are conditional only on a measured failure and explicit approval, and must not break `tsc -b`.

Existing tests preserved as the starting safety net:

- `src/lib/apiCancel.test.ts` (cancellation semantics)
- `src/lib/debounce.test.ts`
- `src/lib/mcpIdentity.test.ts`
- `src/features/observatory/observatoryHelpers.test.ts`
- `src/features/observatory/mcpConfig.test.ts`

## 3. Documentation index

All Phase 0 documents live in `docs/frontend/`:

- [`phase-0-audit.md`](./phase-0-audit.md) — complete 10-section Phase 0 report: current architecture, dependencies, files to remove/preserve, 65-endpoint API coverage, auth report, folder architecture, dependency changes, risks/decisions, Phase 1–8 plan.
- [`architecture.md`](./architecture.md) — target module boundaries, provider tree, coordinator wiring, layouts, canvas shell, serialized autosave/culling, migration path, acceptance checks.
- [`routing.md`](./routing.md) — canonical UUID route tree, guards/session resolution, URL/search validation, cancellation, navigation blocker, error ownership, decisions, route tests.
- [`design-system.md`](./design-system.md) — Swiss editorial + quiet premium direction, shadcn-mechanics-only rule, token layers, palette, fixed geometry/zero-radius exceptions, typography, depth, motion, density removal contract, Storybook QA.
- [`api-integration.md`](./api-integration.md) — transport contract, service module map, endpoint/schema ownership, cancellation ownership, refresh outcomes, errors/retries, SSE, secret/security rules, tests.
- [`authentication.md`](./authentication.md) — backend cookie/CSRF/auth contract, refresh-on-401 state machine, coordinator cleanup, session freshness, auth routes UX, hosted-web target and desktop follow-up gate, tests.
- [`state-management.md`](./state-management.md) — Query/Zustand/URL ownership, user-scoped query keys and invalidation, serialized canvas autosave/generations/skipped-chunk refetch, large-graph culling, SSE, cross-account isolation, persistence inventory.
- [`implementation-status.md`](./implementation-status.md) — this ledger, explicit Phase 1 acceptance criteria, baseline evidence, decisions, phase gates, reporting template.

## 4. Decision status

### Adopted defaults (documented across Phase 0 docs)

1. **Topology:** hosted web first — `app.referenzo.xyz` with same-origin `/api` reverse proxy, relative `/api/v1`, centralized runtime config; desktop Wails verification is a follow-up gate after Phase 1 and before Phase 3 (may run alongside Phase 2).
2. **Routes:** UUID canonical routes (`/workspaces/$workspaceId/context-spaces/$spaceId?node=<uuid>`), slugs display-only; any slug lookup requires an approved backend change.
3. **Auth boundary:** HTTP layer reports outcomes via injected callbacks only; `app/auth/session-coordinator.ts` owns reset/cleanup/navigation; only refresh HTTP 401 or retry-after-success 401 is definitive; malformed 2xx refresh is `CONTRACT_ERROR`; transient errors keep session/cache; `me` freshness is a 30s stale window with focus/reconnect revalidation, no polling; probe failures mark anonymous without navigation.
4. **Cache isolation:** private query keys include `userId`; workspace resources include `workspaceId`; `queryClient.clear()` on every identity transition; sequential-user tests.
5. **Cancellation:** Query lifecycle via `AbortSignal`; cancellation utility only for non-Query/imperative/superseded calls and reset; background only when explicitly designated.
6. **Canvas autosave/persistence:** serialized single in-flight positions PATCH per graph, ≤500 unique nodes/chunk, client-side ID deduplication, per-node dirty generations, matching `skipped_count` treated as already persisted (refetch only on actual reconciliation failure; backend `BulkUpdatePositions` concurrency improvements require separate approval), visible status, navigation blocked/deferred until drained or explicit discard, `beforeunload` warning, no route-leave persistence guarantee; definitive auth reset discards canvas dirty state.
7. **Large graphs:** viewport culling (`onlyRenderVisibleElements` or equivalent), memoized node types/components, lightweight DTOs, progressive bounded pages, measured with generated fixture; client-side windowing and/or backend viewport/bounds query only with approval if needed.
8. **Canvas scope:** nodes-only (no fabricated edges); mobile baseline pan/zoom/inspect with overlay inspector; full mobile editing decision before Phase 4.
9. **Dev diagnostics:** `/dev/diagnostics` retained dev-only under `import.meta.env.DEV`, never in production navigation; `/dev/style-guide` removed in Phase 2.
10. **Storybook + TS 7:** test current setup first; side-by-side TS 6 only on measured failure + approval.
11. **Invitation acceptance:** pasted token + `?token=`; backend email currently sends raw token only — adding a URL requires a confirmed backend change before Phase 3.
12. **Billing/usage:** omitted until backend endpoints exist; unsupported backend areas (edges/constraints, rich-text documents, workspace update/delete/member removal, space restore/reorder, signed-in password change, device endpoints) not fabricated.

### Remaining confirmations / follow-ups

1. **Production proxy & backend config:** confirm `https://app.referenzo.xyz` serves `/api/*` same-origin via reverse proxy. Per `backend/internal/platform/config/config.go`, mandatory outside dev/test are `COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS`, and `TRUSTED_PROXIES` when `TRUST_PROXY=true`. `TRUST_PROXY` is not unconditionally required by `Config.Validate()`, but recommended with explicit `TRUSTED_PROXIES` for accurate client IP attribution and rate limiting. Default to host-only `COOKIE_DOMAIN` unless cross-subdomain cookies are intentionally required.
2. **Phase 1a — Desktop follow-up gate (after Phase 1, before Phase 3; may run alongside Phase 2):** verify Wails WebView origin, whether `platform.ts` expects a bridge that `apps/desktop` does not define (`window.__referenzoDesktop.GetAppInfo`), and cross-origin cookie/CSRF behavior with `apiBaseUrl: "http://" + cfg.Address() + "/api/v1"`. If cookies cannot work cross-origin, a desktop same-origin `/api` proxy or embedded serving change requires approval.
3. **Cross-tab auth sync (recommended for Phase 1):** implement `BroadcastChannel` (with safe fallback) propagating identity-transition events only (no credentials/tokens), with independent session revalidation and loop guards.
4. **Backend email URLs (optional backend change):** `SMTPMailer` currently emails raw tokens only for verification, password reset, and workspace invitations. Confirm whether any email should contain a working frontend URL; meanwhile all three flows support pasted token + optional `?token=` with immediate URL replacement and `Referrer-Policy: no-referrer`.
5. **Storybook restore vs. remove (Phase 1/2 decision):** `.storybook/` was deleted in `4cad10c`; explicitly decide whether to restore or remove Storybook, and do not install TS 6 side-by-side speculatively.
6. **Backend `BulkUpdatePositions` hardening (separate approval required):** coordinate `lockGraphTx`, check `RowsAffected`, and handle concurrent archive/delete operations.
7. **Mobile full-editing scope (before Phase 4):** decide whether mobile supports editing through an overlay inspector beyond the pan/zoom/inspect baseline.
8. **Optional future backend additions** (typed edges/constraints, rich node content, workspace lifecycle, billing/usage, space restore/reorder, slug lookup) require explicit backend approval and must not be faked.

No Phase 1 dependency installation or coding begins until Phase 0 approval.

## 5. Phase reporting protocol

Every phase report must include, in order:

1. **Objective**
2. **Relevant code** (files/areas inspected and changed)
3. **Implementation** (what was actually built, including deletions/migrations)
4. **Tests** (added/updated and what they cover)
5. **Run quality checks** (exact commands executed)
6. **Actual results** (pass/fail counts, warnings/errors, screenshots/artifacts where applicable — not assumptions)
7. **Unresolved issues / risks**
8. **Next phase** (only after exit criteria are met or deviations are explicitly accepted)

Honesty rules:

- Do not claim completion for UI-only work when backend integration/behavior was not verified.
- Do not claim tests/builds passed without running them.
- Report lint warnings/errors and Storybook/TS warnings honestly; do not silently downgrade gates.
- Never invent API endpoints, fields, mock data, or backend behavior.

## 6. Immediate next step after approval

Start **Phase 1** (hosted web target):
1. Confirm the production same-origin `/api` proxy assumption.
2. Install approved dependencies without upgrading existing packages.
3. Add centralized runtime config, router/providers, app coordinator and HTTP layer split, typed `services/api/*`, auth routes/guards, refresh single-flight/freshness, RTL/jsdom setup; replace the monolithic `App.tsx` shell and remove only proven-unused starter files.
4. Run `tsc -b`, `vp lint`, Vitest unit + new tests, record Storybook/TS 7 test result, and verify auth/session/refresh/logout against the real backend; report using the protocol above before Phase 2. Schedule the desktop follow-up gate (Phase 1a) before Phase 3.

## 7. Revision log

- **2026-12-24 — post-review Phase 0 revision:** adopted hosted-web-first topology with desktop follow-up gate; moved reset/cleanup/navigation into `app/auth/session-coordinator.ts` with injected HTTP callbacks; narrowed definitive auth failure to refresh HTTP 401 / retry-after-success 401; added `CONTRACT_ERROR` and transient refresh distinctions; defined explicit 30s `me` freshness with focus/reconnect revalidation; made query keys `userId`-scoped; defined cancellation ownership; upgraded canvas autosave to serialized per-graph queue with dirty generations, skipped-chunk refetch, navigation blocker, and culling requirement; retained dev-only `/dev/diagnostics`; made Storybook + TS 7 test-first; documented invitation raw-token email limitation; added explicit Phase 1 acceptance criteria. Documentation only; no source/dependency changes.
