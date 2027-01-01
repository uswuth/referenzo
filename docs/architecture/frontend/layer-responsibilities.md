# Layer Responsibilities, State, API, and Type Ownership

**Status:** Approved architecture; Phase 2 ownership fixes applied.
Rule labels: **INV** required invariant · **REC** recommended convention · **OPT** optional choice · **LEGACY** current exception only.

## 1. Layer responsibility matrix

| Layer | Owns | Must not own / import | Rule |
| --- | --- | --- | --- |
| `app/` | Composition root: bootstrap, providers/QueryClient, routing/shell, runtime config, app-level session coordination, dev-only diagnostics wiring | Product UI sections, API endpoint/schema definitions, reusable primitives | INV (target module boundaries); current `App.tsx`/`main.tsx` are LEGACY |
| `pages/<domain>/` | Route/screen entry composition; connecting domain hooks to components; route-level loading/empty/error composition | Endpoint calls, raw query keys, `useQuery`/`useMutation` in new/migrated code, transport clients | INV |
| `components/ui/` | Presentation primitives, typed props, variants, a11y states, stories | API/Query/domain/store logic and domain imports; no transport | INV |
| `components/feedback/`, `components/mcp/`, shared groups | Reusable composite UI used across domains | Product data fetching, endpoint calls, domain-specific state | INV |
| `components/<domain>/` | Domain-specific UI reused within the domain | Imports from another domain's internals; endpoint calls; direct Query/API usage in new code | REC |
| `hooks/` | Generic cross-cutting hooks with no product endpoint coupling | DTO/schema ownership, endpoint path construction | REC |
| `hooks/<domain>/` | TanStack Query hooks, mutations, query-key factories, domain React state hooks | Schemas, raw transport calls, UI rendering | INV |
| `services/api/` | One endpoint module per backend resource: path construction, HTTP verb, schema wiring, `RequestOptions` forwarding | React hooks, Query, Zustand, components, pages, feature imports | INV |
| `services/http/` | Axios client, CSRF, refresh coordination, cancellation, error normalization/classification, redaction, logging hooks | React, TanStack Query, Zustand, routing, domain schemas/components | INV |
| `types/api/` | Canonical backend-mirrored Zod schemas, inferred DTOs/input types, enums | Runtime imports from `lib`, `services`, `components`, `hooks`, `store`, `app`, `site`, `features`; React/Axios | INV |
| `store/` | Client-only global state: preferences/UI flags, diagnostics (split from navigation) | Server entities, query caches, credentials/tokens, URL-owned route state | INV |
| `lib/` | Pure helpers, formatters, adapters, integrations/bridges, identity helpers | API schemas/DTO ownership, endpoint modules, React components/pages, feature imports | INV |
| `styles/`, `assets/` | Tokens/CSS, imported static assets | Runtime logic/components (legacy `MiniAgentAvatar.tsx` is LEGACY) | REC/INV |
| `site/` | Isolated public marketing surface | Product `features/`, API clients, product stores | INV |
| `features/` | **LEGACY:** current product implementation awaiting migration | Any new files or new dependencies from shared layers | LEGACY |
| `test/` | Vitest setup and shared render wrappers/fixtures | Production code | REC |

## 2. Canonical server-state path (INV)

```text
Page (route composition)
  -> Domain Hook (TanStack Query + query keys)
    -> Domain API (services/api/<domain>.api.ts)
      -> HTTP Client (services/http/)
```

- Pages and reusable UI components must not independently implement server-state fetching or call domain API modules directly in new or migrated code. **[INV]**
- Domain hooks own `useQuery`/`useMutation`/`useInfiniteQuery` usage, invalidation, `enabled`, and Query cache behavior. **[INV]**
- Domain API modules own endpoint paths, HTTP verbs, schema parsing, and request options. **[INV]**
- Do **not** introduce artificial hooks for operations that do not benefit from React Query or React lifecycle integration. **[INV]** Non-React orchestration (app bootstrap/session coordination, tests, background setup) may call a domain API module directly; route/UI server state still goes through a domain hook.
- Shared/primitive UI components never fetch server data; data arrives through props. A domain-specific UI component that genuinely needs server state should consume a hook from its own domain rather than calling API modules or Query directly **[REC]**; prefer keeping pages as the data-composition point.

## 3. State ownership

| State category | Owner | Rule |
| --- | --- | --- |
| Server/remote data | TanStack Query via `hooks/<domain>/` | INV: pass `{ signal }` for cancellable reads where supported; use query-key factories; never copy fetched entities into Zustand. |
| Shareable navigation state (route, selected entity IDs, filters in URL) | URL / app routing | INV direction; current manual routing in `App.tsx` is LEGACY; router migration deferred. |
| Ephemeral UI state (selection, dialogs, panel open, drag, viewport) | Component state or domain UI store | REC: use component state first; store only when shared across components. |
| Forms | Local state / React Hook Form + Zod | REC; submit via mutation hooks. |
| Global UI preferences | `store/useAppearanceStore.ts` (Zustand + persist) | Existing allowed pattern; non-sensitive, versioned storage only. |
| Session/auth | Query `["me"]` / legacy `lib/api.ts` today; target app session module + typed API/hook | INV: HttpOnly cookies own credentials; never store tokens in JS storage. |
| Dev API diagnostics | `useInspectorStore` log buffer today | LEGACY: must be split from navigation; target dev-only diagnostics store. |
| Real-time stream state | Feature hook (current `useObservatoryStream` uses native `EventSource`) | REC: memory-only connection/events; migrate to canonical hook when the domain moves. |

**Zustand justification (INV):** use a store only when state is client-only, shared across distant components, and not owned by URL/server cache/component state. Do not create a store for server data, derived data, single-component state, or route identity.

## 4. API and type ownership

- **Canonical contract owner (INV):** backend DTOs, request/response types, enums, and Zod schemas belong in `types/api/<domain>.ts`. One schema per concept; runtime layers import from `types/api`, never the reverse.
- **Endpoint owner (INV):** `services/api/<domain>.api.ts` owns path builders, requests, and schema wiring. New endpoint modules import `apiRequest`/`RequestOptions` from `@/services/http`. Existing modules may keep `@/lib/api` until migrated. **[LEGACY]**
- **Transport owner (INV):** `services/http/` owns Axios, CSRF, refresh coordination, cancellation, error classification, redaction, and log-listener hooks. Do not add transport logic to `lib`, `services/api`, components, hooks, or stores.
- **`lib/api.ts` (LEGACY mixed facade):** currently contains transport re-exports, module-load log wiring to `useInspectorStore`, auth/profile/session/geography/health schemas/endpoints, and session-termination coordination. It must shrink, not grow; splitting it requires characterization tests for auth/refresh/cancel/session behavior and belongs to an approved phase.
- **Legacy API modules (LEGACY):** `lib/contextGraphApi.ts`, `lib/contextSpacesApi.ts`, `lib/observatoryApi.ts`, `lib/desktopAuthApi.ts` still own schemas and endpoints. Do not add new endpoints/schemas there; migrate per [migration-plan.md](./migration-plan.md).
- **Resolved contract debts (Phase 2):** canonical `directiveSchema` is the single directive contract (permissive `contextDirectiveSchema` removed after compatibility tests verified backend scopes/statuses); graph node/relationship schemas and DTOs live in `types/api/contextNodes.ts` with `lib/contextGraphApi.ts` reduced to endpoint code plus compatibility re-exports; `workspaceSummarySchema`/`WorkspaceSummary` live in `types/api/workspaces.ts` with `lib/observatoryApi.ts` re-exporting for legacy consumers.
- **No duplicate contracts (INV):** never define a second permissive or feature-local copy of a DTO/enum. Reuse canonical schemas or promote shared contract types to `types/api/`.

## 5. Utilities, adapters, and shared promotion

- **Pure logic (INV):** formatters, normalizers, payload summarizers, metadata maps, and graph adapters belong in `lib/` (or `lib/<domain>/`) with unit tests, not in `queryKeys.ts` files or components.
- **Query-key files contain only cache-identity factories and closely related key helpers (REC):** no formatters, metadata tables, or transport calls.
- **Promotion path (REC):**
  1. Keep code local while one folder uses it.
  2. If multiple screens in one domain need it, move it to that domain's layer folder (`components/<domain>`, `hooks/<domain>`, `lib/<domain>`).
  3. If multiple domains need it, promote it to the appropriate shared layer (`components/ui|feedback|mcp`, `hooks/`, `lib/`, `types/api/`, `services/api/`) and update all consumers. Do not leave duplicate copies or cross-domain re-export shims.
- **Shared code has no product-domain imports (INV):** shared layers must not import `features/*` or another domain's internal files.

## 6. Legacy exceptions currently present

These remain after Phase 2 and must not be treated as precedent or expanded: pages/components calling `useQuery`/APIs or using raw keys; `lib/*Api.ts` and `lib/api.ts` endpoint/schema ownership; cross-feature imports in `context-graph` (`CanvasPage` consumes `context-spaces` public barrel for selection state/key) and `context-spaces` (lazy composition of directives/assets/proposals/verification and dynamic context-graph store access); feature-local query key factories not yet promoted (`assets`, `proposals`, `verification`, `directives`); `useInspectorStore` mixing navigation/logs; `App.tsx` manual routing/composition; unused `App.css`; component under `assets/`. Migration entry criteria and removal steps are in [migration-plan.md](./migration-plan.md).
