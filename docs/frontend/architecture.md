# Target Frontend Architecture

**Status:** Phase 0 proposal — revised after review; awaiting Phase 1 approval. No source files changed.
**Phase 1 runtime target:** hosted web at `app.referenzo.xyz` with same-origin `/api`; Wails desktop verification is the **Phase 1a** follow-up gate after Phase 1 (before Phase 3 backend flows).
**Parent report:** [`phase-0-audit.md`](./phase-0-audit.md)
**Related:** [`routing.md`](./routing.md) · [`state-management.md`](./state-management.md) · [`api-integration.md`](./api-integration.md) · [`design-system.md`](./design-system.md)

## 1. Architectural stance

The replacement is a **modular vertical-slice SPA** with a thin application shell and a single owner for each category of state.

- The authenticated workspace is the product; the **context-space canvas is the primary surface**, not a dashboard with a left navigation sidebar.
- The app is **hosted-web-first** for Phase 1: application origin `https://app.referenzo.xyz`, same-origin `/api` reverse proxy, relative `/api/v1`, Go backend hosted independently behind the reverse proxy, PostgreSQL for production, and HttpOnly cookie authentication with CSRF protection. This does not imply offline write queues or sync — those do not exist in the backend contract.
- **Wails desktop** is a separate, future runtime target (not a Phase 1 compatibility claim). It requires its own verified API transport, origin, cookie, CSRF, and bridge behavior in the **Phase 1a** verification gate (after Phase 1 and before Phase 3; may run alongside Phase 2).
- Server state belongs to **TanStack Query**. URL state belongs to **TanStack Router**. Ephemeral client UI state belongs to **Zustand or component state**. Forms belong to **React Hook Form + Zod**.
- No component calls Axios directly. Components use feature hooks; feature hooks call typed service functions; services call the shared HTTP layer.
- Nothing is mocked or faked. UI for a capability ships only when a real backend endpoint and contract exist (see §7).
- Code-based TanStack Router tree is preferred over generated file-based routing. It keeps guards, query context, and code splitting explicit and avoids adding a routing plugin.

## 2. Runtime composition

```text
main.tsx
└─ StrictMode
   └─ AppProviders
      ├─ ThemeBootstrap (applies persisted appearance to <html> before paint where possible)
      ├─ QueryClientProvider (one client per app instance; created by createQueryClient())
      ├─ RouterProvider (router context: { queryClient })
      └─ ErrorBoundary (last-resort render error UI with reload action)
```

- `src/app/query-client.ts` exports `createQueryClient()`. Defaults are documented in [`state-management.md`](./state-management.md); route loaders and components share the same client through router context.
- `src/app/router.tsx` constructs the route tree and exports `createAppRouter({ queryClient })`. Tests can create an isolated router and QueryClient per test.
- **Composition root wiring:** `main.tsx` resolves centralized runtime config (`app/config/env.ts` + preserved `lib/platform.ts`) before creating services. `app/auth/session-coordinator.ts` is created alongside the QueryClient/router and injects `onDefinitiveAuthFailure` / `onIdentityMismatch` callbacks into `services/http/client.ts`. The HTTP layer never imports QueryClient, Zustand, router, or SSE code. The coordinator owns `resetSession` (cancel queries, abort non-Query calls, close SSE, clear Query cache/mutations, reset per-account UI, navigate once).
- **Session freshness:** `authKeys.me()` uses an explicit 30s stale window with `refetchOnWindowFocus: true` and `refetchOnReconnect: true` (no polling); `useSession()` in authenticated layouts keeps it observed. See [`authentication.md`](./authentication.md) §3.
- **Runtime target:** Phase 1 targets hosted web (`https://app.referenzo.xyz`) with `/api` reverse-proxied same-origin (relative `/api/v1`), Go backend hosted independently behind the reverse proxy, and PostgreSQL for production. Mandatory backend validation vs. recommended proxy config (`COOKIE_SECURE=true`, `CORS_ORIGINS`, `TRUST_PROXY`/`TRUSTED_PROXIES`, host-only `COOKIE_DOMAIN`) is documented in [`authentication.md`](./authentication.md) §8.1. No feature or store hardcodes an environment/API origin. Desktop/Wails runtime compatibility is a separate target verified in **Phase 1a** (after Phase 1, before Phase 3; may run alongside Phase 2) — serving the frontend via Wails does not imply desktop cookie/CSRF compatibility.
- Route-level `errorComponent`, `pendingComponent`, and `notFoundComponent` own loading, backend-unavailable, and 404 states. Full-page spinners are avoided where a local skeleton preserves layout.
- The only global side-effect bootstraps are appearance application, the session coordinator wiring, and (dev-only) a redacted API log subscriber. Lenis is **not** a global provider — it is a route-scoped hook for non-canvas scrollable pages only.
- No global auth store in Zustand. The session profile is a Query entry (`authKeys.me`), and route guards read it through `beforeLoad`. The session coordinator is a plain app-level module service for cleanup/navigation plus a non-persistent `unknown | authenticated | anonymous` status used to avoid guest-route probe loops; it is not authorization and is not persisted.

## 3. Target folder layout

Create directories only when they contain real code. No placeholder `edges/` or `billing/` folders.

```text
apps/frontend/src/
  main.tsx
  app/
    providers.tsx
    router.tsx
    query-client.ts
    auth/
      session-coordinator.ts      # app-owned resetSession: Query/UI/SSE cleanup + navigation; injected into HTTP
    guards/
      resolve-session.ts
      require-auth.ts
      require-guest.ts
      require-workspace.ts
    layouts/
      app-shell-layout.tsx
      auth-layout.tsx
      canvas-layout.tsx
      dev-layout.tsx              # dev-only layout; diagnostics retained under DEV gate
    config/
      env.ts                      # one runtime config: VITE_API_BASE_URL, platform target, DEV gates
      constants.ts
  features/
    auth/                       # sign-in, sign-up, verify-email, resend, forgot/reset, invitation accept
    workspaces/                 # list, create, overview, members, invite
    context-spaces/             # list, create, edit, archive (include_archived)
    canvas/                     # React Flow wrapper, nodes, floating docks, inspector shell, shortcuts
      components/
        canvas-editor.tsx
        node-types/
        docks/
        inspector/
      hooks/                      # controlled node state, serialized position autosave/generations, shortcuts
      stores/                     # ephemeral per-canvas UI state only (selection stays in URL)
      persistence.ts              # optional, validated viewport preference (client-only)
    nodes/                      # node forms, hierarchy move/create-child/archive/restore actions
    agents/                     # registry, create/rotate/revoke, scopes, identity integration
    observatory/                # live stream, activity, connections, summaries
    account/                    # profile, address, security, email change, deactivate/delete
    sessions/                   # sessions & devices
    settings/                   # appearance only (theme, transparency, reduced motion)
    dev/                        # dev-only diagnostics (retained; registered only under import.meta.env.DEV)
  components/
    ui/                         # shadcn-generated primitives, restyled to zero-radius standard
    shared/                     # PageHeader, EmptyState, ErrorState, ConfirmDialog, CopyButton, etc.
    mcp/                        # preserved MCPAgentAvatar/Group/Profile/Status components
  services/
    http/
      client.ts                 # Axios instance, credentials, CSRF, envelope parsing
      cancellation.ts           # in-flight map, cancelPendingRequests, isCancelledError
      refresh.ts                # single-flight refresh + retry-once
      redaction.ts              # redactSensitivePayload
      errors.ts                 # ApiClientError, error presentation map
    api/
      auth.ts
      profiles.ts
      sessions.ts
      geography.ts
      workspaces.ts
      context-spaces.ts
      nodes.ts
      agents.ts
      catalog.ts
      observatory.ts
      health.ts
    sse/
      observatory-event-source.ts   # shared lifecycle/factory if needed
  stores/
    appearance-store.ts         # theme, transparency, reducedMotion — NO density
    dev-log-store.ts            # dev-only, non-persistent, redacted
  hooks/
    useDebouncedValue.ts
    useDebouncedCallback.ts
    useReducedMotion.ts
  lib/
    debounce.ts
    platform.ts
    motion.ts                   # GSAP registration + scoped helpers
    utils.ts                    # cn()
  styles/
    tokens.css                  # primitives, spacing, type ramp, motion, geometry
    themes.css                  # light/dark semantic tokens only
    foundations.css             # reset, typography, focus, scrollbars
    motion.css                  # keyframes incl. preserved avatar animations + reduced motion
    global.css                  # Tailwind import + layer composition
  types/                        # cross-domain shared types only; never duplicate DTO schemas
  assets/
    mcp-agents/catalog/         # 39 SVGs + manifest.json
    mcp-agents/fallback/MiniAgentAvatar.tsx
    hero.png                    # story fixture only; keep until stories stop using it
```

## 4. Layouts and shell geometry

| Layout | Routes | Geometry | Global scroll / Lenis |
| --- | --- | --- | --- |
| `AuthLayout` | Sign in/up, verify, forgot/reset, invite accept | Centered editorial column, max ~28–32rem, zero-radius framed form | Optional route-scoped only; default none |
| `AppShellLayout` | Workspaces, members, agents, observatory, account, sessions, settings | Top bar with brand + **floating profile control**; centered content `max-width` container; no fixed left or right sidebar | Route-scoped only on long editorial/readable pages; disabled under reduced motion |
| `CanvasLayout` | `/workspaces/$workspaceId/context-spaces/$spaceId` | Full-viewport React Flow canvas; floating left dock, bottom dock, top-right profile control, context-sensitive right inspector | **Never** mount Lenis or ScrollTrigger update loop |
| `DevLayout` | `/dev/diagnostics` (registered only under `import.meta.env.DEV`) | Standard shell | No special behavior |

Additional shell rules:

- Standard pages use centered max-width content. Proposed content widths: `--rfz-content-narrow: 44rem`, `--rfz-content-standard: 72rem`, `--rfz-content-wide: 84rem`. The canvas opts out and fills the viewport.
- No persistent left sidebar anywhere. Primary product navigation lives in workspace pages, canvas floating docks, and the profile menu.
- The profile control is a floating, fully rounded control (an allowed radius exception). Its menu links to `/account/profile`, `/account/security`, `/account/sessions`, `/settings/appearance`, and Sign out.
- The workspace/context-space navigation in canvas is inside the floating left dock, not a fixed rail.
- Page headers are editorial: optional mono kicker, one clear title, one short description, actions aligned right. Avoid stacking multiple card grids just to fill space.

## 5. Canvas shell composition

```text
<CanvasLayout> (full viewport, overflow hidden, no Lenis)
  <CanvasEditor>                         // owns React Flow instance + node state bridge
    <ReactFlow nodes nodeTypes ...>       // built-in pan/zoom/selection/drag; no edges
      <NodeRenderer type="requirement|documentation|design|rule|reference|feature" />
    </ReactFlow>
    <FloatingLeftDock>                   // workspace + context-space switcher, node tree/search
    <FloatingBottomDock>                 // create node, fit view, zoom controls, supported actions
    <FloatingProfileControl>             // top-right
    <NodeInspector>                      // only when ?node=<uuid> selects a node
  </CanvasEditor>
</CanvasLayout>
```

Dock responsibilities:

- **Left dock:** workspace label, context-space switcher, back to workspace, hierarchical node navigator/search. Hierarchy is the existing `parent_id` tree. It does not render graph edges.
- **Bottom dock:** add root/child node, fit view, zoom in/out/reset. Only actions backed by APIs. No fake undo/redo stack unless a local history model is explicitly designed later.
- **Right inspector:** appears only when a valid `?node=` selection exists. Shows node fields, type, hierarchy path, metadata, timestamps/status, and supported mutations (edit, move, archive, restore, delete with cascade confirmation). Closing clears the `node` search param. It floats over the canvas and does not reserve permanent canvas width.
- **Responsive adaptation:** on narrow viewports, docks condense and the inspector becomes an overlay panel anchored to the viewport instead of a right column. The supported mobile editing scope is an explicit Phase 4 decision; pan/zoom and inspection are the minimum.

Concurrency and navigation in the canvas:

- At most one positions `PATCH` is in flight per graph. New edits during a save only update local state and increment per-node dirty generations. When the response arrives, only entries whose generation is unchanged are cleared/confirmed; newer edits stay dirty for the next serialized chunk. No out-of-order response can overwrite newer positions.
- The bulk positions response exposes only aggregate `{updated_count, skipped_count}` counts (no skipped IDs). Per `backend/internal/modules/contextspaces/nodes/repository_nodes.go`, `BulkUpdatePositions` deduplicates IDs via a map, returns an error for invalid/cross-graph IDs, counts **unchanged position/size values** as `skipped`, does not acquire `lockGraphTx`, does not check `RowsAffected`, and does not bump `graph_version`. Therefore, client code deduplicates node IDs before submitting, validates aggregate counts against the unique submitted count, treats `skipped_count` on a matching 2xx response as already persisted (do **not** automatically refetch list pages merely because `skipped_count > 0`), and refetches **only** on an actual reconciliation failure. Do not invalidate the whole graph after every drag. Backend transaction coordination (`lockGraphTx`), `RowsAffected` checks, and concurrent archive/delete handling are recommended backend improvements requiring separate approval.
- Internal navigation away from the canvas is deferred by a route navigation blocker while dirty/in-flight/failed positions exist: flush the queue, allow navigation when it drains, or keep the user on the canvas with Retry / explicit "Discard changes and leave." Browser close/reload gets a `beforeunload` warning where supported; route-leave best-effort save is not treated as a persistence guarantee. Pending/failed/saved status is visible in canvas chrome.
- A definitive auth reset discards canvas dirty state as part of the security cleanup; the session can no longer authorize a save.

Canvas data flow:

1. Route guard resolves session + workspace (`GET /workspaces/:id`) and context space (`GET /workspaces/:workspaceId/context-spaces/:spaceId`). The context-space DTO includes `graph.id`; `graphId` is **not** a URL param.
2. Canvas query loads active graph nodes from `/workspaces/:workspaceId/context-spaces/:spaceId/graphs/:graphId/nodes` in bounded pages (`limit` ≤ 500), progressively. Rendering uses viewport culling (only nodes intersecting the viewport/overscan mount; module-level memoized `nodeTypes`/node components) so pagination is not the only performance strategy. Large graphs are measured with a generated test fixture; if culling misses the frame budget, add client-side windowing (only viewport + selected/dragging nodes handed to React Flow, fit bounds computed from DTOs) and/or request a backend viewport/bounds query with explicit approval. Archived nodes are fetched on demand for restore/archived views.
3. DTOs map to React Flow nodes with deterministic `id` (backend UUID), `type` from `node_type`, `position {x: position_x, y: position_y}`, and typed `data` referencing the DTO. No React Flow edges are created: the backend has no edge model.
4. Selection is derived from validated `?node=`. A selected ID missing from the loaded graph shows a non-destructive "node not found" inspector state, not a crash.
5. Dragging updates in-memory React Flow positions immediately and increments that node's dirty generation. A debounced (350–500ms), batched, serialized save sequence sends `PATCH .../nodes/positions` in chunks of 1–500 items. Response handling, skipped-chunk refetch/reconciliation, dirty-generation checks, visible pending/failed/retry status, and navigation blocking follow the rules above; route-leave best-effort saving is not a guarantee.
6. Mutations create/update/move/delete/restore through real node endpoints and invalidate only the relevant node queries.
7. Lenis/GSAP are never attached to this layout; canvas wheel zoom and pan are owned by React Flow and free of scroll hijacking.

Why no edges: `backend/internal/modules/contextspaces` has no relationships/constraints model or routes. Adding client-only edges would fabricate state. Typed edges require an approved backend contract first.

## 6. Feature dependency map

| Feature | Depends on (services/features) | Must not depend on |
| --- | --- | --- |
| `auth` | `services/api/auth`, `app/guards` navigation contract | Canvas, workspaces UI internals |
| `workspaces` | `services/api/workspaces`, Query keys | Canvas store |
| `context-spaces` | `services/api/context-spaces`, workspace context | Canvas internals |
| `canvas` | `services/api/nodes`, `context-spaces` data, React Flow, node feature forms | Axios directly, Lenis |
| `nodes` | `services/api/nodes` | React Flow internals (forms/actions are reusable in inspector) |
| `agents` | `services/api/agents`, `catalog`, identity components/assets | Observatory UI internals |
| `observatory` | `services/api/observatory`, `services/sse`, agent identity | Canvas, Account |
| `account` / `sessions` / `settings` | their service modules, `stores/appearance-store` | Workspaces UI internals |
| `components/mcp` | identity lib + assets | Feature pages |

Boundary rules:

- `app/` may import features, shared components, services, stores, and lib. Features never import `app/`.
- A feature exposes a small public surface (`index.ts` or explicit imports) and does not reach into another feature's internal files. Cross-feature display reuse goes through `components/shared` or the owning feature's public export.
- `@xyflow/react` is imported only inside `features/canvas` (and its tests).
- GSAP/Lenis helpers are imported only by route-scoped motion hooks/components, never by canvas.
- All API DTO schemas live in `services/api/*`; feature `schemas.ts` files hold request/form-only schemas. No duplicate DTO definitions across features.
- Direct `import.meta.env` access is centralized in `app/config/env.ts` and Vite config/build code.
- Dev-only logging and health checks are not imported by product pages and do not live in navigation state.

## 7. Backend boundary and honest UI

The backend remains unchanged in this rebuild unless separately approved. Consequently:

- **Ship only what exists:** auth flows, account/profile/address, sessions, geography, workspaces (list/create/get/members/invite/accept), agent catalog and lifecycle, observatory reads/SSE, context spaces (create/list/get/update/archive), graph nodes and hierarchy.
- **Do not ship fake features:** typed edges/constraints, rich-text document editing, workspace update/delete/membership removal, space restore/reorder, billing/usage (omitted by default until the backend exists), password change while signed in, device endpoints, slug lookup.
- A route that is retained for a planned-but-unsupported feature must show an honest unavailable state with no fabricated values, or be omitted.
- **Email raw-token limitation:** backend `SMTPMailer` currently emails raw tokens only (no frontend URLs) for **all three** flows: verification (`SendVerificationEmail`), password reset (`SendPasswordResetEmail`), and workspace invitation (`SendWorkspaceInvitation`). `/verify-email`, `/reset-password`, and `/invitations/accept` must all support a pasted token plus optional `?token=`. Adding URL links requires an approved backend change. Do not assume or display working email links.
- Error boundaries and route guards distinguish 401 (session), 403 (permission), 404 (missing/inaccessible), 409 (conflict such as cascade required), 422 (validation), and network/5xx (backend unavailable). Backend responses are authoritative.

## 8. Migration path from the current app

1. **Phase 1 (hosted web first):** target `app.referenzo.xyz` with `/api` reverse-proxied same-origin (relative `/api/v1`); centralize runtime config in `app/config/env.ts` (wrapping preserved `lib/platform.ts`). Add router/providers and split `src/lib/api.ts` into `services/http`; add `services/api` modules while keeping compatibility exports until call sites move. Add `app/auth/session-coordinator.ts` wiring, refresh hardening, and user-scoped query keys. Replace `App.tsx` and `main.tsx` with the router shell; delete `App.css` and unused starter assets only after checks pass.
2. **Phase 2:** replace `styles/tokens.css`, `index.css`, and appearance store with the new token system; remove density and legacy style guide. Restyle primitives in place; verify design-system components with Vitest, React Testing Library, Playwright, and visual inspection in the running application (Storybook is removed).
3. **Phase 1a — Desktop follow-up verification gate (after Phase 1, before Phase 3; may run alongside Phase 2):** verify Wails WebView origin, whether the frontend↔desktop bridge in `platform.ts` actually exists, and cross-origin cookie/CSRF behavior given `apiBaseUrl: "http://" + cfg.Address() + "/api/v1"`. If cookies/CSRF cannot work cross-origin, a desktop same-origin `/api` proxy or embedded serving change requires explicit approval. Desktop behavior stays documented as unverified until this gate passes.
4. **Phase 3:** create workspace/context-space feature modules; remove old `OverviewPanel`/`InspectorPanel` from product paths. Retain health/API-log diagnostics only under a dev-only `/dev/diagnostics` route registered when `import.meta.env.DEV` and never linked from production navigation. Invitation acceptance supports a pasted token and `?token=`; confirm before Phase 3 whether the backend invitation email will include a URL (currently raw token only; backend change requires approval).
5. **Phase 4:** build `features/canvas` and `features/nodes`; no legacy UI pieces are reused beyond shared primitives and MCP assets. Include serialized position autosave (one in-flight `PATCH` per graph, ≤500 unique nodes/chunk, per-node dirty generations, treat `skipped_count` on matching counts as already persisted and refetch only on actual reconciliation failure, visible pending/saved/failed status), route navigation blocking while dirty/in-flight/failed, `beforeunload` warning, viewport culling with a generated large-graph fixture, and the mobile baseline (pan/zoom/inspect minimum; full editing decided before Phase 4).
6. **Phase 5:** move `observatoryHelpers.ts`, `mcpConfig.ts`, and `useObservatoryStream.ts` into the observatory feature with imports updated; preserve their tests. Rebuild agent management around them.
7. **Phase 6:** decompose `ProfilePage.tsx` and `SessionsPage.tsx` into account/sessions feature components/hooks; rewrite appearance settings without density; retire old pages.
8. **Phase 7:** remove dead files, CSS, dependencies proven unused, and run full gates.

No legacy compatibility layer survives Phase 7. The old shell is not kept behind a feature flag.

## 9. Acceptance checks for this architecture

- Deep links work on reload for every route; browser back/forward navigates sections; no section state lives in a tab store.
- A route guard, not a component `useEffect`, gates authenticated content.
- A logout, definitive auth failure, or identity transition leaves no cached account/workspace/agent/node data and no open SSE stream; `queryClient.clear()` runs; every private query key includes the authenticated `userId` and workspace resources include `workspaceId`; a sequential-user test shows no leakage.
- Only refresh HTTP 401 (or a retry-once 401 after a successful refresh) is definitive auth failure. Malformed 2xx refresh is `CONTRACT_ERROR`; network/5xx/429/timeout is retryable. Neither clears cache or redirects. `services/http/*` imports no Query/Zustand/router/SSE code; the app coordinator owns reset and single navigation; a probe-triggered failure marks anonymous without navigating.
- Session freshness: `authKeys.me()` uses the 30s stale window with focus/reconnect revalidation and no polling; a transient revalidation failure keeps the cached session.
- The canvas mounts with no Lenis instance or ScrollTrigger ticker attached; wheel zoom and drag pan work without scroll interference.
- Canvas positions persist through reload using the bulk positions endpoint: one in-flight positions `PATCH` per graph, chunks ≤500 unique IDs, newer edits protected by dirty generations, matching `skipped_count` treated as already persisted (refetch only on reconciliation failure), visible pending/saved/failed status, navigation blocked/deferred while dirty/in-flight/failed, `beforeunload` warning where supported. Route-leave best-effort saving is not treated as a persistence guarantee.
- Large graph rendering uses viewport culling (`onlyRenderVisibleElements` or equivalent) plus memoized node types/components; measured against a generated fixture; no full-graph cache invalidation after each drag.
- Invitation acceptance handles pasted token and `?token=`; raw-token email limitation documented; no assumed email link until the backend change is confirmed.
- Hosted web target verified: `app.referenzo.xyz` same-origin `/api` reverse proxy with relative `/api/v1`, cookie/CSRF behavior confirmed. Desktop Wails behavior is deferred to the follow-up gate after Phase 1 and before Phase 3.
- Storybook is removed; component verification uses Vitest + React Testing Library + Playwright + visual inspection in the running application.
- No density attributes, tokens, store fields, stories, or CSS remain.
- Every visible data mutation maps to a verified backend endpoint and handles 401/403/404/409/422.
- `pnpm exec tsc -b`, `vp lint`, Vitest unit/component tests, Playwright E2E/browser checks, and `vp build` pass at the relevant phase gates.
