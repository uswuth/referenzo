# Phase 0 — Frontend Audit & Replacement Plan

**Status:** Revised after review — awaiting Phase 1 approval. No frontend source files were changed in Phase 0. Phase 1 has not started.
**Date:** 2026-12-24
**Scope:** `apps/frontend` (priority), contracts exposed by `backend/`, and preservation of assets/shared utilities.
**Outcome:** A clean, production-grade replacement of the authenticated app (`app.referenzo.xyz`) built around a React Flow canvas, with the public website (`referenzo.xyz`) deferred to Phase 8.
**Phase 1 runtime target:** hosted web at `app.referenzo.xyz` with same-origin `/api` reverse proxy (relative `/api/v1`) and centralized runtime config. Wails desktop verification is a follow-up gate after Phase 1 and before Phase 3 (may run alongside Phase 2).

### Review revision summary (2026-12-24)

This revision incorporates the review corrections across all Phase 0 documents:

- **Topology:** hosted web first; Wails desktop behavior (cross-origin API base, unverified cookie/CSRF, missing `platform.ts` bridge) is a separate follow-up gate, not a Phase 1 acceptance target.
- **Auth boundary:** `services/http/*` never imports Query/Zustand/router/SSE; an app-owned `app/auth/session-coordinator.ts` owns `resetSession` cleanup and single navigation via injected callbacks.
- **Refresh semantics:** only refresh HTTP 401 or retry-after-success 401 is definitive auth failure. 2xx malformed refresh is `CONTRACT_ERROR` (no cleanup/redirect); network/5xx/429/timeout is retryable (session/cache kept). Probe-triggered definitive failure marks anonymous without navigating.
- **Session freshness:** `authKeys.me()` uses a 30s stale window with focus/reconnect revalidation and no polling; a transient revalidation failure keeps the cached session.
- **Cache isolation:** private query keys include the authenticated `userId`; workspace resources include `workspaceId`; `queryClient.clear()` on every identity transition; sequential-user tests required.
- **Cancellation ownership:** TanStack Query owns query lifecycle via `AbortSignal`; the cancellation utility covers only non-Query/imperative/superseded calls and reset; background only when explicitly designated.
- **Canvas autosave:** serialized one-in-flight positions `PATCH` per graph, ≤500 unique nodes/chunk, per-node dirty generations, matching `skipped_count` treated as unchanged/already-persisted (refetch only on actual reconciliation failure; backend `BulkUpdatePositions` concurrency risks documented separately), visible pending/saved/failed status, internal navigation blocker plus `beforeunload` warning, no route-leave persistence guarantee.
- **Large graphs:** viewport culling (`onlyRenderVisibleElements` or equivalent), memoized node types/components, progressive bounded loading, measured with a generated fixture; pagination alone is insufficient.
- **Other adopted defaults:** UUID canonical routes with display-only slugs; dev-only `/dev/diagnostics` retained under `import.meta.env.DEV`; Storybook + TS 7 tested first (no speculative TS 6 install; note `.storybook/` was deleted in `4cad10c` and must be recreated or decoupled from `vitest.config.ts`); nodes-only canvas (no fabricated edges); billing/usage omitted; mobile baseline pan/zoom/inspect with full editing decided before Phase 4; all three backend email templates (`SendVerificationEmail`, `SendPasswordResetEmail`, `SendWorkspaceInvitation`) currently send raw tokens only, so all three flows support pasted token + optional `?token=`.

Companion documents:

- [`architecture.md`](./architecture.md) — target module boundaries, providers, layouts, and canvas shell.
- [`routing.md`](./routing.md) — route tree, guards, URL state, and parameter validation.
- [`design-system.md`](./design-system.md) — visual direction, token layers, typography, depth, motion, and the density removal contract.
- [`api-integration.md`](./api-integration.md) — HTTP envelope, services, query keys, cancellation, errors, SSE, and endpoint coverage detail.
- [`authentication.md`](./authentication.md) — session/CSRF/refresh flows, auth routes, and security requirements.
- [`state-management.md`](./state-management.md) — server-state vs. UI-state ownership, cache isolation, and canvas persistence rules.
- [`implementation-status.md`](./implementation-status.md) — phase ledger, baseline commands, and exit gates.

---

## 0. Objective, constraints, and baseline evidence

Phase 0 audits the existing frontend and produces an implementation-ready replacement plan before any code is moved or deleted. The replacement must:

- Preserve typed API contracts, backend integrations, MCP avatar/catalog assets, proven non-UI utilities, Storybook infrastructure, and reviewed business logic.
- Keep Vite+ (`vp`), pnpm 12.30.1, React 19, TypeScript 7, TanStack Query, Zustand, Zod, Tailwind 4, GSAP, Lenis, and Storybook unless a deliberate, documented change is approved.
- Add the missing responsibilities: TanStack Router, React Flow (`@xyflow/react`), React Testing Library, and Playwright E2E.
- Remove the Mira/Lyra density system completely (no toggle, variants, persistence, attributes, or CSS overrides).
- Treat backend authorization as authoritative; never invent endpoints, fields, or mock data.
- Not modify backend APIs without explicit approval.

### Baseline verification (before any Phase 1 work)

| Check | Command (from `apps/frontend`) | Result |
| --- | --- | --- |
| TypeScript build | `pnpm exec tsc -b --pretty false` | **Exit 0** |
| Unit tests | `pnpm exec vitest run --project unit` | **Exit 1** — fails with `SB_CORE-SERVER_0006 (MainFileMissingError)` because `apps/frontend/.storybook` does not exist (deleted in commit `4cad10c`) while `vitest.config.ts` still references it |
| Lint | `pnpm exec vp lint` | **Exit 1** — **2 errors** and **11 warnings** |
| Storybook | — | **`apps/frontend/.storybook/` does not exist** (deleted in commit `4cad10c`). `pnpm storybook` / `build-storybook` cannot run until `.storybook/` is recreated; test Storybook 11 on TS 7 only if/when Storybook is restored |

Known lint findings at baseline:

- `vitest.config.ts:5` — `vite-plus(prefer-vite-plus-imports)` error for `@vitest/browser-playwright`.
- `vitest.config.ts:6` — `vite-plus(prefer-vite-plus-imports)` error for `vitest/config`.
- React compiler / ref / exhaustive-deps warnings in `useDebouncedValue.ts`, `useObservatoryStream.ts`, `ObservatoryPage.tsx`, `ObservatoryConnectionSection.tsx`, and `ProfilePage.tsx`.
- `switch.stories.tsx:48` — `no-floating-promises` warning.
- Storybook warns that TypeScript 7 lacks the compiler API Storybook expects. Test Storybook 11 with the current TS 7 setup first and record the actual outcome; a side-by-side TypeScript 6 install (`@typescript/native` + `typescript: npm:@typescript/typescript6`) is conditional only on a measured failure and explicit approval, and must not break `tsc -b`.

> Git note: the working tree was clean before these documents were created. Phase 0 added documentation under `docs/frontend/` only.

---

## 1. Current architecture assessment

### 1.1 Runtime and composition

`apps/frontend` is a single-page Vite+ React 19 application and the only implemented frontend surface. `apps/web` is a README and `apps/desktop` is a Wails v3 wrapper around the same built frontend.

- **Entry:** `src/main.tsx` creates a TanStack `QueryClient` with `staleTime: 2000` and `refetchOnWindowFocus: false`, then renders `<App />`. There is no router provider, error boundary, Suspense boundary strategy, or environment validation.
- **Shell:** `src/App.tsx` (273 lines) is a monolith. It:
  - fetches `["me"]` (`GET /profiles/me`) with `staleTime: Infinity` and `retry: false`, using presence of data as the authentication gate;
  - shows `AuthPage` when unauthenticated, a loading screen while pending, and a fixed 240px left sidebar when authenticated;
  - stores the active section (`overview | observatory | profile | sessions | inspector | settings`) in Zustand (`useInspectorStore.activeTab`), not in the URL;
  - manually intercepts `window.history.pushState`/`popstate` only for the dev-only `/dev/style-guide` page;
  - wires logout, health/platform queries, and every feature page directly in one component.
- **Navigation consequences:** no deep links, no usable browser back/forward between sections, full reload returns to the default tab, and no route-level code splitting beyond the dev style guide.
- **Runtime detection:** `src/lib/platform.ts` detects the Wails desktop bridge and resolves `VITE_API_BASE_URL` (default `/api/v1`). This is useful and should be preserved behind centralized runtime config (`app/config/env.ts`). Desktop facts to verify in the follow-up gate: `apps/desktop/app_service.go` returns `apiBaseUrl: "http://" + cfg.Address() + "/api/v1"` while Wails serves the frontend from its own WebView origin (cross-origin); `platform.ts` expects `window.__referenzoDesktop.GetAppInfo`, which the Wails v3 desktop code does not currently define. Phase 1 targets hosted web at `app.referenzo.xyz` with a same-origin `/api` reverse proxy; desktop cookie/CSRF behavior is not assumed.

### 1.2 State and data flow

- **Server state:** TanStack Query is used directly inside feature components. Query keys are ad hoc (`["me"]`, `["sessions"]`, `["workspaces"]`, `["observatory", ...]`). There is no shared key factory, workspace-scoped key convention, or systematic cache purge on identity change.
- **API layer:**
  - `src/lib/api.ts` (540 lines) is a working Axios + Zod abstraction with an important set of proven mechanics:
    - success envelope validation (`{success: true, data, request_id}`) and typed `ApiClientError` parsed from `{success: false, error: {code, message, details, retryable}, request_id}`;
    - CSRF header injection from the non-HttpOnly `rfz_csrf` cookie on `POST/PUT/PATCH/DELETE`;
    - `RequestOptions { signal, cancelPrevious, cancelKey, background }`;
    - an in-flight controller map plus `cancelPendingRequests()`, `isCancelledError()`, and `redactSensitivePayload()`;
    - logging of every request/response to `useInspectorStore`.
  - `src/lib/observatoryApi.ts` duplicates some workspace/agent schemas and wraps observatory endpoints, workspace listing, and agent reads. It has no agent create/rotate/permission/revoke wrappers.
  - There is no 401 refresh/single-flight retry and no request-id header forwarding requirement. The health schema (`status, app_name, version, database, timestamp`) **already matches** the Go backend (`backend/internal/modules/health/model_health.go`); `shared/api-contracts/api.ts` is stale and must not be copied.
  - `api.logout` (and `logoutAll` / `deactivateAccount`) calls `cancelPendingRequests()` and clears inspector logs **before** awaiting the network request, which can abort unrelated requests and wipe logs if the server call fails.
- **Client/UI state:**
  - `src/store/useAppearanceStore.ts` persists `theme`, `density` (`mira | lyra`), `transparency`, and `reducedMotion` in localStorage (`referenzo-appearance`) and writes `data-theme`, `data-density`, `data-shadcn-style`, `data-transparency`, `data-reduced-motion` to `<html>`.
  - `src/store/useInspectorStore.ts` holds the active tab and a capped 25-entry API log. It conflates navigation state, dev diagnostics, and API logging.
  - Observatory selection/state is component-local; nothing is URL-addressable.
- **Security/account state:** only `["me"]` is removed/invalidated on logout. There is no centralized auth provider, no cache purge for other account data, no refresh-on-401 flow, and no cross-account isolation test.

### 1.3 Features and components

- **Auth:** `features/auth/AuthPage.tsx` supports login and registration only. API client methods for verify-email, resend, forgot-password, and deactivate exist but have no UI; reset-password, change-email, delete-account, and logout-all are not wrapped.
- **Observatory:** `features/observatory/*` is the most substantial feature (three views, helper tests, SSE hook with `Last-Event-ID` reconnect and bounded event retention). Its UI is tied to the old shell and its query logic should be preserved/refactored.
- **Profile / Sessions:** `features/profiles/ProfilePage.tsx` (496 lines) contains tested patterns for lazy, debounced geography lookups and address editing that are worth extracting; `features/sessions/SessionsPage.tsx` implements list/revoke/revoke-all.
- **Settings / diagnostics:** `AppearanceSettingsPanel.tsx` includes the density control that must be removed. `OverviewPanel.tsx` (health/platform diagnostics) and `InspectorPanel.tsx` (API logs) are developer tools, not product IA. `features/style-guide/*` is a dev-only design reference rendered at `/dev/style-guide`.
- **UI primitives:** 19 shadcn-style primitives in `components/ui/*` plus `searchable-combobox.tsx`, each with Storybook stories. They are built on the current `base-mira` style and rounded token defaults, so they need restyling/regeneration for the zero-radius system.
- **MCP identity assets:** `components/mcp/*`, `lib/mcpIdentity.ts` (+ tests), `assets/mcp-agents/catalog/*` (39 SVGs + `manifest.json`), `assets/mcp-agents/fallback/MiniAgentAvatar.tsx`, and `features/mcp-agents/AgentAvatar.tsx` form a proven identity/avatar subsystem that must be preserved.
- **Absent product areas:** no workspace/context-space management UI, no canvas, no agent lifecycle management UI, no account security/verification/reset screens, no invitation acceptance, no devices, no billing/usage (and no backend for billing/usage).

### 1.4 Styling and design system

- `styles/tokens.css` (301 lines) defines dark/light surfaces, semantic status colors, mica translucency, shadows, typography, and **Mira/Lyra density overrides** (`[data-density="..."], [data-shadcn-style="..."]`). Standard panels use up to 0.5rem radius under Mira.
- `index.css` (267 lines) imports Tailwind 4 and `lenis/dist/lenis.css`, contains global scrollbar styling, mica helpers, extensive custom "big pill slider" CSS with magnetic step snapping, and agent-avatar keyframes. Several slider rules reference density indirectly through token values.
- `App.css` (182 lines) is unused Vite starter CSS and can be deleted.
- `index.css` sets global `scrollbar-gutter` and custom scrollbars; Tailwind utility classes in features mix semantic `--rfz-*` variables with hardcoded `slate-*` colors (e.g. `InspectorPanel.tsx`). This undermines theme consistency.
- `components.json` uses `"style": "base-mira"` and `"baseColor": "slate"`. Keeping this style while removing density is contradictory; the style/token setup must be revisited in Phase 2.
- GSAP (`lib/motion.ts`) registers `useGSAP`, `Flip`, and `ScrollTrigger`; `useSmoothScroll` mounts a global Lenis instance whenever reduced motion is off. A global Lenis instance is a direct risk for React Flow wheel/zoom handling and must be scoped away from the canvas.

### 1.5 Backend state relevant to the frontend

- Backend modules present: `auth`, `contextspaces`, `geography`, `health`, `identity`, `mcp_agents`, `profiles`, `sessions`, `workspaces`.
- `contextspaces` currently has `spaces` and `nodes` submodules only. There is no `constraints`, `relationships`, or edges package; the README describes an architecture example, not implemented endpoints.
- All workspace/context-space/node routes are **UUID-based**. `workspace` and `context_space` DTOs carry slugs, but there is no get-by-slug route.
- `GET /openapi.json` is exposed in dev/test, but its geography paths are stale compared with the router. The backend router, controllers, DTOs, and integration tests should be treated as the contract source until OpenAPI is synchronized.

### 1.6 Testing and documentation

- `vitest.config.ts` defines both a Node-based `unit` project (5 test files exist: `apiCancel`, `debounce`, `mcpIdentity`, `observatoryHelpers`, `mcpConfig`) and a browser `storybook` project referencing `.storybook/`. Because `.storybook/` was deleted in commit `4cad10c`, `pnpm exec vitest run --project unit` currently exits 1 before running tests. No meaningful behavioral test suite exists for canvas, auth, or app flows, and no E2E specs exist.
- `docs/PROJECT_CONTEXT_SNAPSHOT.md` is a useful historical snapshot but is partly stale (it predates Context Spaces and their node API). Future status belongs in `docs/frontend/implementation-status.md`.

### 1.7 Current-state verdict

| Area | Verdict |
| --- | --- |
| API transport mechanics (Zod envelopes, CSRF, cancel, redaction) | **Keep and harden** |
| MCP identity/catalog assets and resolver | **Preserve** |
| Observatory SSE logic and helper tests | **Preserve, move into feature module** |
| Profile/geography lazy-query patterns, sessions logic | **Preserve logic, decompose UI** |
| App shell, tab navigation, auth gate, dev panels | **Replace** |
| Density/Mira/Lyra tokens, store fields, Storybook toolbar | **Remove** |
| Legacy starter CSS/assets and old dev style guide | **Remove after replacement exists** |
| Missing router / React Flow / RTL / E2E infrastructure | **Add** |

---

## 2. Dependencies and responsibilities

### 2.1 Installed dependencies

| Dependency | Version | Current use / responsibility | Target decision |
| --- | --- | --- | --- |
| `react`, `react-dom` | 19.3.1 | UI runtime | Keep; foundation of all UI |
| `typescript` | ~7.0.2 | Type checking | Keep; resolve Storybook peer issue deliberately |
| `vite-plus` (`vp`), `vite` (catalog), `@vitejs/plugin-react` | Vite+ 1.11.1 / catalog | Dev/build/test/lint, React plugin | Keep |
| `tailwindcss`, `@tailwindcss/vite` | 4.3.5 | Utility styling and tokens | Keep; configure new design system |
| `@tanstack/react-query` | 5.108.9 | Server state, caching, mutations | Keep; centralize QueryClient + keys |
| `zustand` | 5.1.0 | Client UI state | Keep; server state must stay in Query |
| `zod` | 4.6.7 | API contract/response validation, form schemas | Keep; expand to route/query params |
| `axios` | 1.22.0 | HTTP transport | Keep to limit churn; enhance refresh/CSRF in service layer |
| `react-hook-form`, `@hookform/resolvers` | 7.94.0 / 7.0.24 | Form state and validation | Keep |
| `gsap`, `@gsap/react` | 3.15.1 / 2.1.2 | Motion engine | Keep; scope to editorial/motion moments, never intercept canvas |
| `lenis` | 1.3.32 | Smooth scroll | Keep only for scrollable/public pages, never canvas |
| `radix-ui`, `cmdk` | 1.9.1 / 1.1.1 | Accessible primitives and command menu | Keep; restyle/regenerate via shadcn workflow |
| `lucide-react` | 1.94.0 | Icons | Keep |
| `class-variance-authority`, `clsx`, `tailwind-merge` | 0.7.1 / 2.1.1 / 3.7.3 | Variant + class composition | Keep |
| `storybook`, `@storybook/react-vite`, addons a11y/mcp/themes/vitest | 11.0.7 | Component workshop and browser tests | Keep infrastructure; update preview for new tokens; add meaningful stories |
| `vitest`, `@vitest/browser-playwright`, `playwright` | 5.1.2 / 1.66.1 | Unit + browser test projects | Keep; fix lint import errors; add RTL + Playwright Test |
| `@types/react`, `@types/react-dom`, `@types/node` | 19.3.x / 26.6.x | Types | Keep |

### 2.2 Missing responsibilities to add

| Capability | Package(s) | Notes |
| --- | --- | --- |
| Type-safe routing, loaders, search params | `@tanstack/react-router` | Code-based route tree + router context containing `queryClient`; no invented server APIs |
| Infinite canvas graph editor | `@xyflow/react` | Nodes-only initially because the backend has no edges API; custom node components, controlled positions |
| Component/unit interaction tests | `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom` | Add `unit` DOM project or jsdom environment; keep existing Node tests |
| End-to-end browser tests | `@playwright/test` | The `playwright` library is installed for Vitest browser mode, but there is no Playwright test runner dependency today |
| Storybook TS compatibility (conditional) | side-by-side TS 6 packages per Storybook warning | Test Storybook 11 with the current TS 7 setup first; install side-by-side TS 6 packages only after a measured failure and explicit approval because it changes toolchain composition |

Deferred/not added now: Tiptap or another rich-text editor (nodes currently have `description` + arbitrary `metadata`, no rich-content field/endpoint), chart libraries, billing/Stripe client code (no backend), additional icon libraries (Lucide suffices), state libraries beyond Query/Zustand.

### 2.3 Required responsibility matrix (final stack)

| Concern | Owner |
| --- | --- |
| URL, route matching, params/search, guards, code splitting | TanStack Router |
| Server state, cache, mutations, invalidation | TanStack Query |
| Client-only UI state (selection, panels, local prefs) | Zustand + URL search params |
| Network transport, envelope parsing, errors, CSRF, refresh | `src/services/http` + `src/services/api` |
| Validation at boundaries (API payloads, route params/search, forms) | Zod |
| Styling tokens/primitives | Tailwind 4 + CSS variables in `src/styles` + shadcn-generated `src/components/ui` |
| Canvas rendering / pan / zoom / node interactions | `@xyflow/react` |
| Scroll-linked/editorial motion (non-canvas surfaces) | GSAP + Lenis (route-scoped, reduced-motion aware) |
| Component workshop and visual states | Storybook 11 |
| Unit/component tests | Vitest + RTL + Testing Library |
| Browser E2E | Playwright Test |
| Real-time observatory updates | Native `EventSource` wrapped in feature hook (preserved) |

---

## 3. Files/components to remove

"Remove" means delete in the phase noted, after replacement exists and tests pass. No removals happen in Phase 0.

### 3.1 Remove/replace in Phase 1–2

| Path | Action | Reason / replacement |
| --- | --- | --- |
| `src/App.css` | **Delete** | Unused Vite starter CSS (no import found) |
| `src/assets/react.svg`, `src/assets/vite.svg` | **Delete** | Unused starter assets |
| `src/App.tsx` | **Replace/delete** | Monolithic tab shell and auth gate replaced by router + providers + layouts |
| `src/features/auth/AuthPage.tsx` | **Replace** | Split into `features/auth` route pages (sign in, sign up, verify email, forgot/reset password) |
| `src/features/InspectorPanel.tsx` | **Remove from product app** | Developer API log is not product IA. Diagnostics are retained only via a dev-only `/dev/diagnostics` route fed by a decoupled logger |
| `src/features/OverviewPanel.tsx` | **Replace/remove from product shell** | Health/platform diagnostics are dev tools, not the workspace overview. Health status moves into the dev-only `/dev/diagnostics` route |
| `src/store/useInspectorStore.ts` | **Replace/remove** | Active tab moves to the router; dev logging moves out of navigation state into a non-persistent, dev-only store |
| `src/features/style-guide/**` | **Remove after Storybook/design-system replacement** | Dev-only legacy showcase tied to old tokens/density; Storybook becomes the canonical workshop |
| Legacy custom scrollbar, mica, and big-pill slider CSS in `src/index.css` | **Rewrite/remove** | Tied to old material/slider language; new foundations live in `src/styles/global.css`, with component styles scoped to components. Avatar keyframes (`aa-*`) preserved until moved alongside avatar assets |
| `Slate`/hardcoded color utilities in feature components | **Rewrite** | Use semantic design tokens only |

### 3.2 Density removal (complete, across code and persistence)

| Location | What must go |
| --- | --- |
| `src/store/useAppearanceStore.ts` | `DensityMode`, `density` state, `setDensity`, `normalizeDensity`, legacy migration values, `data-density` and `data-shadcn-style` writes, density merge logic |
| `src/features/settings/AppearanceSettingsPanel.tsx` | Layout Density section and related imports/copy |
| `src/styles/tokens.css` | Both density override blocks and all density-dependent variable sets (`--rfz-panel-*`, `--rfz-control-*`, `--rfz-slider-*`, `--rfz-radius-*` overrides, etc.); replace with one fixed geometry |
| `src/index.css` / new `src/styles/*` | References to Mira/Lyra density, density-driven slider transitions and comments |
| `.storybook/preview.tsx` | `density` global type, initial global, decorator setter, `DensityMode` import |
| Any tests/stories/docs | Density fixtures, toolbar docs, and migration mentions |

No density toggle, URL param, CSS attribute, localStorage key, or compatibility shim may remain after Phase 2. Persisted old values are simply ignored during rehydration and overwritten under a new/cleaned storage key or explicit migration that drops the field.

### 3.3 UI primitives and feature views requiring rewrite (not necessarily deletion)

- `src/components/ui/*`: keep the accessible primitive mechanics (Radix wrappers), but regenerate/restyle to zero-radius standard and remove Mira assumptions. `slider.tsx` and its special CSS can be simplified or dropped if no product requirement uses it; decide in Phase 2 based on real usage.
- `src/features/observatory/*`: replace old shell-specific views with new design, preserving `useObservatoryStream.ts`, `observatoryHelpers.ts`, `mcpConfig.ts` and their tests. Move them into the feature module rather than keeping them coupled to the old layout.
- `src/features/profiles/ProfilePage.tsx`, `src/features/sessions/SessionsPage.tsx`: decompose into smaller components/hooks in Phase 6; retain the lazy geography query pattern and validation logic.
- `src/features/settings/AppearanceSettingsPanel.tsx`: rewrite without density (theme, transparency, reduced motion).

### 3.4 Do not remove

- Backend code, route contracts, DTOs, or migrations.
- `src/lib/mcpIdentity.ts`, tests, MCP SVGs/manifest, fallback avatar, and `components/mcp/*`.
- `src/lib/debounce.ts`, `src/hooks/useDebouncedValue.ts` and tests.
- `src/features/observatory/observatoryHelpers.ts`, `mcpConfig.ts`, `useObservatoryStream.ts` and tests (preserve behavior while relocating).
- `src/assets/hero.png` is currently referenced only by `components/ui/avatar.stories.tsx`; keep it for stories or replace it with a story fixture later — do not delete without checking stories.

---

## 4. Files/utilities to preserve

| Asset | Why it is valuable | Planned destination / treatment |
| --- | --- | --- |
| `src/lib/api.ts` envelope schemas, `ApiClientError`, `apiRequest`, `redactSensitivePayload`, cancellation helpers, `isCancelledError` | Proven, tested transport contract with CSRF, cancellation, and redaction already used by the app | Split into `src/services/http/*`; preserve exports until migration is complete; add refresh/401 handling and logger adapter |
| `src/lib/apiCancel.test.ts` | Regression coverage for cancellation semantics | Move next to cancellation module in `src/services/http` |
| `src/lib/observatoryApi.ts` schemas/wrappers | Typed contracts for workspace list, agents, connections, activity, summary, SSE events | Split by domain into `src/services/api/*`; keep Zod schemas as single source of client types; stop duplicating schemas |
| `src/lib/platform.ts` | Desktop (Wails) detection + API base URL resolution | Move/adapt to `src/app/config` or `src/services/http`; keep `getPlatformInfo` semantics |
| `src/lib/debounce.ts`, `src/lib/debounce.test.ts`, `src/hooks/useDebouncedValue.ts` | Global debounce rules; existing tests | Keep and reuse; fix React hook warnings without changing behavior |
| `src/lib/mcpIdentity.ts`, `src/lib/mcpIdentity.test.ts` | Safe icon URL checks, SVG sanitization, catalog matching, deterministic fallback variants | Move to `src/features/agents/identity` or `src/lib/mcp-identity`; preserve tests and exports |
| `src/components/mcp/*` (`MCPAgentAvatar`, `MCPAgentAvatarGroup`, `MCPAgentProfile`, `MCPAgentStatus`, stories) | Product identity components; preserve API while restyling to new tokens | Keep as agent-identity components; restyle, keep stories |
| `src/assets/mcp-agents/catalog/*` (39 SVGs + `manifest.json`), `src/assets/mcp-agents/fallback/MiniAgentAvatar.tsx`, `src/features/mcp-agents/AgentAvatar.tsx` | Catalog and fallback animated avatars; provenance recorded in manifest | Keep assets/behavior; re-export from agent feature; ensure no unsafe markup injection |
| `src/features/observatory/useObservatoryStream.ts`, `observatoryHelpers.ts`, `mcpConfig.ts` + tests | SSE reconnect with `Last-Event-ID`, dedupe, bounded live events, filter helpers, MCP client config guidance | Move into `src/features/observatory` (or `agents/observatory`) with only import-path changes; keep behavior tests |
| `src/features/observatory/*View.tsx`, `ObservatoryPage.tsx` | Existing behavior and layout patterns; most complete feature | Rewrite presentation in new shell; preserve query/SSE/filter logic and tests |
| `src/features/profiles/ProfilePage.tsx` | Working profile/address forms, lazy geography queries, debounce usage, validation | Decompose into `features/account/profile` components/hooks; keep Zod schemas and query-disabled-until-open behavior |
| `src/features/sessions/SessionsPage.tsx` | Session list/revoke/revoke-all behavior | Rebuild under `features/account/sessions` (or `devices`) using new primitives and mutations |
| `src/features/auth/AuthPage.tsx` form schemas/validation | Login/register input rules and RHF usage | Reuse schemas/field rules in split auth pages; improve error mapping for 403/429 |
| `src/components/ui/*` primitives + stories, `src/components/ui/searchable-combobox.tsx` | Accessible building blocks and Storybook coverage | Regenerate/restyle to design system; keep component APIs stable where practical |
| `src/styles/tokens.css` non-density semantic token ideas | Good layered surface vocabulary (app → workspace → primary → secondary → elevated → floating → overlay), semantic status colors, reduced-motion contract | Rebuild as grayscale semantic tokens + fixed geometry in `src/styles`; keep naming convention if useful |
| `src/lib/motion.ts`, `src/hooks/useSmoothScroll.ts` | GSAP/Lenis setup already integrated with reduced-motion store | Preserve packages and reduce-motion gating; scope Lenis strictly to non-canvas scrollable layouts, unregister ScrollTrigger cleanly |
| `scripts/storybook.mjs`, `vitest.config.ts` projects | Storybook script and Vitest config exist, but `apps/frontend/.storybook/` was deleted in commit `4cad10c` | Fix `vitest.config.ts` in Phase 1 so `unit` runs independently (and fix lint import errors). Recreate `.storybook/` without density only if Storybook is retained in Phase 1/2 |
| `src/lib/utils.ts` (`cn`) | Standard class composition | Keep |
| `vite.config.ts` dev proxies (`/api`, `/openapi.json`, `/mcp`) | Correct dev wiring | Keep; revisit if host split needs env-based API origin |
| `.agents/rules/api-and-query-rules.md` | Project rules for cancellation, debounce, lazy lists, staleTime | Keep and align new query conventions with it |

---

## 5. Backend API coverage report

### 5.1 Shared contract

- **Base path:** `/api/v1` (`VITE_API_BASE_URL=/api/v1`); `/mcp` is a separate Streamable HTTP transport on the same Fiber app.
- **Success envelope:** `{ "success": true, "data": <T>, "request_id": "..." }` with HTTP 200, or 201 for creates.
- **Error envelope:** `{ "success": false, "error": { "code", "message", "details", "retryable" }, "request_id": "..." }`.
- **Key error codes:** `VALIDATION_ERROR` (422), `BAD_REQUEST` (400), `UNSUPPORTED_MEDIA_TYPE` (415), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409), `TOO_MANY_REQUESTS` (429), `INTERNAL_ERROR` (500), `SERVICE_UNAVAILABLE` (503).
- **Human auth:** cookie session (`rfz_session`) or `Authorization: Bearer <JWT>`; state-changing methods require matching `X-CSRF-Token`. Context Spaces additionally accept MCP agent credentials (`Authorization: Bearer rfz_mcp_*` or `X-MCP-Token`).
- **IDs:** all route parameters for workspaces, spaces, graphs, nodes, agents, sessions, and events are UUIDs and are validated by the backend.

### 5.2 Implemented endpoint inventory and frontend coverage

Legend: **Wired** = currently called from UI; **Client only** = wrapper exists but no UI; **Missing** = no frontend wrapper/UI. Phase = planned implementation phase.

| Domain | Endpoint | Auth | Current frontend | Phase |
| --- | --- | --- | --- | --- |
| Health | `GET /health` | Public | Wired (OverviewPanel) | 1 / dev-only |
| Auth | `POST /auth/register` | Public, rate-limited | Wired (register form) | 1 |
| Auth | `POST /auth/login` | Public, rate-limited | Wired | 1 |
| Auth | `POST /auth/refresh` | Public, refresh cookie | Missing | 1 |
| Auth | `POST /auth/verify-email` | Public, rate-limited | Client only | 1 |
| Auth | `POST /auth/resend-verification` | Public, rate-limited | Client only | 1 |
| Auth | `POST /auth/forgot-password` | Public, rate-limited | Client only | 1 |
| Auth | `POST /auth/reset-password` | Public, rate-limited | Missing | 1 |
| Auth | `POST /auth/change-email` | Auth + CSRF | Missing | 6 |
| Auth | `POST /auth/logout` | Auth + CSRF | Wired | 1 |
| Auth | `POST /auth/logout-all` | Auth + CSRF | Client only | 6 |
| Auth | `POST /auth/deactivate` | Auth + CSRF | Client only | 6 |
| Auth | `DELETE /auth/account` | Auth + CSRF | Missing | 6 |
| Sessions | `GET /sessions` | Auth | Wired | 6 |
| Sessions | `DELETE /sessions/:id` | Auth + CSRF | Wired | 6 |
| Sessions | `POST /sessions/revoke-all` | Auth + CSRF | Wired | 6 |
| Profiles | `GET /profiles/me` | Auth | Wired | 1 |
| Profiles | `PUT /profiles/me`, `PATCH /profiles/me` | Auth + CSRF | PATCH wired; PUT not wrapped | 6 |
| Profiles | `PUT /profiles/me/address`, `PATCH /profiles/me/address` | Auth + CSRF | PATCH wired; PUT not wrapped | 6 |
| Profiles | `GET /profiles/:id` | Auth | Missing | 6 (optional public profile; schema needed) |
| Geography | `GET /geography/countries` | Public | Wired (ProfilePage) | 6 |
| Geography | `GET /geography/countries/:iso2` | Public | Client only | 6 |
| Geography | `GET /geography/countries/:iso2/states` | Public | Wired (ProfilePage) | 6 |
| Geography | `GET /geography/states/:stateId/cities` | Public | Wired (ProfilePage) | 6 |
| Geography | `GET /geography/postal-codes` | Public | Client only (wrapped, not used in UI) | 6 |
| Geography | `GET /geography/timezones` | Public | Missing | 6 (if timezone picker is in scope) |
| Workspaces | `GET /workspaces` | Auth | Wired (Observatory workspace selector) | 3 |
| Workspaces | `POST /workspaces` | Auth + CSRF | Missing | 3 |
| Workspaces | `POST /workspaces/invitations/accept` | Auth + CSRF | Missing | 3 / 6 |
| Workspaces | `GET /workspaces/:id` | Auth | Missing (needs typed schema; `WorkspaceDTO`) | 3 |
| Workspaces | `GET /workspaces/:id/members` | Auth | Missing | 3 |
| Workspaces | `POST /workspaces/:id/invitations` | Auth + CSRF | Missing | 3 |
| Agent catalog | `GET /agent-catalog` | Public | Missing (local manifest used instead) | 5 |
| Agent catalog | `GET /agent-catalog/:slug/icon` | Public | Missing | 5 |
| Agents | `GET /workspaces/:workspaceId/agents` | Auth | Wired (Observatory) | 5 |
| Agents | `POST /workspaces/:workspaceId/agents` | Auth + CSRF | Missing | 5 |
| Agents | `POST /workspaces/:workspaceId/agents/:agentId/rotate-credential` | Auth + CSRF | Missing | 5 |
| Agents | `PUT /workspaces/:workspaceId/agents/:agentId/permissions` | Auth + CSRF | Missing | 5 |
| Agents | `POST /workspaces/:workspaceId/agents/:agentId/revoke` | Auth + CSRF | Missing | 5 |
| Agents | `GET .../agents/:agentId/connections` | Auth | Wired (agent details) | 5 |
| Agents | `GET .../agents/:agentId/activity` | Auth | Wired (Observatory API; used in details/activity) | 5 |
| Agents | `GET .../agents/:agentId/activity/:eventId` | Auth | Missing | 5 |
| Agents | `GET .../agents/:agentId/summary` | Auth | Wired (agent details) | 5 |
| Observatory | `GET /workspaces/:workspaceId/observatory/activity` | Auth | Wired | 5 |
| Observatory | `GET /workspaces/:workspaceId/observatory/summary` | Auth | Wired | 5 |
| Observatory | `GET /workspaces/:workspaceId/observatory/events` | Auth (SSE) | Wired (`EventSource`) | 5 |
| Context Spaces | `POST /workspaces/:workspaceId/context-spaces` | Auth/MCP actor + CSRF | Missing | 3 |
| Context Spaces | `GET /workspaces/:workspaceId/context-spaces?include_archived=` | Auth/MCP actor | Missing | 3 |
| Context Spaces | `GET /workspaces/:workspaceId/context-spaces/:spaceId` | Auth/MCP actor | Missing | 3 |
| Context Spaces | `PATCH /workspaces/:workspaceId/context-spaces/:spaceId` | Auth/MCP actor + CSRF | Missing | 3 |
| Context Spaces | `DELETE /workspaces/:workspaceId/context-spaces/:spaceId` (archive) | Auth/MCP actor + CSRF | Missing | 3 |
| Nodes | `POST .../graphs/:graphId/nodes` (create root) | Auth/MCP actor + CSRF | Missing | 4 |
| Nodes | `GET .../graphs/:graphId/nodes` | Auth/MCP actor | Missing | 4 |
| Nodes | `PATCH .../graphs/:graphId/nodes/positions` (bulk) | Auth/MCP actor + CSRF | Missing | 4 |
| Nodes | `GET .../nodes/:nodeId` | Auth/MCP actor | Missing | 4 |
| Nodes | `PATCH .../nodes/:nodeId` | Auth/MCP actor + CSRF | Missing | 4 |
| Nodes | `DELETE .../nodes/:nodeId?cascade=&hard=` | Auth/MCP actor + CSRF | Missing | 4 |
| Nodes | `POST .../nodes/:nodeId/restore` | Auth/MCP actor + CSRF | Missing | 4 |
| Nodes | `POST .../nodes/:nodeId/children` | Auth/MCP actor + CSRF | Missing | 4 |
| Nodes | `GET .../nodes/:nodeId/children` | Auth/MCP actor | Missing | 4 |
| Nodes | `GET .../nodes/:nodeId/descendants` | Auth/MCP actor | Missing | 4 |
| Nodes | `GET .../nodes/:nodeId/ancestors` | Auth/MCP actor | Missing | 4 |
| Nodes | `POST .../nodes/:nodeId/move` | Auth/MCP actor + CSRF | Missing | 4 |
| MCP transport | `ALL /mcp` (Streamable HTTP; currently exposes `referenzo_whoami` with `context:read`) | MCP agent credential | Out of REST UI scope; document connection config | 5 / docs |

**Total REST routes:** 65 REST endpoints plus the `/mcp` transport and dev `/openapi.json`.

### 5.3 Key contract details for implementation

- **Auth register:** body `{full_name, display_name?, email, password}`; 201 `{user_id, email_verification_required: true}`. No session cookies are set by register.
- **Auth login / refresh:** 200 `{user_id, session_id}`; set cookies `rfz_session` (HttpOnly, `/`), `rfz_refresh` (HttpOnly, `/api/v1/auth`), `rfz_csrf` (JS-readable, `/`). Login returns 403 for unverified/pending/inactive users and 401/429 for bad credentials/lockout.
- **Auth verify/resend/forgot/reset:** verify-email `{token}` → `{verified: true}`; resend `{email}` → `{accepted: true}`; forgot `{email}` → `{accepted: true}`; reset `{token, new_password}` → `{password_reset: true}` and clears cookies. Response shapes for forgot/resend are intentionally enumeration-safe.
- **Account actions:** change-email `{new_email}` → `{verification_sent: true}`; logout `{logged_out: true}`; logout-all `{logged_out_all: true}`; deactivate `{deactivated: true}`; delete account `{deleted: true}`; these clear cookies (except change-email).
- **Profile:** `PersonalAccountDTO` includes `user_id, email, email_verified, full_name, display_name, username?, phone_number?, phone_verified, profile_image?, address? {country_id, country_name?, state_id, city_id, postal_code, street_line}, created_at, updated_at`.
- **Workspaces:** `WorkspaceDTO` `{id, name, slug, description, owner_id, my_role, created_at, updated_at}`; `my_role` ∈ `owner|admin|member|viewer`. Create requires verified email and returns 201. Invite accepts `role: admin|member|viewer` (not `owner`). There is no update/delete workspace, leave, remove-member, or list-invitations endpoint.
- **Agents:** create returns 201 `{agent, secret}` where `secret` is a one-time `rfz_mcp_*` value; rotate does the same. Agent `scopes` allowed values: `context:read`, `context:write`, `nodes:inspect`, `nodes:write`, `search:query`, `assets:read`, `mcp:invoke`; default on create when scopes omitted: `context:read`, `nodes:inspect`, `search:query`. Create fields: `name, description, category, catalog_slug, avatar_url, transport (stdio|http_loopback), symbol_key (orbit|hexagon|prism|pulse|nodes|shield), accent_color, animated, scopes`. Revoke returns `{revoked: true, id}`. Credential default expiry is 90 days; the frontend must present the secret once and never persist it.
- **Context Spaces:** create body `{name (2–100), slug?, description?, icon?, color?, sort_order?}`; 201 returns DTO with nested `graph {id, context_space_id, workspace_id, graph_version, created_at, updated_at}`. List returns an array, `?include_archived=true` includes archived. `PATCH` accepts `{name?, slug?, description?, icon?, color?, sort_order?}`. `DELETE` archives and returns the DTO. There is no restore, reorder, or permanent delete endpoint.
- **Nodes:** all paths sit under `/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes`. Create request `{node_type, name, slug?, description?, position_x?, position_y?, width?, height?, sort_order?, metadata?}`; `node_type` ∈ `requirement|documentation|design|rule|reference|feature`; max depth 32. List query supports `parent_id`, `roots_only`, `include_archived`, `node_type`, `limit` (max 500, default 100), `offset`, returning `{items, total, limit, offset}`. Bulk positions request `{nodes: [{id, position_x, position_y, width?, height?}]}` (1–500 items) -> `{updated_count, skipped_count}`. Delete defaults to archive; `cascade=true` handles children; without cascade deleting/archiving a parent with active children returns 409; `hard=true` hard-deletes and returns `{deleted: true}` (with cascade still required for children). Restore returns the DTO. Move `{parent_id?, sort_order?}` returns the DTO. Node DTO fields: `id, graph_id, context_space_id, parent_id, node_type, name, slug, description, position_x, position_y, width?, height?, sort_order, depth, path, metadata, status, created_by, created_by_type, created_at, updated_at, archived_at?`.
- **Observatory SSE:** `GET /workspaces/:workspaceId/observatory/events`; supports `Last-Event-ID` header or `?last_event_id=`; emits `connected` then `agent_event` events with heartbeat (~20s). Existing hook already handles replay/dedupe/reconnect.
- **Agent execution rule:** backend authorization is authoritative. UI role checks are only for clarity; every mutation must handle 401/403/404/409/422 errors from the server.

### 5.4 Backend capability gaps (frontend cannot invent these)

| Target capability | Backend status | Consequence / needed decision |
| --- | --- | --- |
| Node edges / constraints / relationships (typed links) | **Not implemented**; only tree hierarchy (`parent_id`, move, ancestors/descendants) and free-form `metadata` | Canvas Phase 4 ships nodes and hierarchy only. Typed edges/constraints require backend design + explicit approval before frontend work; do not fake edges client-side |
| Canvas viewport persistence / graph viewport table | **Not implemented**; graph has `graph_version` only | Persist viewport as a local UI preference keyed by workspace/space/graph, or add backend endpoint with approval |
| Rich node content / editor document | **Not implemented**; only `description` + arbitrary JSON `metadata` | No Tiptap dependency yet. Define content contract/backend field before adding rich text editing |
| Node groups / color / appearance beyond metadata | **Not implemented** (arbitrary metadata only; `icon/color` exists on Context Space) | Keep node styling derived from typed `node_type`; do not assume metadata keys without a published schema |
| Workspace update/delete, leave, remove/update member, invitation list/revoke | **Not implemented**; only list/create/get/members/invite/accept | Workspace settings UI limited to what exists: view, members, invite |
| Context Space unarchive/restore, permanent delete, reorder bulk endpoint | **Not implemented**; archive only, sort order editable via PATCH | Show archived state; no restore/reorder UI until supported |
| Billing, plans, subscriptions, usage, invoices | **Not implemented** | No billing/usage pages or placeholder fake numbers. Either omit or show an honest "not available" state with explicit approval |
| Device management beyond sessions | **Not implemented**; `GET /sessions` is the device/session source | Label the area "Sessions & devices" based on session DTO (`device_label`, IP, user agent, current) |
| Password change while signed in | **Not implemented**; only forgot/reset password flow | Security page links to forgot/reset flow; no current-password change form |
| Permissions/scope catalog endpoint | **Not implemented**; scopes are hardcoded server-side (`allowedMcpScopes`) | Client may mirror the known scope list as a typed constant; flag contract drift risk and prefer a future catalog endpoint |
| Slug lookup endpoints | **Not implemented**; routes are UUID-based, DTOs carry `slug` | Use canonical UUID URLs (validated) and display slugs; slug-addressable URLs require backend support |
| OpenAPI consistency | **Stale** for geography paths (router differs from generated spec) | Treat router/controllers as source of truth; request OpenAPI update separately; do not scrape stale docs into frontend code |
| `GET /observatory/events` semantics | Implemented; SSE event payload includes optional connection/session fields | Preserve current parser; validate with Zod; close `EventSource` on workspace change/unmount/logout |
| `/mcp` tool surface | Only `referenzo_whoami` active | MCP connection/config UI should state the actual tool and scopes; do not advertise capabilities not present |

---

## 6. Authentication integration report

Detailed flows and checklists are in [`authentication.md`](./authentication.md). Summary:

### 6.1 Backend contract (authoritative)

- **Session cookies:** `rfz_session` HttpOnly, `Path=/`, Expires at session expiry; `rfz_refresh` HttpOnly, `Path=/api/v1/auth`, Expires at refresh TTL; `rfz_csrf` non-HttpOnly, `Path=/`, Expires at session expiry. `COOKIE_SECURE=true` required in production; `COOKIE_SAMESITE` defaults to `Lax` locally.
- **Auth middleware:** cookie session validation via DB on every request; state-changing methods require `X-CSRF-Token` equal to the session's CSRF token (constant-time compare). JWT `Authorization: Bearer` is also accepted by the middleware (useful for tests/automation, not the browser session flow). Missing/invalid session → 401 `UNAUTHORIZED`; bad/missing CSRF → 403 `FORBIDDEN`.
- **Login:** unverified email, pending status, or inactive account → 403 with message (unverified message: "Please verify your email address before signing in"); wrong credentials → 401; lockout/rate limit → 429. Successful auth sets all three cookies and returns `user_id`, `session_id`.
- **Refresh:** requires the `rfz_refresh` cookie; no body; rotates/validates via session service. If the refresh cookie is missing, `AuthController.Refresh` returns 401 immediately **without calling `clearAuthCookies`**; on `Service.Refresh` failure, it clears all auth cookies and returns 401. Public route so no CSRF header needed; browser sends cookie only to `/api/v1/auth/*`. Note `rateLimit` applies to `/auth/refresh` (20 req/min default per IP).
- **Register:** 201, does not sign in; client must show "check your email" state and offer resend verification.
- **Email verification:** `POST /auth/verify-email {token}`; backend `SMTPMailer.SendVerificationEmail` currently emails only the raw token (no URL). `/verify-email` must support a pasted token as well as optional `?token=`. Resend `{email}` always returns `{accepted: true}` to avoid enumeration.
- **Password reset:** forgot always `{accepted: true}`; `SMTPMailer.SendPasswordResetEmail` currently emails only the raw token (no URL). `/reset-password` must support a pasted token as well as optional `?token=`. Reset takes `{token, new_password}`, revokes all sessions server-side, clears cookies.
- **Logout:** revokes current session and clears cookies. `logout-all`, `deactivate`, `delete account` revoke sessions and clear cookies; `change-email` requests verification email to the new address (does not clear cookies).
- **Workspace authz:** workspace endpoints resolve membership/role server-side; inactive membership → 403; creating a workspace requires verified email; workspace invite role is `admin|member|viewer`.
- **MCP/Context Space authz:** human cookie/CSRF or MCP agent credential via actor middleware; MCP agents have scopes; backend enforces capabilities (`context_space.*`, `canvas.*`, workspace/agent permissions). UI must never treat client-side role checks as authorization.

### 6.2 Current frontend state

- `GET /profiles/me` acts as session probe and profile source. Logout clears only `["me"]` (and `api.logout` cancels in-flight non-background requests + clears inspector logs). No redirect/navigation on logout besides React re-render to `AuthPage`.
- Axios sets `withCredentials: true`; reads `rfz_csrf` cookie and attaches `X-CSRF-Token` on POST/PUT/PATCH/DELETE. This works with relative `/api/v1` dev proxy.
- No refresh-on-401 handling; when session expires, all authenticated queries fail and the app stays stuck with errors until reload (API returns 401).
- Auth UI covers login/register only; no verify-email, resend, forgot-password, reset-password, change-email, logout-all, deactivate/delete UI. 403 unverified login is shown as raw `ApiClientError` text.
- No route guards/return-to URLs; no cache purge for account data on identity change.

### 6.3 Target integration requirements

1. **Auth bootstrap and session freshness:** `authKeys.me()` query fetches `/profiles/me` with `retry: false`, `refetchInterval: false`, `staleTime: 30_000` (`SESSION_REVALIDATION_STALE_MS`), `refetchOnWindowFocus: true`, `refetchOnReconnect: true`, observed by `useSession()` in the authenticated layout; global `refetchOnWindowFocus` stays false and there is no polling. Route guards use `queryClient.ensureQueryData` in `beforeLoad`, consulting the coordinator's non-persistent `unknown | authenticated | anonymous` status to avoid duplicate probes/probe loops. Network/5xx/429/timeout or `CONTRACT_ERROR` shows a retryable error state — never an automatic sign-in redirect for a temporarily unhealthy backend. A transient revalidation failure keeps the cached session.
2. **Single-flight refresh and definitive failure:** on 401 from an authenticated endpoint (excluding `/auth/*` public/refresh actions), one shared refresh promise calls `POST /auth/refresh`; concurrent 401s await it; on success retry the original request exactly once. Only refresh HTTP 401 or retry-after-success 401 is a **definitive auth failure**. A malformed 2xx refresh payload is `CONTRACT_ERROR` (no logout/cleanup/redirect); network/5xx/429/timeout during refresh is retryable (keep session/cache, no logout). Never loop. A retry 401 notifies definitive failure without a second refresh.
3. **Boundary between HTTP and app state:** `services/http/*` must not import TanStack Query/QueryClient, Zustand, router, or SSE code. The app composition root injects `onDefinitiveAuthFailure({reason, requestPath, isSessionProbe})` and `onIdentityMismatch`; the HTTP layer only reports. `app/auth/session-coordinator.ts` owns `resetSession`, deduped/idempotent: cancel queries (`queryClient.cancelQueries()`), cancel non-background non-Query requests, close SSE, `queryClient.clear()`, reset per-account UI stores, navigate once. No protected data renders while unauthenticated.
4. **Redirects:** authenticated layout `beforeLoad` redirects unauthenticated users to `/sign-in?redirect=<safe internal path>`; guest layout redirects authenticated users away from sign-in/sign-up; after login go to validated `redirect` search param or `/workspaces`. Probe-triggered definitive failure marks coordinator anonymous without navigation (the guard decides); non-probe definitive failure navigates once. Explicit logout navigates `/sign-in`; protected-route failure navigates `/sign-in?redirect=...`. Reject external/protocol-relative/backslash redirect targets.
5. **Logout / identity change cleanup:** explicit logout/logout-all/deactivate/delete success and reset-password session revocation run the coordinator cleanup above (not just clearing `["me"]`). Logout network/5xx failure keeps the session view and shows a retryable error. Auth failure intentionally discards dirty canvas state because the session can no longer authorize a save. Appearance preferences remain device-level.
6. **Cross-account/workspace cache isolation:** every private query key includes the authenticated `userId` namespace (`userKeys.all(userId)`); workspace resources include `workspaceId` beneath it; public reference keys are user-free. `queryClient.clear()` is mandatory on identity reset, and sequential-user tests prove one tab never shows another user's cached data. Never render cached workspace data after 403/404; route loaders validate membership by fetching workspace data. If refresh returns a different valid `user_id` than cached, `onIdentityMismatch` triggers a full reset before new data is used/rendered.
- **Email token handling:** `/verify-email`, `/reset-password`, and `/invitations/accept` must all support a **pasted token** plus an optional `?token=` query param because all three templates in `backend/internal/platform/mailer/mailer.go` currently email only raw tokens (no frontend URLs). When `?token=` is present: read and validate immediately, remove it from browser history via URL replacement, submit without logging or persisting, and exclude from analytics/error reports/diagnostics. Set `Referrer-Policy: no-referrer` on authentication/token-bearing pages. Adding URLs to any email requires an approved backend change.
8. **Email verification/reset UX:** `/verify-email` consumes a `?token=` via an explicit `useMutation` guarded against StrictMode double invoke (or submits a pasted token), showing success/expired/error and resend; unverified login 403 directs to resend/verification guidance. Forgot/reset use generic enumeration-safe success messaging; reset submits `{token, new_password}`, runs coordinator cleanup, and redirects to `/sign-in`.
9. **Secrets:** MCP agent secrets in create/rotate responses are displayed once in transient state and never persisted in cache/localStorage/URLs/logs; verify redaction covers `secret`, tokens, and passwords.
10. **CSRF and cookies:** retain cookie-based auth (no JWTs in localStorage). Phase 1 target is hosted web `app.referenzo.xyz` with `/api` reverse-proxied same-origin and relative `/api/v1`; keep `withCredentials: true`, read `rfz_csrf` per request, never write cookies. If production is actually split-origin, reopen cookie `Domain`/`SameSite`/`Secure`/CORS verification before Phase 1 exit. Desktop Wails behavior is verified in the follow-up gate (after Phase 1, before Phase 3); any desktop proxy/embedded-serving change requires approval.
11. **Security tests:** single-flight refresh + retry-once; definitive vs `CONTRACT_ERROR` vs transient refresh outcomes; HTTP-layer import boundary test; coordinator idempotence/cleanup/navigation; probe vs non-probe failure; CSRF header only on state-changing requests; session freshness; userId-scoped query keys and sequential-user isolation; backend-enforced 403 shows permission error, not stale data.

---

## 7. Proposed final folder architecture

Principles: vertical feature modules, thin app shell, one HTTP/service layer, server state in TanStack Query, UI state in Zustand/URL, tokens separate from components. **Create folders only when they contain code**; do not scaffold empty `edges`/`billing` directories.

```text
apps/frontend/
  .storybook/                         # preview/decorators; remove density, add router/query decorators as needed
  scripts/storybook.mjs
  src/
    main.tsx                          # mounts providers + router
    app/
      providers.tsx                   # QueryClientProvider, RouterProvider, ErrorBoundary, theme/motion bootstrap
      router.tsx                      # code-based route tree, router context (queryClient)
      query-client.ts                 # QueryClient factory/defaults
      auth/
        session-coordinator.ts        # app-owned resetSession (cancel queries/non-Query/SSE, clear cache, UI reset, navigate once); injected into HTTP
      guards/
        resolve-session.ts            # ensureQueryData authKeys.me (30s stale, focus/reconnect), coordinator status
        require-auth.tsx              # beforeLoad session guard + redirect
        require-guest.tsx
        require-workspace.tsx         # loads/validates workspace membership
      layouts/
        app-shell-layout.tsx          # authenticated workspace layout
        canvas-layout.tsx             # full-viewport editor shell (floating chrome, no sidebars)
        auth-layout.tsx
        dev-layout.tsx                # dev-only layout; registered only under import.meta.env.DEV
      config/
        env.ts                        # centralized VITE_API_BASE_URL + runtime platform validation + DEV gates
        constants.ts
    features/
      auth/                           # sign-in/up, verify-email, forgot/reset, invitation acceptance
        components/ hooks/ schemas.ts api.ts
      workspaces/                     # picker/list/create, workspace context, members, invite
        components/ hooks/ api.ts schemas.ts
      context-spaces/                 # space list/switcher, create/edit/archive
        components/ hooks/ api.ts schemas.ts
      canvas/                         # React Flow wrapper, custom nodes, docks, inspector shell
        components/
          canvas-editor.tsx
          node-types/                 # requirement/documentation/design/rule/reference/feature
          docks/                      # floating left dock, floating bottom dock
          inspector/                  # context-sensitive right inspector
        hooks/                        # controlled viewport/node state, serialized position autosave + dirty generations, keyboard shortcuts
        stores/                       # ephemeral canvas UI state (selection derived from URL, panels)
        persistence.ts                # local viewport preference (optional, client-only)
      nodes/                          # node forms, hierarchy move/create-child/archive/restore actions
        components/ hooks/ api.ts schemas.ts
      agents/                         # agent registry, create/rotate/revoke, scope editor, identity assets
        components/ hooks/ api.ts schemas.ts identity/ catalog/
      observatory/                    # live activity, connections, summaries, SSE (preserved hooks moved here)
        components/ hooks/ api.ts observatoryHelpers.ts mcpConfig.ts
      account/                        # profile, address, security, email change, deactivate/delete
        components/ hooks/ api.ts schemas.ts
      sessions/                       # sessions/devices list & revoke
        components/ hooks/ api.ts
      settings/                       # appearance (no density), workspace settings (available fields only)
        components/ hooks/
      dev/                            # dev-only diagnostics (/dev/diagnostics: API log/health), registered only under import.meta.env.DEV, excluded from prod nav
    components/
      ui/                             # shadcn-generated primitives, restyled zero-radius standard
      shared/                         # PageHeader, EmptyState, ErrorState, ConfirmDialog, CopyButton, etc.
      mcp/                            # preserved avatar/profile/status components (restyled)
    services/
      http/
        client.ts                     # Axios instance, credentials, CSRF interceptor, error normalization, injected auth callbacks
        refresh.ts                    # single-flight refresh + retry-once; HTTP 401 definitive, malformed 2xx CONTRACT_ERROR, transient retryable
        cancellation.ts               # in-flight map, isCancelledError, cancelPendingRequests (non-Query/imperative/reset only)
        redaction.ts                  # redactSensitivePayload
      api/
        auth.ts profiles.ts sessions.ts geography.ts workspaces.ts
        agents.ts observatory.ts context-spaces.ts nodes.ts health.ts catalog.ts
      sse/                            # EventSource factory/lifecycle helper if shared
    stores/
      appearance-store.ts             # theme/transparency/reducedMotion only (no density)
      dev-log-store.ts                # dev-only, non-persistent, not navigation state
    hooks/
      useDebouncedValue.ts
      useDebouncedCallback.ts
      useReducedMotion.ts
    lib/
      debounce.ts
      platform.ts
      motion.ts                       # GSAP plugin registration + scoped helpers
      utils.ts
    styles/
      tokens.css                      # primitives + semantic grayscale tokens + fixed geometry
      themes.css                      # light/dark semantic overrides
      foundations.css                 # base typography, focus, scrollbars (canvas-safe)
      motion.css                      # reduced-motion and shared keyframes (avatar keyframes here)
      global.css                      # Tailwind import + layer composition
    types/                            # cross-domain shared types only (no duplicate API DTOs)
    assets/
      mcp-agents/catalog/ (39 SVGs) manifest.json
      mcp-agents/fallback/MiniAgentAvatar.tsx
      hero.png                        # story fixture only, or replace later
```

### Architecture rules

- `app/` may import from `features/`, `components/`, `services/`, `stores/`, `lib/`; features must not import from `app/` or another feature's internals. Cross-feature reuse goes through `components/shared` or services.
- API DTO schemas and inferred types live in `services/api` (or feature `schemas.ts` for request/form schemas that are private to the feature), never duplicated between `observatoryApi.ts` and feature code.
- Route files/layouts compose features; feature UIs do not call Axios directly; they call typed service functions through Query hooks.
- `services/http/*` never imports QueryClient, Zustand, router, or SSE code; the app composition root injects auth-failure/identity-mismatch callbacks and the coordinator owns cleanup/navigation.
- Canvas feature is the only place importing `@xyflow/react`; other features may link to canvas URLs but not manipulate React Flow state.
- No `useEffect`-based auth gating in components; guards are route-level.
- Environment access is centralized (`app/config/env.ts`); no direct `import.meta.env` scattered in features.
- Dev-only health/API-log diagnostics are not imported by product pages and are not in production navigation; `/dev/style-guide` is removed in Phase 2.
- Only `features/edges` and `features/billing` are anticipated future modules; add them only when backend APIs exist. Mobile/desktop share the same feature code.

See [`architecture.md`](./architecture.md) for provider tree, shell geometry, and canvas data flow.

---

## 8. Dependency changes required

### 8.1 Commands (to run in Phase 1, after approval)

Run from `apps/frontend` using pnpm 12.30.1 and resolve compatible versions at install time; **do not upgrade existing packages as part of adding these**:

```bash
pnpm add @tanstack/react-router @xyflow/react
pnpm add -D @testing-library/react @testing-library/user-event @testing-library/jest-dom jsdom @playwright/test
```

Conditional — **test first:** run Storybook 11 with the current TypeScript 7 setup and record the actual outcome. Only if a measured failure blocks Storybook work, and after explicit approval, install side-by-side packages:

```bash
pnpm add -D @typescript/native
pnpm add -D typescript@npm:@typescript/typescript6
```

(Verify the exact Storybook-recommended side-by-side setup before running; the goal is a working Storybook compiler API without downgrading the app's TypeScript 7 build or breaking `tsc -b`.)

### 8.2 Dependency change table

| Package | Change | Phase | Reason / risk |
| --- | --- | --- | --- |
| `@tanstack/react-router` | **Add (prod)** | 1 | Required routing, loaders, guards, typed search/params |
| `@xyflow/react` | **Add (prod)** | 1 (installed) / used in 4 | Required infinite canvas. Verify React 19 compatibility at install; render nodes only initially |
| `@testing-library/react` | **Add (dev)** | 1 | Component/hook tests with jsdom |
| `@testing-library/user-event` | **Add (dev)** | 1 | Realistic form/pointer interaction tests |
| `@testing-library/jest-dom` | **Add (dev)** | 1 | DOM matchers |
| `jsdom` | **Add (dev)** | 1 | DOM environment for Vitest unit project (no need to use browser mode for all component tests) |
| `@playwright/test` | **Add (dev)** | 1/7 | E2E specs, auth/canvas flows; currently only `playwright` library is installed for browser-mode Vitest |
| Storybook TS 6 side-by-side packages | **Conditional dev — test first** | 1/2 | Only after testing Storybook 11 on TS 7 and measuring a blocking failure; explicit approval; must not break `tsc -b` |
| Existing dependencies | **Keep** | — | No mandatory removals in Phase 1. Re-evaluate `cmdk`, `slider`, and unused Radix primitives only after replacement UI proves they are unnecessary |
| Tiptap / rich-text editor | **Do not add now** | — | No backend rich-content field/endpoint |
| Billing/Stripe libs | **Do not add** | — | No backend |
| Additional state/HTTP libs | **Do not add** | — | TanStack Query + Zustand + Axios service layer suffice; avoid duplicate fetch clients |

### 8.3 Config updates required alongside installs

- `vite.config.ts`: keep the code-based route tree (no TanStack Router plugin needed) so guards/query context stay explicit and testable. Keep existing `/api`, `/openapi.json`, `/mcp` proxies. Phase 1 target is hosted web with same-origin `/api`; runtime API base comes from centralized `app/config/env.ts` (default relative `/api/v1`).
- `vitest.config.ts`: add jsdom DOM project / setup file for RTL; fix `prefer-vite-plus-imports` errors or document the waiver; keep `storybook` browser project. Test Storybook 11 + TS 7 first and record the result.
- `package.json` scripts: add `test:e2e` (Playwright), `test:unit`, `test:storybook`, `lint`, `typecheck`; ensure `vp test` continues to work.
- `playwright.config.ts`: local dev server + backend orchestration strategy (may use a test user seeded via backend test helper or existing seed command; do not hardcode production credentials).
- `components.json`: revisit `"style": "base-mira"` in Phase 2 so future shadcn additions do not reintroduce density-rounded defaults or conflicting tokens.
- `.storybook/preview.tsx`: remove density globals/decorator; apply appearance store with new shape; add QueryClient/Router decorators for feature stories.

---

## 9. Risks and unresolved questions

| # | Risk / question | Severity | Impact | Proposed direction / decision needed |
| --- | --- | --- | --- | --- |
| 1 | **Backend gaps vs. target product** (typed edges/constraints, rich node content, workspace lifecycle, billing/usage, space restore/reorder, slug lookup) | High | Some envisioned UI cannot be built without inventing data or changing backend APIs | **Adopted default:** ship only what exists; nodes-only canvas (no fabricated edges); billing/usage omitted; unsupported workspace/space/node operations omitted. Any backend additions require explicit approval and are not faked |
| 2 | **UUID vs. slug URLs** | Medium | Proposed human-readable slug routes do not exist server-side | **Adopted default:** UUID route params validated with Zod; slugs are display-only. Slug URLs require approved backend get-by-slug endpoints |
| 3 | **Cross-origin/desktop cookie + CSRF behavior** | High | Refresh cookie path `/api/v1/auth`, `SameSite`, `Secure`, CORS, and `rfz_csrf` readability can break if API is on another origin | **Adopted default:** Phase 1 targets hosted web `app.referenzo.xyz` with same-origin `/api` reverse proxy and relative `/api/v1`; confirm production proxy before Phase 1 exit. Desktop Wails base URL (`http://<addr>/api/v1` cross-origin), missing `platform.ts` bridge, and cookie/CSRF behavior are verified in a follow-up gate after Phase 1 and before Phase 3; any desktop proxy/embedded-serving change needs approval |
| 4 | **Session expiry, refresh race, and freshness** | High | No refresh-on-401 today; naive refresh causes request storms, loops, or false logouts on transient failures; stale profile after revocation | **Adopted default:** single-flight refresh + retry-once; only refresh HTTP 401 or retry-after-success 401 is definitive; malformed 2xx refresh is `CONTRACT_ERROR`; network/5xx/429/timeout is retryable and keeps session/cache; `authKeys.me()` uses 30s stale window + focus/reconnect revalidation, no polling, transient revalidation keeps session. Tests required |
| 5 | **Cross-account/workspace cache leakage** | High | Query cache is not purged on logout today; same-tab user switch could show old data briefly | **Adopted default:** every private query key includes `userId`; workspace resources include `workspaceId`; coordinator `resetSession` calls `queryClient.clear()` and resets per-account UI; sequential-user test in one app instance proves isolation |
| 6 | **Lenis/GSAP conflict with React Flow** | High | Global Lenis wheel interception/scroll smoothing breaks canvas pan/zoom and performance | Never initialize Lenis on canvas routes; scope smooth scroll to public/editorial pages; disable on canvas; test wheel zoom and touch pan under reduced-motion toggles |
| 7 | **Density vs. shadcn `base-mira` style** | Medium | Regenerating primitives with `base-mira` reintroduces old radius/spacing assumptions | Phase 2 changes `components.json` style/baseColor or decouples tokens from shadcn presets; verify generated components have zero-radius standard and only floating controls are pill-shaped |
| 8 | **Storybook + TS 7 compatibility & lint baseline** | Medium | Storybook may fail type analysis; `vp lint` already reports 2 errors/several warnings | Test Storybook 11 with current TS 7 setup first and record actual result; side-by-side TS 6 only on measured failure + approval; fix lint findings; set exit gate "0 lint errors, warnings triaged" |
| 9 | **OpenAPI drift / health schema mismatch** | Medium | Contract codegen or docs may mislead; current `healthSchema` doesn't cover all returned fields | Router/controllers/tests are source of truth; fix client schemas to match; request synchronized OpenAPI separately (no backend change without approval) |
| 10 | **Canvas scope on touch/mobile and accessibility** | Medium | Dense floating docks + keyboard-only node editing need deliberate design; canvas apps often fail on small screens | **Adopted baseline:** mobile supports pan/zoom and node inspection via overlay inspector; full mobile editing scope decided before Phase 4. Keyboard recipes, focus order, ARIA labels, reduced motion, and 44px touch targets tested in Phase 4/7 |
| 11 | **Offline / "local-first" semantics** | Medium | Could be interpreted as offline write queue/sync, which the backend does not support | Phase 1 is **hosted-web-first** (`https://app.referenzo.xyz`, same-origin `/api` proxy, independent Go backend, PostgreSQL in production). Wails desktop is a separate future target verified in Phase 1a. No offline write queue/sync exists |
| 12 | **Public website hosting model** | Low (deferred) | Same SPA cannot trivially serve two hostnames with distinct IA | Decide in Phase 8: separate app/entry or hostname-aware router split; do not couple app routes to marketing URLs now |
| 13 | **Role/permission UI fidelity** | Medium | Workspace `my_role` is coarse; backend capability model defines finer permissions, some endpoints/role mappings not exposed as a catalog | Derive affordance hints from `my_role` + API errors, but always trust backend 403; avoid over-promising hidden actions |
| 14 | **MCP secret handling** | High | One-time secret in create/rotate response can leak into logs/cache/persistence | Show once in transient state/modal; never persist; verify redaction; exclude from API log payloads; clear on close/navigation |
| 15 | **Legacy dev tooling value** | Low | `/dev/style-guide`, Overview health diagnostics, and API inspector may still be used by the team | **Adopted default:** `/dev/style-guide` removed in Phase 2 once Storybook covers the system; health/redacted API log retained only under dev-only `/dev/diagnostics` (registered only when `import.meta.env.DEV`, never in production navigation) |
| 16 | **Data already created by tests/seeds** | Low | Seed/test users may be unverified/old-role variants | Use test fixtures; confirm seeded dev account verification state before E2E |
| 17 | **Canvas position autosave ordering and reconciliation** | High | Multiple drags during an in-flight save can let stale responses overwrite newer positions; backend `BulkUpdatePositions` does not acquire `lockGraphTx`, does not check `RowsAffected`, and does not bump `graph_version`; navigation/close can lose unsaved positions | Serialized one in-flight positions `PATCH` per graph; deduplicate IDs client-side; per-node dirty generations incremented on edits; debounce 350–500ms after drag stop; chunks ≤500 unique items; treat `skipped_count` on matching aggregate counts as already persisted (refetch only on reconciliation failure); visible pending/saving/saved/failed + retry; navigation blocker + explicit discard; `beforeunload` warning. Backend `lockGraphTx`, `RowsAffected`, and concurrent archive/delete coordination require separate approval |
| 18 | **Large graph rendering performance** | High | Loading/rendering hundreds or thousands of nodes can stall pan/zoom; pagination alone is insufficient; performance must be measured, not assumed | Use viewport culling (`onlyRenderVisibleElements` or equivalent), memoized node types/components, lightweight DTOs, progressive bounded loading (limit ≤500); measure with a generated test fixture; fall back to client-side windowing and/or request a backend viewport/bounds query only with explicit approval |
| 19 | **Session freshness and transient revalidation** | Medium | Returning to a tab after session revocation could show stale profile data; a transient network error during revalidation must not falsely sign out | `authKeys.me()` stale window 30s + `refetchOnWindowFocus`/`refetchOnReconnect`, observed in authenticated layout, no polling; transient failure keeps cached session and surfaces retryable error; only definitive 401 goes through coordinator cleanup |

### Adopted decisions (from review)

1. **Phase 1 target:** hosted web `app.referenzo.xyz` with same-origin `/api` reverse proxy (relative `/api/v1`) and centralized runtime config; desktop Wails verification is a follow-up gate after Phase 1 and before Phase 3.
2. **Routes:** UUID canonical routes (`/workspaces/$workspaceId/context-spaces/$spaceId?node=<uuid>`), slugs display-only.
3. **Dev diagnostics:** `/dev/diagnostics` retained as dev-only route under `import.meta.env.DEV`; `/dev/style-guide` removed in Phase 2.
4. **Storybook + TS 7:** test current setup first and record result; side-by-side TS 6 only on measured failure + approval.
5. **Canvas scope:** nodes-only graph with hierarchy; no fabricated edges; typed edges/constraints require an approved backend contract.
6. **Billing/usage:** omitted until backend support exists; no placeholder fake values.
7. **Auth boundary, refresh outcomes, session freshness, cache isolation, cancellation ownership, canvas autosave/generations/skipped-chunk refetch/navigation blocker, large-graph culling:** as specified in the revision summary and §6.3 plus [`state-management.md`](./state-management.md).
8. **Invitation acceptance:** pasted token + optional `?token=`; backend email currently sends raw token only.
9. **Mobile canvas baseline:** pan/zoom/inspect with overlay inspector; full editing decision before Phase 4.

### Remaining confirmations

1. **Production proxy & backend config:** confirm `app.referenzo.xyz` serves `/api/*` same-origin via reverse proxy. Per `backend/internal/platform/config/config.go`, mandatory outside dev/test are `COOKIE_SECURE=true`, explicit non-wildcard `CORS_ORIGINS`, and `TRUSTED_PROXIES` when `TRUST_PROXY=true`. `TRUST_PROXY` itself is not unconditionally required by `Config.Validate()`, but enabling it with explicit `TRUSTED_PROXIES` is operationally important for client IP attribution and rate limiting. Default to host-only `COOKIE_DOMAIN` unless cross-subdomain cookies are intentionally required.
2. **Desktop follow-up gate (Phase 1a — after Phase 1, before Phase 3; may run alongside Phase 2):** verify Wails WebView origin, the expected `window.__referenzoDesktop.GetAppInfo` bridge (not defined by current desktop code), and cross-origin cookie/CSRF behavior; approve any desktop same-origin `/api` proxy or embedded serving change before implementation.
3. **Backend email URLs (before Phase 1/3 if URL links desired):** `SMTPMailer` currently emails raw tokens only for verification, password reset, and workspace invitations. Confirm whether any email should contain a working frontend URL; otherwise all three flows support pasted tokens + optional `?token=` with immediate URL replacement and `Referrer-Policy: no-referrer`.
4. **Cross-tab auth sync (recommended for Phase 1):** implement `BroadcastChannel` (with safe fallback) to propagate identity-transition events only (logout/account change, never credentials/tokens) so each tab independently revalidates its session without infinite loops.
5. **Storybook restore vs. remove:** `.storybook/` was deleted in `4cad10c`; explicitly decide whether to restore or remove Storybook during Phase 1/2 (do not assume it is functional today).
6. **Backend `BulkUpdatePositions` hardening (requires separate approval):** coordinate transaction locking (`lockGraphTx`), check `RowsAffected`, and handle concurrent archive/delete operations consistently with other graph mutations.
7. **Mobile full-editing scope (before Phase 4).**

---

## 10. Sequential implementation plan

Each phase follows the reporting protocol: objective, relevant code, implementation, tests, run quality checks, actual results, unresolved issues, next phase. UI-only completion is never claimed when backend integration or real behavior is missing.

| Phase | Objective | Key deliverables | Tests / exit gate |
| --- | --- | --- | --- |
| **Phase 0** (done for review) | Audit + replacement plan, revised after review | This report + companion docs | Reviewed; adopted decisions and remaining confirmations recorded; **no code changes** |
| **Phase 1 — Foundation, routing, auth boundary, service layer (hosted web)** | Replace tab shell with TanStack Router app shell skeleton and harden API/auth infrastructure for hosted web | Confirm same-origin `/api` proxy assumption; install approved deps; centralized `app/config/env.ts`; `app/providers.tsx`, `query-client.ts`, code-based route tree; `app/auth/session-coordinator.ts`; split `http` client into cancellation/redaction/refresh modules with injected auth callbacks only; typed `services/api/*`; Zod-validated params/search; auth flows sign-in/up/verify/resend/forgot/reset; `resolveSession` guards with coordinator status + 30s `me` freshness + focus/reconnect revalidation; single-flight refresh with definitive/`CONTRACT_ERROR`/transient distinctions; `userId`-scoped query keys; `queryClient.clear()` on identity reset; cancellation ownership; fix baseline lint errors; delete `App.css`/starter assets only if unused; add RTL/jsdom setup; record Storybook TS 7 test result | Unit/component tests: HTTP boundary import check, refresh single-flight/retry-once + outcome distinctions, probe vs non-probe failure, coordinator cleanup/idempotence, CSRF header, guards/open-redirect, session freshness, `userId` keys and sequential-user isolation, cancellation ownership; existing 18 tests pass; `tsc -b` 0 errors; `vp lint` 0 errors; Storybook + TS 7 result recorded. Real-backend verification: deep links, sign-in, session persistence/focus revalidation, refresh, logout. Exit: no monolith `App.tsx`; hosted web auth/session/refresh/logout verified against real backend |
| **Phase 1a — Desktop Wails follow-up gate** (after Phase 1, before Phase 3; may run alongside Phase 2) | Verify desktop runtime/cookie behavior before backend-dependent Phase 3 workspace flows | Confirm Wails WebView origin; confirm whether `window.__referenzoDesktop.GetAppInfo` bridge exists or what the actual generated binding is; verify cross-origin `apiBaseUrl` (`http://<addr>/api/v1`) cookie acceptance (`SameSite`/`Secure` over HTTP loopback), `withCredentials`, CORS, and `rfz_csrf` readability; record results | Documented verification matrix with actual requests/results. If cookies/CSRF cannot work cross-origin, propose desktop same-origin `/api` proxy or embedded serving change and obtain approval before implementing. Until then desktop behavior is documented unverified, not claimed |
| **Phase 2 — Design system reset** | Establish Swiss editorial + quiet premium grayscale token system and zero-radius standard; remove density completely | New `styles/{tokens,themes,foundations,motion,global}.css`; remove all Mira/Lyra tokens/persistence/toolbar/UI; rewrite appearance store (theme/transparency/reduced motion only) and settings UI; fixed geometry (0 radius standard, pill only floating docks/profile controls); fluid clamped typography; restyle/regenerate shadcn primitives as mechanics only with Referenzo tokens owning identity; Storybook preview decorators after testing TS 7 compatibility; remove legacy style-guide route and big-pill slider CSS unless needed; remove hardcoded slate colors; add stories for dark/light + reduced motion | Test Storybook 11 + TS 7 first and record result (side-by-side TS 6 only on measured failure + approval); Storybook builds; visual checks at 360/768/1280/1600 widths; axe checks where configured; grep proves no `data-density`, `mira`, `lyra`, `setDensity` remain; unit tests for store rehydration; `tsc`/lint/tests pass |
| **Phase 3 — App shell, workspaces, context spaces** | Make the authenticated app navigable and useful around workspace/context-space lifecycle | App shell layout (centered max-width content, no fixed sidebars); workspace picker/list/create; workspace overview with real summary/members; invite members + accept invitation route (pasted token + `?token=`; backend email raw-token limitation documented); workspace switcher; context spaces list/create/edit/archive with `include_archived`; workspace-scoped URL state; loading/empty/error/404/403 states; remove old OverviewPanel/InspectorPanel from product paths; retain health/API-log diagnostics only under dev-only `/dev/diagnostics` | RTL tests for workspace guard, picker, create/invite forms, spaces list/archive, invitation acceptance; Playwright happy path (login → create space → refresh deep link); error state tests for 403/404; backend unchanged. Exit: user can operate workspace + context spaces through real APIs; desktop gate passed before Phase 3 exit |
| **Phase 4 — Canvas editor core (React Flow)** | Build the primary product experience: full-viewport infinite canvas with nodes-only graph, floating chrome, reliable position persistence, and measured large-graph rendering | `features/canvas` React Flow wrapper; custom node renderers by `node_type`; load graph nodes from API in bounded pages (limit ≤500), progressive; controlled node state; pan/zoom/keyboard; floating left dock (workspace/context-space navigation, node hierarchy/search); floating bottom dock (create node/zoom/fit, supported actions only); right inspector (selected node details, metadata, edit, move, archive/restore, delete with cascade confirm); create root/child/edit node; URL selection via validated `?node=<uuid>`; serialized per-graph bulk position autosave (debounce 350–500ms after drag stop, one in-flight `PATCH`, ≤500 unique items/chunk, client-side deduplication, per-node dirty generations, matching `skipped_count` treated as already persisted, refetch only on actual reconciliation failure, visible pending/saving/saved/failed + retry); internal navigation blocker until drained or explicit discard; `beforeunload` warning; viewport culling (`onlyRenderVisibleElements` or equivalent) + memoized node types/components + lightweight DTOs; generated large-graph fixture measurement; no Lenis on canvas; mobile baseline pan/zoom/inspect | RTL tests for inspector/action forms, autosave serialization/dedupe/generations/reconciliation-failure refetch, navigation blocker, culling behavior; Playwright E2E: create space → add root/child nodes → drag/persist position → reload restores positions → edit/archive/restore; wheel zoom/pan works with Lenis absent; invalid UUID shows not-found; keyboard/a11y checks; large-graph fixture frame-budget measurement; no fabricated edges. Exit: primary canvas flow works against real backend |
| **Phase 5 — Agent registry, credentials, Observatory** | Replace old Observatory view with full agent lifecycle + live operational workspace using existing APIs | Agent list/cards with identity avatars/catalog; create agent wizard (catalog selection, transport, symbol/accent, scopes) with one-time secret modal + copy; rotate credential (one-time secret); scope editor; revoke with confirm; agent details (connections, activity, summary); workspace Observatory views (summary stats, activity feed filters, pagination, SSE live events, reconnect badge); preserve `useObservatoryStream`/helpers/tests; move `mcpConfig` guidance; ensure SSE closes on workspace change/logout; redaction verified for secrets | Unit tests for agent schemas, hook, SSE parser preserved; RTL tests for create/rotate/revoke flows and secret modal; Playwright: create agent → secret visible once → revoke; Observatory loads activity + SSE reconnect state (can mock SSE or use backend test fixture); lint/tsc clean. Exit: all agent endpoints covered; no secret persisted/logged |
| **Phase 6 — Account, sessions, settings, remaining auth** | Complete self-service account/security and settings without inventing backend features | Account profile/address editing (reuse lazy geography/debounce patterns); security page (change email, forgot/reset password entry, deactivate, delete account with confirms); sessions/devices page with current badge + revoke/revoke-all; appearance settings with new store (no density); account layout/nav accessible from floating profile control; remove/deprecate old ProfilePage/SessionsPage/AppearanceSettingsPanel; handle 404/403/401 cleanly | RTL tests for forms, destructive confirmations, lazy geography queries; Playwright: profile update persists, session revoke, settings persist across reload without density, delete/deactivate flows via test user; stale account cache purged after logout; `tsc`/lint/tests/Storybook pass. Exit: all auth/profile/session endpoints either wired or explicitly documented as deferred |
| **Phase 7 — Hardening: quality, accessibility, performance, cleanup, E2E** | Production-readiness pass across the whole app | Full Playwright suite (auth, workspace, canvas incl. navigation blocker/large fixture, agents, account, session expiry, responsive mobile/desktop); RTL coverage for critical hooks/components; Storybook stories for all new primitives + key feature states (loading/empty/error, canvas docks, inspector, secret modal); remove all legacy code/CSS/dev panels/legacy dependencies proven unused; accessibility audit (focus management, labels, contrast, reduced motion, touch targets); performance pass (route code splitting, lazy React Flow, query staleTime tuning, canvas node memoization/culling, SSE cleanup, no idle polling); error boundaries + offline/backend-down states; final docs (`implementation-status.md`, README); re-verify Wails desktop build after gate/fixes | `pnpm exec tsc -b` 0 errors; `vp lint` 0 errors/warnings triaged; all unit + component + Storybook + E2E tests pass; Storybook static build passes; `vp build` passes; manual desktop smoke. Exit: no legacy shell/density references; release candidate ready |
| **Phase 8 — Public website + launch** | Build public marketing experience (`referenzo.xyz`) and complete release verification after authenticated app is stable | Decide separate app/entry or host-aware route strategy; build public site to design direction with real content (`/` etc.) using route-scoped Lenis/GSAP; ensure no auth/app bundle leakage on marketing routes; deployment config for both hosts; final smoke tests, rollback notes, release docs | Public visual QA + Lighthouse/accessibility targets; E2E smoke for both host builds; authenticated app regression suite; desktop build check. Exit: approved release |

### Phase gates and dependencies

- **Phase 1** must not use mock API data; it targets real backend endpoints and testable service modules. Hosted web `app.referenzo.xyz` same-origin `/api` proxy assumption must be confirmed at exit; split-origin reopens cookie/CSRF verification.
- **Phase 1a desktop gate** runs after Phase 1 and before Phase 3 (may run alongside Phase 2); desktop behavior is documented unverified until it passes, and any desktop proxy/embedded-serving change requires approval.
- **Phase 2** tests Storybook 11 + TS 7 before considering any conditional TS 6 side-by-side install.
- **Phase 3** invitation acceptance handles pasted token + `?token=`; backend email currently sends raw token only — adding a URL requires a confirmed backend change before Phase 3.
- **Phase 4** depends on backend support for nodes/positions only; do not begin typed edges/constraints unless backend work is approved and specified. Autosave, dirty generations, skipped-chunk refetch, navigation blocker, culling, and mobile baseline are Phase 4 exit criteria; full mobile editing scope is decided before Phase 4 implementation.
- **Phase 5** depends on existing agent/observatory endpoints; SSE behavior should be tested with real backend fixtures where possible.
- **Phase 6** cannot implement password-change-while-signed-in, billing, or unsupported workspace mutations.
- **Phase 7** closes quality gates; no phase may claim completion for UI-only work when the integration is unverified.
- **Phase 8** is intentionally deferred until the authenticated app is production-ready.

---

## Appendix A — Recommended immediate next step

Await Phase 0 approval. Upon approval, confirm the production same-origin `/api` proxy assumption and start **Phase 1** (hosted web target) with dependency installation, centralized runtime config, provider/router scaffolding, session coordinator, and the auth/service layer; report results using the required protocol before beginning Phase 2. Schedule the Phase 1a desktop follow-up gate (after Phase 1, before Phase 3).
