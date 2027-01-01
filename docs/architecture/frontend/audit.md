# Frontend Current-State Audit Baseline

**Status:** Supporting evidence for the Phase 1 proposal; not an approved architecture.
**Method:** Read-only inspection of `apps/frontend/src/`, configuration, and scripted import scans at 2026-12-30 / commit `9bd695c` (working tree includes uncommitted canvas work and the previous agent's unapproved architecture drafts). No product source files were moved or refactored for this audit.

Evidence labels: **[V]** verified from source/configuration; **[I]** inferred from structure; **[N]** requires further investigation.

## 1. Inventory [V]

| Area | TS/TSX modules | Observations |
| --- | ---: | --- |
| Root (`App.tsx`, `main.tsx`) | 2 | `App.tsx` is shell, router, auth gate, tab navigation, canvas launcher, and site switch; `main.tsx` creates the `QueryClient` inline; `App.css` is not imported. |
| `app/` | 2 | Only `config/env.ts` + test. |
| `assets/` | 1 | One fallback TSX component (`MiniAgentAvatar.tsx`) alongside static assets. |
| `components/` | 48 | `ui/`, `feedback/`, `mcp/`; mostly clean shared UI with stories. |
| `features/` | 92 | 15 legacy folders + `InspectorPanel.tsx`, `OverviewPanel.tsx`. |
| `hooks/` | 2 | `useSmoothScroll`, `useDebouncedValue`. |
| `lib/` | 17 | Mixed pure helpers, runtime integrations, legacy API/schema modules, tests. |
| `services/` | 19 | `http/` transport + tests; `api/` endpoint modules + tests. |
| `site/` | 29 | Isolated public marketing surface. |
| `store/` | 2 | `useAppearanceStore`, `useInspectorStore`. |
| `types/` | 6 | `types/api/*` schema modules; incomplete ownership (see F1/F2). |
| `test/` | 1 | Vitest setup only. |
| **Total** | **221** | **18 test files, 28 story files.** |

Feature-folder shape: **[V]** only `assets`, `directives`, `proposals`, and `verification` use `components/hooks/pages/store/utils`. `context-graph` has `pages/` plus flat files; the remaining folders are flat. This inconsistency is evidence that the feature-first convention was not consistently applied.

## 2. Import graph evidence [V]

- 623 resolved internal static imports; 0 unresolved TypeScript/module imports; 0 static import cycles.
- Non-code imports are assets: CSS, JSON manifests, images.
- One dynamic-only cycle chain: `features/context-spaces/index.ts -> ContextSpacesPage.tsx -> (dynamic) features/directives -> DirectivesPage -> useDirectives -> features/context-graph -> CanvasPage -> features/context-spaces`. It is not a static cycle but is real coupling. **[V from source; runtime impact I]**
- No production shared-layer module imports `features/*`; `App.tsx` is the composition-root exception. Four tests under `services/api/` import feature helpers (F5).
- No production module outside `services/http`, `services/api`, and `lib/api.ts` imports Axios/transport directly. [V]

## 3. Findings

### F1. Legacy API modules own schemas and endpoints [V]
`lib/contextGraphApi.ts`, `lib/contextSpacesApi.ts`, `lib/observatoryApi.ts`, and `lib/desktopAuthApi.ts` define both Zod schemas/types and endpoint functions. `lib/api.ts` is a mixed ~440-line facade containing transport re-exports, auth/profile/session/geography/health schemas and endpoints, session-termination coordination, and module-load wiring of the HTTP log listener to `useInspectorStore`.

### F2. Schema ownership is duplicated and inconsistent [V]
- `lib/contextGraphApi.ts#contextDirectiveSchema` uses permissive `default_retrieval_scope: z.string()`; `types/api/directives.ts#directiveSchema` uses canonical enums (`retrievalScopeSchema`, `directiveStatusSchema`). Whether real payloads would fail stricter parsing is **[N]**.
- `types/api/contextNodes.ts` imports `nodeTypeSchema`/`relationshipTypeSchema` from `lib/contextGraphApi.ts` (types → legacy runtime).
- `services/api/workspaces.api.ts` imports `workspaceSummarySchema` from `lib/observatoryApi.ts`; `types/api/workspaces.ts` owns only the create input.

### F3. Server-state fetching is not consistently behind domain hooks [V]
Direct `useQuery`/`useMutation`/`useInfiniteQuery` calls appear in UI files: `App.tsx`, `features/auth/AuthPage.tsx`, `features/context-graph/pages/CanvasPage.tsx`, `ContextGraphCanvas.tsx`, `ContextSpacesPage.tsx`, `DesktopConsentPage.tsx`, `ObservatoryPage.tsx`, `ObservatoryAgentDetailsView.tsx`, `ProfilePage.tsx`, `SessionsPage.tsx`. Raw query-key arrays (`["me"]`, `["workspaces"]`, `["observatory", ...]`, `["geography", ...]`, `["sessions"]`, `["platform-info"]`, `["health"]`, `["desktop-auth-transaction", ...]`, inline graph keys in `useVerification.ts`) are used instead of key factories. Several of these files also call API modules directly.

### F4. Cross-feature coupling remains [V]
- `features/context-graph/pages/CanvasPage.tsx -> @/features/context-spaces` (keys/state).
- `features/context-spaces/ContextSpacesPage.tsx` dynamically imports `directives`, `assets`, `proposals`, `verification`, and `context-graph` pages.
- `features/directives/hooks/useDirectives.ts` and `features/proposals/hooks/useProposals.ts -> @/features/context-graph` (query keys).
- `features/proposals/hooks/useProposals.ts` deep-imports `@/features/context-spaces/queryKeys`.
Root-level legacy files (`InspectorPanel.tsx`, `OverviewPanel.tsx`) currently do not import other features.

### F5. Shared-layer tests import feature internals [V]
`services/api/{assets,directives,proposals,verification}.api.test.ts` import feature helpers/adapters (`formatByteSize`, `adaptGraphToCanvas`, proposal/verification key helpers). This is test-only coupling but confirms helpers are misplaced.

### F6. Composition and state concerns [V]
- `App.tsx` combines auth gate, manual `window.history` routing, tab navigation, desktop-auth selection, site switch, and lazy canvas loading.
- `main.tsx` constructs the only `QueryClient` inline.
- `store/useInspectorStore.ts` mixes product navigation (`activeTab: DashboardTab`) with the API log ring buffer.
- `store/useAppearanceStore.ts` is a legitimate global preference store.
- `features/context-graph/useContextGraphStore.ts` is UI-only (selection, viewport, visibility, inspector open) while graph entities stay in TanStack Query. `showSemanticEdges` appears unused; confirm before removal **[N]**.

### F7. Misplaced helpers and assets [V]
- `formatByteSize` lives in `features/assets/utils/queryKeys.ts`.
- `summarizeProposalPayload` / `getProposalTargetId` live in `features/proposals/utils/queryKeys.ts`.
- Verification metadata/normalizers live in `features/verification/utils/queryKeys.ts`.
- `lib/desktopAuthBridge.ts` and `lib/mcpIdentity.ts` are flat integration/helper modules (not API/schema owners).
- `features/mcp-agents/AgentAvatar.tsx` overlaps conceptually with `components/mcp/*` (`[N]` until prop/behavior equivalence is checked).
- `assets/mcp-agents/fallback/MiniAgentAvatar.tsx` is a React component under static assets.
- `hooks/useDebouncedValue.ts` implements a local timeout debounce despite `lib/debounce.ts`, and triggers React refs lint warnings.
- `src/App.css` is unused by `main.tsx` (verify before deletion).

### F8. Test and story coverage gaps [V]/[I]
18 test files and 28 story files exist. Tests concentrate in env config, HTTP transport, legacy API modules, graph adapter, desktop auth, observatory helpers, and a few components. **[I]** Page-level coverage is thin: no tests for `App`, `ContextSpacesPage`, `CanvasPage`, `ObservatoryPage`, `ProfilePage`, `SessionsPage`, auth flows, or most hooks/stores. Stories exist for UI primitives, MCP avatar, several feature cards, and a few panels; several primitives/pages lack stories. **[V]**

### F9. Documentation drift [V]
`docs/frontend/*.md` are Phase 0 proposals that conflict with the current tree (TanStack Router as current, Storybook removed, no source changes). The previous agent had added an unapproved supersession banner to the tracked `docs/frontend/architecture.md`; Phase 1 removed that banner so the tracked file is back to its original content. `docs/frontend/*` remains historical unless a future approved change updates or archives it.

## 4. Strengths to preserve [V]

- `services/http/` is a well-isolated transport layer with focused tests and no React/Query/store imports.
- `services/api/` already has the right endpoint-module shape for newer resources.
- `types/api/` is a growing schema layer.
- `components/{ui,feedback,mcp}` are coherent shared groups with stories.
- Canvas UI state is separated from server graph entities in `useContextGraphStore`.
- `site/` is isolated from product features and API code.

## 5. Conclusion

The codebase supports the proposed layer-first direction without a rewrite. The main work is ownership correction and incremental migration, not replacing existing infrastructure. **No finding here constitutes approval of the proposed architecture or permission to migrate code.**
