# State Management Plan

**Status:** Phase 0 plan — revised after review; awaiting Phase 1 approval. No source changes.
**Core rule:** one owner per state category; never copy server data into a long-lived client store.
**Related:** [`api-integration.md`](./api-integration.md) · [`authentication.md`](./authentication.md) · [`architecture.md`](./architecture.md)

## 1. State ownership map

| State category | Owner | Examples | Persistence |
| --- | --- | --- | --- |
| Server/remote state | TanStack Query | profile, sessions, workspaces, members, spaces, nodes, agents, observatory summary/activity, geography, catalog | In-memory Query cache only; never persisted wholesale |
| Navigation/shareable view state | TanStack Router (path/search) | workspace/space/agent IDs, selected node `?node=`, `includeArchived`, observatory filters, safe `redirect` | Browser URL |
| Forms | React Hook Form + Zod | auth, profile/address, workspace/space, invite, node, agent create/rotate, scopes | Component state only; no draft persistence |
| Ephemeral component state | React local state / canvas-local controller | dialog/menu open, loading UI, node drag in progress, dirty-position map/generations, save status | None |
| Global device/UI preferences | Zustand + `persist` | appearance: theme, transparency, reducedMotion | localStorage, versioned, non-sensitive |
| Session lifecycle status | App session coordinator (plain module service, not Zustand) | `unknown | authenticated | anonymous`; reset generation/dedupe | Memory only; never persisted; not authorization |
| Dev diagnostics | Dev-only `/dev/diagnostics` module/store (retained dev-only) | redacted API log/health tools | Memory only; dev-only, never product navigation |
| Real-time connection | Feature hook/context (native `EventSource`) | observatory stream events/status, last event ID in memory | Memory only |
| Auth session data | TanStack Query `authKeys.me()` + HttpOnly cookies | `user_id`, profile, verification state | Cookies server-managed; no tokens in JS storage |

Rules:

- Components do not fetch with `useEffect` + manual state when TanStack Query can own it.
- URL state is not duplicated in Zustand. The old `useInspectorStore.activeTab` navigation role is deleted.
- Auth data is not stored in Zustand. The session coordinator is a plain composition-root service that handles cleanup/navigation callbacks from the HTTP layer; it does not grant or check authorization.
- Server data may be copied briefly into React Flow's node array for interaction, but the Query cache remains the canonical server snapshot; see §6.
- `/dev/diagnostics` is the only dev diagnostics home; it is registered only in development, is never linked from production navigation, and its logger is decoupled from product state.

## 2. QueryClient configuration and session freshness

Created once per app (and per test) by `createQueryClient()` in `src/app/query-client.ts`:

```ts
defaultOptions: {
  queries: {
    refetchOnWindowFocus: false,
    staleTime: 30_000,
    retry: retryOnlyTransientGetFailures, // at most 1 retry for network/5xx, never 4xx/cancelled/contract
  },
  mutations: {
    retry: 0,
  },
}
```

`retry` rules:

- Never retry `CANCELLED`, 400/401/403/404/409/422, `CONTRACT_ERROR`, or rate-limit 429 automatically.
- At most one retry for idempotent queries on `NETWORK_ERROR`/5xx when `error.retryable` is true.
- Mutations never auto-retry. A user may explicitly retry; for non-idempotent creates, the UI must avoid duplicate submit (disabled pending state) and reconcile conflicts/errors visibly.
- No blanket interval polling. Health is never polled. Operational data uses fetch/invalidation and SSE-driven refresh.

Staleness by data class (explicit on each query):

| Data class | Examples | `staleTime` | Refresh strategy |
| --- | --- | --- | --- |
| Auth/session profile | `GET /profiles/me` | `SESSION_REVALIDATION_STALE_MS = 30_000` | **Explicit freshness, not polling:** per-query `refetchOnWindowFocus: true`, `refetchOnReconnect: true`, `refetchInterval: false`, `retry: false`. Focus/visibility or reconnect after the stale window revalidates once through the coordinator's 401/refresh path. Within the window, reuse cache. Mutations update/invalidate explicitly; coordinator clears on reset. `useSession()` in the authenticated layout keeps this query observed. |
| Static reference | geography, public agent catalog, platform info | 10+ minutes or `Infinity` | Lazy fetch on dropdown open; immutable during session; explicit invalidate only if needed |
| Workspace/domain configuration | workspaces, members, context spaces | 30–60s | Invalidate after related mutations; route loader ensures fresh detail when needed |
| Graph nodes | node list/hierarchy | 15–30s | Mutation invalidation + controlled position updates; no polling |
| Agents | agent list/detail | 15–30s | Mutation updates/invalidation; observatory lifecycle events may refresh |
| Observatory operational | summary, activity, connections | 15–30s | Fetch + SSE-driven/coalesced invalidation; bounded activity pages/cursor |
| Health diagnostics | `/health` | Dev route only | Manual refresh only |

Session freshness rules:

- `authKeys.me()` is the only query that overrides window-focus refetching in Phase 1; the global default stays `false` so unrelated data does not stampede on focus.
- A focus/visibility or reconnect revalidation that returns 401 runs the single-flight refresh → retry-once path. Only refresh HTTP 401 or retry 401 reaches the coordinator's definitive auth-failure cleanup.
- If revalidation fails with network/5xx/429 or a malformed 2xx success, keep the cached profile and session, do not redirect, and surface a retryable/unexpected-response error. No `Infinity` stale window remains on `me`.

## 3. Query key factories

All keys are created by per-domain factories in `services/api/*` or feature query modules. No raw string keys in components. **Every private (authenticated) query key includes the authenticated `userId` as a namespace prefix**, and every workspace resource includes `workspaceId` beneath it. Public reference keys do not include user data.

```ts
authKeys = {
  all: ["auth"] as const,
  me: () => ["auth", "me"] as const,
};

userKeys = {
  all: (userId: string) => ["user", userId] as const,
};

workspaceKeys = {
  all: (userId: string) => [...userKeys.all(userId), "workspaces"] as const,
  list: (userId: string) => [...workspaceKeys.all(userId), "list"] as const,
  scope: (userId: string, workspaceId: string) =>
    [...workspaceKeys.all(userId), "workspace", workspaceId] as const,
  detail: (userId: string, workspaceId: string) =>
    [...workspaceKeys.scope(userId, workspaceId), "detail"] as const,
  members: (userId: string, workspaceId: string) =>
    [...workspaceKeys.scope(userId, workspaceId), "members"] as const,
};

spaceKeys = {
  all: (userId: string, workspaceId: string) =>
    [...workspaceKeys.scope(userId, workspaceId), "spaces"] as const,
  detail: (userId: string, workspaceId: string, spaceId: string) =>
    [...spaceKeys.all(userId, workspaceId), spaceId] as const,
};

nodeKeys = {
  all: (userId: string, workspaceId: string, spaceId: string, graphId: string) =>
    [...spaceKeys.detail(userId, workspaceId, spaceId), "graphs", graphId, "nodes"] as const,
  list: (userId, workspaceId, spaceId, graphId, filters) =>
    [...nodeKeys.all(userId, workspaceId, spaceId, graphId), "list", filters] as const,
  detail: (userId, workspaceId, spaceId, graphId, nodeId) =>
    [...nodeKeys.all(userId, workspaceId, spaceId, graphId), nodeId] as const,
};

agentKeys = {
  all: (userId: string, workspaceId: string) =>
    [...workspaceKeys.scope(userId, workspaceId), "agents"] as const,
  list: (userId: string, workspaceId: string) =>
    [...agentKeys.all(userId, workspaceId), "list"] as const,
  detail: (userId: string, workspaceId: string, agentId: string) =>
    [...agentKeys.all(userId, workspaceId), agentId] as const,
  summary: (userId, workspaceId, agentId) =>
    [...agentKeys.detail(userId, workspaceId, agentId), "summary"] as const,
  connections: (userId, workspaceId, agentId) =>
    [...agentKeys.detail(userId, workspaceId, agentId), "connections"] as const,
  activity: (userId, workspaceId, agentId, filters) =>
    [...agentKeys.detail(userId, workspaceId, agentId), "activity", filters] as const,
};

observatoryKeys = {
  all: (userId: string, workspaceId: string) =>
    [...workspaceKeys.scope(userId, workspaceId), "observatory"] as const,
  summary: (userId: string, workspaceId: string) =>
    [...observatoryKeys.all(userId, workspaceId), "summary"] as const,
  activity: (userId: string, workspaceId: string, filters) =>
    [...observatoryKeys.all(userId, workspaceId), "activity", filters] as const,
};

accountKeys = {
  scope: (userId: string) => [...userKeys.all(userId), "account"] as const,
  sessions: (userId: string) => [...accountKeys.scope(userId), "sessions"] as const,
};

referenceKeys = {
  geography: (kind, params) => ["reference", "geography", kind, params] as const,
  agentCatalog: () => ["reference", "agent-catalog"] as const,
  platform: () => ["platform-info"] as const,
  health: () => ["health"] as const,
};
```

Rules:

- Private hooks receive `userId` from resolved session context (`useSession()`/route context) and pass it into every factory; a private query is disabled until `userId` exists. No private query key is `["workspaces"]` or `["workspaces", workspaceId]` without `userId`.
- Workspace-scoped keys nest under `userKeys.all(userId)` and `workspaceKeys.scope(userId, workspaceId)` so invalidating/removing a workspace scope clears every member/space/node/agent/observatory cache for that workspace without touching other workspaces or users.
- `authKeys.me()` is the identity-discovery entry and cannot be user-scoped; it is cleared on reset and is the only cache entry that yields the `userId`.
- Filters are normalized (sorted keys, trimmed strings, defaults omitted) before inclusion in query keys to avoid duplicate cache entries.
- One-time agent secrets are **never** part of Query keys or Query cache.
- `queryClient.clear()` on identity transitions remains mandatory; user-scoped keys are a second, defense-in-depth isolation boundary.

## 4. Mutation invalidation matrix

| Mutation | On success | Notes |
| --- | --- | --- |
| Login/refresh | Ensure/refetch `authKeys.me()`; if identity differs from the cached user, coordinator clears all caches/stores first | No secrets stored; coordinator owns reset, not the HTTP layer |
| Logout, logout-all, deactivate, delete account, reset-password revocation, definitive refresh failure | Coordinator `resetSession` sequence (cancel queries, cancel non-background non-Query requests, close SSE, `queryClient.clear()`, reset account UI, navigate once) | Not just `invalidateQueries(["me"])`; see authentication.md §5 |
| Profile PUT/PATCH | Update `authKeys.me()` with returned profile or invalidate it | Preserve form display; no full app reload |
| Address PUT/PATCH | Update `me.address` from response or invalidate `authKeys.me()` | Geography lists remain cached |
| Change email | Invalidate `authKeys.me()`; show verification message | Backend response `{verification_sent}` |
| Session revoke/revoke-all | Invalidate `accountKeys.sessions(userId)`; if current session revoked, run coordinator cleanup/redirect | Session list reflects backend |
| Workspace create | Invalidate `workspaceKeys.list(userId)`; navigate to returned workspace | Created DTO can seed detail cache |
| Invite member | No invitation list exists; keep members list; show success | Do not fabricate pending invitations list |
| Invitation accept | Invalidate `workspaceKeys.list(userId)`; seed/navigate returned workspace | Verified email enforced server-side |
| Space create/update/archive | Update/invalidate `spaceKeys.all(userId, workspaceId)` and affected `spaceKeys.detail` | Archived space removed from default list; `include_archived` view shows it |
| Node create | Invalidate node list/all for graph; optionally seed detail | Preserve current canvas selection/position state thoughtfully |
| Node update/move | Update affected node detail or invalidate graph node/hierarchy queries | Move changes ancestors/descendants; invalidate hierarchy/list |
| Bulk positions | Update local/optimistic positions; deduplicate IDs and serialize saves per graph; on matching 2xx response clear confirmed generations and treat `skipped_count` as unchanged/already-persisted (refetch only on reconciliation failure) | See §6.2 |
| Node archive/restore/hard delete | Invalidate node list/detail/hierarchy for graph; close inspector if selected node removed; navigate back if space route invalid | Hard delete/cascade confirmation from backend semantics |
| Agent create/rotate | Update agent list/detail with returned `agent` (never secret); show secret in transient modal; invalidate observatory summary | Secret payload logging disabled; secret never cached |
| Agent permissions update | Update agent detail/list from returned `AgentDTO`; invalidate observatory summary if relevant | Scopes are server-validated |
| Agent revoke | Invalidate agent list + agent detail/connections/activity; observatory summary | Do not keep revoked agent details displayed as active |
| SSE lifecycle event | Optionally schedule coalesced invalidation of observatory summary/agent list | Throttle/batch; never one request per event |

## 5. Zustand scope

### 5.1 `stores/appearance-store.ts`

- State: `theme: "dark" | "light"`, `transparency: boolean`, `reducedMotion: boolean`.
- Actions: `setTheme`, `setTransparency`, `setReducedMotion`, `resetDefaults`.
- DOM attributes: `data-theme`, `data-transparency`, `data-reduced-motion` (+ `colorScheme`).
- Persist under a new versioned key (e.g., `referenzo-appearance-v2`) with only those fields. Remove/ignore old `referenzo-appearance` key contents containing density fields; no density migration path.
- Device-level preference: may remain across sign out; it contains no account data.
- `reducedMotion` default derives from OS preference; runtime logic also honors `prefers-reduced-motion` media changes (see design doc).
- No `density`, `setDensity`, `data-density`, or `data-shadcn-style` anywhere.

### 5.2 Canvas ephemeral state

Prefer React component state/hooks (or a canvas-instance-local controller) for drag-in-progress, dirty positions/generations, and save status. If a Zustand store is used inside `features/canvas`:

- Instantiate/store it **per mounted canvas** (or reset it on `userId/workspaceId/spaceId/graphId` change and unmount), not as a forever-global singleton carrying data between workspaces.
- Allowed contents: pending dirty position map with per-node generations, in-flight batch metadata, save status. Not full node DTO lists, not selected node ID (URL owns selection), not server-authoritative metadata.
- On workspace/graph change or unmount, dirty state is only released after the save/blocker flow succeeds or the user explicitly discards; no silent release. On definitive auth reset, the coordinator clears it as a security boundary and surfaces that sign-in is required.
- No cross-account/workspace bleed: store scope includes `userId` + workspace/space/graph and is cleared by coordinator reset.

### 5.3 Dev diagnostics (retained, dev-only)

- `/dev/diagnostics` is registered only under `import.meta.env.DEV`; it is never linked from production navigation and contains no product state.
- A dev-only module logger/store may hold a memory-only ring buffer (e.g., ≤100 redacted entries) for `GET /health` and redacted API metadata. It is decoupled from product code (no product import), has no auth secrets/navigation state, and is not persisted.
- Production/request logging is off or a no-op. Product code never imports the dev log store.
- `/dev/style-guide` is not retained; component verification uses the running app, Vitest + RTL, and Playwright from Phase 2 (Storybook is removed).

No other global client stores are added. Dialog state, tooltips, form inputs, combobox open state, and local filters stay local unless URL ownership is explicitly specified.

## 6. Canvas state and persistence rules

### 6.1 Reading, rendering, and large graphs

- Route/loader supplies `userId`, workspace, context space (including `graph.id`), and node data. Node list is fetched with bounded pages (`limit` ≤ 500) progressively until the active set needed by the canvas is loaded; archived nodes are fetched only for archived/restore views.
- Map `NodeDTO` → React Flow `Node` with `id = dto.id`, `type = dto.node_type`, `position = {x: position_x, y: position_y}`, `data = { dto }` (typed). Keep lightweight DTOs separate from presentation so offscreen nodes do not require full component trees.
- No React Flow `edges` are created. Backend has no relationship/edge model; parent-child hierarchy is presented in the left dock tree and inspector path, not faked as edges.
- `?node=<uuid>` is the only selection source. A selected node must exist in loaded active nodes (or a fetched archived detail for restore view); otherwise show a recoverable "node not found" state.
- **Large-graph rendering strategy:** pagination alone is insufficient if every node component is mounted simultaneously. Phase 4 must:
  - Enable viewport culling so only nodes intersecting the viewport plus overscan mount/render (`@xyflow/react` viewport culling such as `onlyRenderVisibleElements` where supported, or equivalent windowing).
  - Keep `nodeTypes` and node renderers module-level/memoized; avoid recreating node data objects or callbacks every render; subscribe only where needed.
  - Load node pages progressively and keep offscreen nodes as lightweight data; compute canvas bounds/fit-view from DTOs rather than requiring every component mounted.
  - Measure pan/zoom frame cost with a large generated graph fixture (test-only data, not production fixtures) and record the threshold in the Phase 4 report. If culling alone misses the budget, add client-side spatial windowing (only nodes in padded viewport + selected/dragging nodes are handed to React Flow, with fit bounds computed from DTOs) and/or propose a backend viewport/bounds query (backend change requires approval). Pagination alone is not an accepted performance strategy.

### 6.2 Dragging and position autosave

- Drag movements update React Flow/local nodes immediately; do not send a request per pointer move.
- Mark only dragged nodes dirty; increment a per-node **dirty generation** whenever the local position/size changes. Schedule a debounced/batched save after drag stop (global debounce utility, named constant in the 350–500ms range).
- Save via `PATCH .../nodes/positions` with `{nodes:[{id, position_x, position_y, width?, height?}]}`, 1–500 unique items per request. **Deduplicate node IDs before submitting** each chunk (backend `BulkUpdatePositions` deduplicates by ID via `byID[id] = item`). Chunk if dirty count exceeds 500.
- **Serialize per graph:** keep at most one in-flight positions request per graph. A flush snapshots up to 500 unique dirty entries with their generations and sends one request. While it is in flight, further drags only update local positions, increment generations, and stay queued; they never start a second request. After the response is processed, send the next chunk if dirty entries remain. This prevents an older response from clearing or overwriting a newer position.
- **On success (`{updated_count, skipped_count}`):**
  - Sanity-check that `updated_count + skipped_count` equals the **unique** submitted chunk count; a mismatch is treated as an actual reconciliation/contract failure (keep dirty, show failed/retry, and refetch affected list pages with a bounded request cap).
  - Do **not** use `graph_version` as a freshness signal for position-only updates because backend `BulkUpdatePositions` does not currently bump `graph_version`.
  - Per `backend/internal/modules/contextspaces/nodes/repository_nodes.go`, `BulkUpdatePositions` counts **unchanged position/size values** as `skipped` (not failed updates), while invalid or cross-graph IDs return an error. Therefore, on a valid 2xx response with matching aggregate counts, treat `skipped_count` as already persisted — do **not** automatically refetch list pages merely because `skipped_count > 0`.
  - For each submitted node whose current generation still equals the sent generation, clear its dirty entry only after it is confirmed saved. For nodes whose generation advanced while in flight, keep them dirty with the newer local values.
  - Refetch affected list pages (`limit=500`, bounded request/concurrency cap) **only** on an actual reconciliation failure (count mismatch, unexpected server error, or explicit user refresh) — never per-node `GET` storms.
  - **Backend concurrency risk (separate approval required):** `BulkUpdatePositions` does not currently acquire `lockGraphTx`, does not check `RowsAffected` after updates, and does not coordinate with concurrent archive/delete operations. Those backend improvements require separate approval and must not be assumed to exist today.
  - Do **not** invalidate/refetch the whole graph after every drag or save.
- **On error:** keep every sent dirty entry (and newer edits), set a visible failed save state with Retry, and never silently discard or claim saved.
- **Save status UI:** surface a compact pending/saving/saved/failed status with retry (e.g., in the bottom dock or canvas chrome). No modal per save.
- **Navigation protection:** do not rely on a best-effort save during route leave as a persistence guarantee.
  - Register a canvas-route navigation blocker (TanStack Router blocker or equivalent) while dirty entries or an in-flight save exist.
  - On an internal navigation attempt (dock links, workspace/space switch, profile menu, browser back/forward), flush immediately and hold/defer navigation until the serialized queue drains; if it succeeds, allow navigation.
  - If the save fails, keep the user on the canvas with the failed status and offer Retry or an explicit "Discard changes and leave" action. Explicit discard clears only this canvas's dirty state after a clear user confirmation, then releases the blocker. Never silently lose dirty positions.
  - Register a `beforeunload` warning when dirty or failed for browser close/reload where the browser allows it. Async persistence on shutdown/tab close is not guaranteed and is not claimed; debounce-on-drag-stop plus navigation blocking minimizes the unsaved window.
  - On definitive auth reset, dirty state is intentionally cleared with all account state (cannot be authorized); no stale workspace/account data survives.

### 6.3 Viewport

- Backend has no viewport field (only `graph_version`); do not send or invent one.
- Phase 4 starts with `fitView` on load and no viewport persistence until core node saving is verified.
- Optional later local-only preference: `{x, y, zoom}` validated with Zod, bounded, keyed under a versioned namespace by `userId/workspaceId/spaceId/graphId`. It stores no node/content data. If implemented, invalid stored values fall back to `fitView`; clear on session/canvas reset as part of cleanup. No server API change is implied.

### 6.4 Node mutations and conflicts

- Create root/child uses real endpoints; new node appears through returned DTO/invalidation.
- Move uses `POST /:nodeId/move {parent_id?, sort_order?}`; backend validates depth ≤32 and tree integrity. UI shows server errors (409/422).
- Archive/delete: default delete archives. If a parent has active children and `cascade=true` is not supplied, backend returns 409; confirmation UI explains cascade and retries with `cascade=true` only after explicit confirmation. `hard=true` deletes permanently and returns `{deleted: true}`; never trigger hard delete without explicit destructive confirmation.
- Restore uses `POST /:nodeId/restore` and refreshes node/hierarchy queries.
- Optimistic updates are optional; where used, rollback on error and show server message. Backend is authoritative.

## 7. SSE / real-time state

- `useObservatoryStream(workspaceId)` remains a feature-local hook (moved from `src/features/observatory`, behavior preserved) and is mounted only on routes that display live observatory data.
- Internal state (status, live events, last event ID, dedupe set) stays in memory, bounded (200 live events, dedupe set bounded as today).
- Close on workspace change, route unmount, logout/reset, and account transition. On reconnect use `last_event_id` replay and bounded backoff; **stop/re-evaluate on definitive auth/authorization failures** (fixing the legacy unconditional 3s reconnect loop).
- Replace the legacy full `seenIdsRef.clear()` at 1,000 events with bounded FIFO/LRU eviction so replayed events do not duplicate.
- Live events are not persisted or put in Query cache. If lifecycle events trigger cache updates, coalesce them (e.g., schedule summary/agents invalidation once per short interval) and cancel scheduled work on unmount.
- No global SSE provider/stream kept open outside observatory routes.

## 8. Cross-account and workspace cache isolation

Server authorization is the primary control; client cache hygiene prevents stale/leaked display:

1. **Full clear on identity transition:** every sign-out/deactivation/delete/definitive refresh failure calls coordinator `resetSession`: `cancelQueries` + `cancelPendingRequests` + `queryClient.clear()` + UI store resets + SSE close. No Query persister exists.
2. **Identity check on refresh/login:** if returned/loaded user differs from the previously known cached user, coordinator clears caches/stores before rendering the new user. Refresh code only notifies via injected callback; it never mutates app caches itself.
3. **User-scoped private keys:** every private query key includes the authenticated `userId`; sessions/account data are under `userKeys.all(userId)`.
4. **Workspace-scoped keys:** all workspace resources include `workspaceId` under the user namespace; switching workspaces never reuses another workspace's data.
5. **Guard revalidation on 403/404:** remove that user+workspace-scoped cache before showing access-denied/not-found; never render stale detail beneath an error.
6. **No secrets/server data in storage:** localStorage only holds appearance (and optional viewport chrome). Never nodes, messages, tokens, secrets, profile/account responses, or Query cache.
7. **Route loaders respect auth:** guarded `beforeLoad` runs before protected components mount; no authenticated skeleton/data flashes for unauthenticated users. In-memory coordinator status avoids repeated guest-route probes after logout/definitive failure.
8. **Late responses & in-flight mutation protection:** distinguish four separate mechanisms: (a) **Query cancellation** (`queryClient.cancelQueries()` via `AbortSignal`), (b) **HTTP request cancellation** (`cancelPendingRequests()` for non-Query calls), (c) **mutation network cancellation** (clearing `MutationCache` / `queryClient.clear()` does **not** cancel running HTTP mutations — operations supporting cancellation must wire a signal explicitly), and (d) **mutation callbacks/cache updates** (every in-flight operation captures the coordinator's session/reset generation and bails out without touching UI or cache if the generation changed).
9. **Cross-tab session synchronization (recommended for Phase 1):** use `BroadcastChannel` (with safe fallback if needed) to propagate identity-transition events only (logout/account change, never credentials/tokens). Each tab independently revalidates its session or resets on logout without broadcast/refresh loops, preventing stale account data from remaining visible across tabs.
10. **Sequential-user test:** sign in A → load workspace/agents/nodes → sign out/fail refresh (including while a mutation is in flight) → sign in B in the same tab → assert no A data renders or remains in Query cache/stores, and no late A mutation callback writes into B's cache.

## 9. Local persistence and in-memory inventory

| Key / state | Owner | Contents | Clear on logout? |
| --- | --- | --- | --- |
| `referenzo-appearance-v2` | appearance store | theme, transparency, reducedMotion | No (device preference) |
| optional canvas viewport key | canvas persistence | validated `{x,y,zoom}` keyed by userId/workspace/space/graph | Cleared on reset or as part of versioned scope |
| old `referenzo-appearance` | migration cleanup | legacy value possibly containing density | Removed/ignored; never read into app state |
| session status + reset generation | coordinator | `unknown | authenticated | anonymous`, dedupe state | No persistence; process memory only |
| dev log ring buffer | dev diagnostics | redacted metadata, ≤100 entries | Memory only; dev only |

Nothing else is persisted in Phase 1–6. No tokens, CSRF values, user/workspace data, query cache, SSE events, form drafts, secrets, or dirty canvas positions.

## 10. Tests

- Query key factories: all private keys include `userId`; workspace scope nests under user+workspace; filters normalized; invalidating user/workspace scope hits nested features; public keys contain no user data.
- QueryClient retry policy: no retries on 4xx/cancel/contract; at most one transient retry; mutations zero retries.
- Auth/session: `me` focus revalidation only after the 30s stale window; visibility/focus and reconnect trigger at most one revalidation; no polling interval; transient revalidation failure preserves cached session; 401 runs refresh flow.
- Cache purge: coordinator reset (from logout/failed refresh) cancels queries, clears queries and mutations, resets canvas/account UI state, closes SSE; sequential-user test proves no data leak.
- Session guard does not leak cached workspace after 403/404.
- Cancellation ownership: Query `signal` reaches Axios; unmount/route supersession cancels only obsolete/selected query keys; cached completed data remains for revisit; non-Query supersession uses the existing cancellation helper; background only when explicit.
- Appearance store: new key shape, no density fields/attributes, legacy key ignored/removed; OS reduced-motion default.
- Canvas autosave: debounce/batch by dirty nodes; 500-item unique chunking with client-side deduplication; serialized single in-flight request per graph; generation guard ignores stale response that would clear newer edit; matching `skipped_count` treated as already persisted (no automatic refetch); reconciliation-failure refetch uses list pages with bounded cap; failure keeps dirty retry state; no full-graph invalidation per drag; navigation blocker defers until saved or explicit discard; selection URL updates.
- Large graph: viewport culling/windowing test or rendering test asserts offscreen node components are not mounted; performance measurement recorded.
- SSE cleanup on unmount/workspace/logout; debounced invalidation cancels on unmount.
- In-flight mutation protection: identity transition while a mutation is in flight prevents old-session callbacks from writing UI or Query cache.
- Cross-tab sync: two-tab logout and account switching propagate without tokens or infinite loops.
- Sensitive data absence: after agent create/rotate secret modal close, verify the one-time secret is absent from **`MutationCache`**, Query cache, `localStorage`, and logs (not just `localStorage`).
