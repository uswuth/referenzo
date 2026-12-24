# API, Cancellation, Debounce & Query Optimization Rules

Mandatory rules for every new module, feature, hook, or UI component in Referenzo.

## 1. API Request Cancellation (`cancelPrevious` / `background`)

Whenever creating or modifying a module, hook, or component that makes API calls:

- **Always decide and specify** whether the call is cancellable or must run in the background via `RequestOptions` in `apps/frontend/src/lib/api.ts`:
  - `background: false` (default for user-initiated reads/searches/filters) — pass TanStack Query's `{ signal }` and allow superseding older in-flight requests (`cancelPrevious: true`) so navigation or newer actions abort stale calls cleanly.
  - `background: true` — use **only** when work must continue even if the user navigates away or triggers another action (e.g., long-running generation, exports, background saves).
- **If it is unclear** whether a new endpoint/action should be cancellable or run in the background, **ask the user before implementing**.
- Never surface `CANCELLED` errors (`isCancelledError(err)`) as user-facing error banners or Inspector `NETWORK_ERROR` entries.
- Route/tab changes and logout/deactivation call `cancelPendingRequests()`; background calls survive automatically.

## 2. Debounce (Global Utility Only)

- Never implement local `setTimeout` debounce helpers inside components.
- Always reuse the global utilities:
  - `useDebouncedValue` / `useDebouncedCallback` from `@/hooks/useDebouncedValue`
  - `debounce` / `DEFAULT_DEBOUNCE_MS` from `@/lib/debounce`
- Every search box, autocomplete, or text filter that triggers an API call **must** be debounced (typically `200–300ms`) so typing never fires one request per keystroke.
- Discrete controls (select dropdowns, status toggle buttons, clear buttons) should apply immediately and cancel any pending debounced text search.

## 3. Single-Request View Loading & Lazy Dropdown Lists

- **Never** fetch reference/list endpoints (`countries`, `states`, `cities`, catalogs, etc.) on page open just to display a saved ID.
- Return the display label directly in the parent payload (e.g., `country_name` in `GET /api/v1/profiles/me`) so opening a view takes **one API call**.
- Only enable list/search queries (`enabled: isOpen`) when the user actually opens a dropdown to edit or search.
- Bound every list query with a `limit` and server-side search parameter `q` — never load unbounded tables into the client.

## 4. TanStack Query Caching & `staleTime` Optimization

- Use **TanStack Query** for all server state so data is cached, deduplicated, and never needlessly refetched when switching tabs.
- Choose explicit `staleTime` by data volatility:
  - **Session/profile & rarely changing data** (e.g., `["me"]`, `["geography", ...]`, `["platform-info"]`, agent catalog): use a long `staleTime` (e.g., `Infinity` or `10+ minutes`) and update/invalidate explicitly after mutations (`queryClient.invalidateQueries` / `setQueryData`).
  - **Operational data** (e.g., Observatory agents/summary): update via SSE/event invalidation rather than aggressive polling.
  - **Do not poll** `/api/v1/health` in the frontend.
- Always pass TanStack Query's `{ signal }` to `api.*` / `observatoryApi.*` query functions.
