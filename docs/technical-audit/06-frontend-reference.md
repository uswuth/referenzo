# 06 — Frontend Reference

## 1. Technology Stack and Tooling

| Area | Implementation |
|---|---|
| Framework | React 19 (`react` ^19.3.1), TypeScript ~7.0.2 |
| Build/dev | Vite+ (`vp dev`, `vp build`, `vp lint`), `tsc -b` for typecheck |
| Styling | Tailwind CSS 4 (`@tailwindcss/vite`), Material 3 Expressive CSS tokens (`styles/m3/m3-expressive-tokens.css`, `referenzo-tokens.css`, `m3-shared.css`), site-specific CSS |
| UI primitives | Radix UI packages (`radix-ui`, `@radix-ui/react-slot`), custom `components/ui/*` with CVA (`class-variance-authority`), `lucide-react` icons, `cmdk` |
| Data fetching | TanStack Query v5, axios HTTP client |
| Forms/validation | React Hook Form + Zod 4 (`@hookform/resolvers`) |
| Client state | Zustand (inspector logs, appearance) |
| Graph/canvas | `@xyflow/react` (React Flow), GSAP + `@gsap/react`, Lenis smooth scroll |
| Routing | Hand-rolled in `App.tsx` with `history.pushState`/`popstate`; `@tanstack/react-router` is declared but unused (`FE-01`) |
| Testing | Vitest 5 + Testing Library + jsdom + Playwright browser provider deps |
| Storybook | Storybook 11 with addons a11y, themes, vitest, MCP (`scripts/storybook.mjs`) |

Package scripts (`apps/frontend/package.json`): `dev`, `build`, `lint`, `arch:check`, `preview`, `storybook`, `build-storybook`. **No `test` script** even though Taskfile invokes `vp test`.

## 2. Application Shell and Routing (`src/App.tsx`)

### Route Classification

- **Site routes** (`isSiteRoute` in `site/shared/SiteShell.tsx`): `/`, `/features`, `/pricing`, `/download`, `/docs`, and a `/site-1/...` variant. Rendered by `SiteShell` with GSAP hero/section motion, appearance store theme/seed, reduced-motion handling, smooth scroll disabled on canvas route.
- **App route**: `/app` — auth-gated dashboard. URL query params can carry selected context space (`?space=...`), with `history.pushState` synchronization and back/forward handling.
- **Canvas route**: `/app/canvas` — lazily loaded `CanvasRoute` composition.
- **Desktop consent route**: `/auth/desktop/authorize` (`DESKTOP_CONSENT_PATH`) — `DesktopConsentPage` handles desktop OAuth transaction get/approve/deny against the API.
- **Unknown path** → `NotFoundPage`.

`navigate(nextPath)` updates history via `pushState` and component state; `onPopState` restores route/space selection. `useSmoothScroll(!onCanvasRoute)` controls Lenis.

### Auth Gate and Bootstrap

- `["me"]` query (personal account) drives authenticated state. When unauthenticated, `AuthPage` renders (`features/auth/AuthPage.tsx`).
- Queries enabled only for known non-site routes (`enabled: !onSiteRoute && isKnownRoute && Boolean(meQuery.data)` for authenticated data).
- `DesktopAuthControl` is rendered when `isDesktopAuthAvailable()` (Wails bridge present), inline on the auth screen and compact in the dashboard shell.
- **Desktop integration defect (`DESKTOP-01`)**: desktop auth status is displayed natively, but dashboard gating still depends on the cookie-authenticated `["me"]` query. No token is passed from the Go auth service to the frontend HTTP client.

## 3. HTTP Layer (`src/services/http/`, `src/lib/api.ts`, `src/app/config/env.ts`)

- `getEnv()` validates `VITE_API_BASE_URL` (root-relative path or http(s) URL; default `/api/v1`) and HTTP timeout (15s).
- `httpClient = axios.create({ withCredentials: true })`:
  - Request interceptor reads non-httpOnly `rfz_csrf` cookie and sets `X-CSRF-Token` on `POST/PUT/PATCH/DELETE`.
  - Response layer: Zod schema parsing, error classification (`unauthenticated`, timeout, cancelled), payload redaction for logs.
  - Refresh coordinator handles 401/refresh with request queue; excludes `AUTH_NO_REFRESH_PATHS` (`/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/verify-email`, `/auth/resend-verification`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/deactivate`, `/auth/account`); retries only idempotent GET by default unless `retryOnAuthRefresh`.
  - Cancellation registry (`cancelPendingRequests`, `cancelPrevious` option) and in-flight request count.
  - Inspector log listener feeds `useInspectorStore` (request/response logs with sensitive-field redaction).
- `src/lib/api.ts` defines domain Zod schemas (health, auth responses, address, personal account, etc.) and re-exports HTTP helpers.
- API modules live under `src/services/` and feature hooks; observatory uses SSE (`useObservatoryStream`).

## 4. Feature Areas

| Feature / directory | Responsibilities | Evidence / notes |
|---|---|---|
| `features/auth` | Login/register/verification/password reset UI (`AuthPage`) | Calls real auth endpoints through cookie client |
| `features/desktop-auth` | `DesktopAuthControl` (native status/login/logout/restore/refresh UI), `DesktopConsentPage` (transaction metadata + approve/deny; loopback callback validation mirroring backend RFC 8252 policy) | Consent UI real API-backed; native control does not authenticate WebView (`DESKTOP-01`). Mojibake strings observed in fallback text |
| `features/context-spaces` | Context space cards/detail panels/pages, creation, archive/restore, global context | API-backed; space admin actions not capability-gated client-side in all cases; backend enforces |
| `features/context-graph` | React Flow canvas, custom node, toolbar, node/relationship dialogs, CSS | Node/relationship CRUD + bulk positions through API; uses hooks `useContextGraph` |
| `features/directives` | Directive card, detail panel, form dialog, pages | Archive/Restore controls exposed without capability gating even though backend restricts to admin (`RBAC-03`) |
| `features/assets` | Assets page (metadata CRUD) | No binary upload/download UI found; metadata only |
| `features/proposals` | Proposal list/detail/create/approve/reject/cancel UI | API-backed; approval/reject client-side available to humans |
| `features/verification` | Verification history/propose/decide queue UI | API-backed; human-only decide enforced server-side |
| `features/mcp-agents` | Agent registration, permissions, credential rotate/revoke, connections/activity/summary | API-backed; observatory telemetry |
| `features/observatory` | Observatory page, activity/summary/SSE stream hooks | Real observatory REST + SSE; lint warnings on hook/effect patterns |
| `pages/usage` | Usage telemetry page built on observatory data | Real API data |
| `features/profiles` | Profile, address, account deactivate/delete UI | Real API; React Hook Form compiler warning |
| `features/sessions` | Session list/revoke/revoke-all | Real API |
| `features/settings` | Appearance/settings UI | Persisted appearance store (`localStorage`) |
| `features/feature-control` | `useFeature`, `FeatureUnavailable`, registry | **Unused** (`FE-01`); no plan gating enforced |
| `pages/billing` | Static pricing/comparison cards, disabled "Checkout Coming Soon" / "Contact Sales (Coming Soon)" | Mock placeholder (`FE-02`) |
| `pages/workspaces` | Workspace listing/creation/invitation UI | Real API-backed |
| `pages/directives` | Context directives navigation page | Route/navigation helper |
| `features/not-found` | 404 UI | — |
| `site/*` | Marketing site (home, features, pricing, download, docs), brand components, GSAP motion | Static content; theme-aware |

### Answer to "What is actually verified" in Frontend

- `tsc -b --pretty false` passes.
- `vitest run` passes 29 files / 147 tests (including `DesktopAuthControl.test.tsx`, `CanvasRoute.test.tsx`, `ContextSpacesWorkspace.test.tsx`).
- `arch:check` passes: 247 modules, 699 imports, 0 unresolved, 0 cycles.
- `lint` passes with warnings (fast-refresh exports, refs in render in `useDebouncedValue`/`useObservatoryStream`, set-state-in-effect, `exhaustive-deps` in Observatory, React Hook Form compiler warning in Profile).

## 5. State and Persistence

- **Server state:** TanStack Query caches with typed API functions; invalidation after mutations.
- **Auth:** session established via httpOnly cookies; `/me` query bootstrap; no tokens stored in browser JS.
- **Appearance:** `useAppearanceStore` persisted in `localStorage` (theme, M3 seed, translucency, reduced motion) and applied via CSS tokens + favicon sync.
- **Inspector logs:** `useInspectorStore` (Zustand) captures HTTP logs; sensitive payloads redacted before storage/display; clear logs action.
- **URL state:** selected workspace/context space and dashboard shell tab synchronized with `/app?space=...`; canvas query params for selected graph.
- **Native desktop:** `desktopAuthBridge` checks `window.__referenzoDesktop`; controller tracks native auth status.

## 6. Styling and Design System

- M3 Expressive tokens + Referenzo tokens; Tailwind utilities reference `var(--md-sys-*)`.
- Radix-based accessible primitives (Dialog, DropdownMenu, Select, Switch, Tabs, Input, Textarea, Badge, Button, Card).
- Storybook configuration with a11y addon; stories co-located for components/features.
- Motion: GSAP + ScrollTrigger on site pages, Lenis smooth scroll, respects `prefers-reduced-motion` and app reduced-motion setting.
- **Mojibake (`MOJIBAKE-01`):** replacement artifacts (`�?`) exist across source/UI strings (examples observed in `App.tsx` loading text, `DesktopAuthControl`, `WorkspacesPage`, `ObservatoryPage`, `ProfilePage`, `SessionsPage`, `OverviewPanel`, `BillingPage`).

## 7. Known Frontend Gaps / Findings

| ID | Summary | Location |
|---|---|---|
| `DESKTOP-01` | Native desktop auth not wired to WebView HTTP auth | `App.tsx`, `services/http/client.ts`, `features/desktop-auth/*`, `apps/desktop/main.go` |
| `RBAC-03` | Directive Archive/Restore UI shown without capability gating while backend admin-only | `features/directives/components/DirectiveCard.tsx`, `DirectiveDetailPanel.tsx`, `DirectivesPage.tsx` |
| `FE-01` | `@tanstack/react-router` dependency and `feature-control` registry/`useFeature`/`FeatureUnavailable` unused | `package.json`, `features/feature-control/*`, `App.tsx` |
| `FE-02` | Billing page is static placeholder; no API/Stripe/entitlement enforcement | `pages/billing/BillingPage.tsx` |
| `FE-03` | `shared/api-contracts/api.ts` is stale starter contract not used by frontend | `shared/api-contracts/api.ts` |
| `MOJIBAKE-01` | Replacement-character corruption in UI strings/source | multiple files |
| Lint warnings | Fast-refresh exports, refs in render (`useDebouncedValue`, `useObservatoryStream`), set-state-in-effect, `exhaustive-deps` in Observatory, RHF compiler warning in Profile | various |

## 8. Frontend Build/Test Commands and Results

| Command | Result |
|---|---|
| `pnpm exec tsc -b --pretty false` | Pass |
| `pnpm exec vitest run` | Pass: 29 files, 147 tests |
| `pnpm run arch:check` | Pass: 247 modules, 699 imports, 0 unresolved, 0 cycles |
| `pnpm run lint` | Pass with warnings |
| `pnpm run build` / `build:web` | Not executed during audit (read-only validation scope; typecheck passed) |
| Storybook build | Not executed |
| Browser runtime verification | Not executed |
