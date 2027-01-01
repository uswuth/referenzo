# Naming Conventions

**Status:** Phase 1 draft proposal — awaiting human approval.
Rule labels: **INV** required invariant · **REC** recommended convention · **OPT** optional choice · **LEGACY** current exception only.

These conventions follow existing repository patterns. Do not opportunistically rename legacy files; apply them to new files and files being migrated.

## 1. Files and directories

| Artifact | Location | Convention | Rule | Example |
| --- | --- | --- | --- | --- |
| Layer directory | `src/` | lowercase singular layer name | INV | `app`, `pages`, `hooks`, `store`, `lib`, `types`, `services`, `components`, `site` |
| Domain subfolder | Inside a layer | lowercase kebab-case | REC | `hooks/context-graph/`, `components/context-spaces/` |
| UI primitive | `components/ui/` | kebab-case `.tsx` | REC | `button.tsx`, `dropdown-menu.tsx` |
| Shared/domain component | `components/.../` | PascalCase `.tsx` | REC | `EmptyState.tsx`, `CanvasToolbar.tsx` |
| Page component | `pages/<domain>/` | PascalCase `<Name>Page.tsx` | REC | `CanvasPage.tsx`, `AssetsPage.tsx` |
| Hook | `hooks/.../` | camelCase `use<Name>.ts` | REC | `useAssetsList.ts`, `useSmoothScroll.ts` |
| Zustand store | `store/.../` | camelCase `use<Name>Store.ts` | REC | `useAppearanceStore.ts` |
| Query-key factory | `hooks/<domain>/queryKeys.ts` | file `queryKeys.ts`; export `<domain>Keys` | REC | `assetsKeys`, `contextGraphKeys` |
| API endpoint module | `services/api/` | `<domain>.api.ts`; export `<domain>Api` | REC | `assets.api.ts` -> `assetsApi` |
| Backend schema/type module | `types/api/` | `<domain>.ts` | REC | `assets.ts`, `proposals.ts`, `contextNodes.ts` |
| Pure helper/adapter | `lib/.../` | camelCase `.ts` | REC | `debounce.ts`, `graphAdapter.ts` |
| Integration module | `lib/<integration>/` | camelCase `.ts` | OPT grouping | future `lib/desktopAuth/bridge.ts` |
| CSS/token file | `styles/` | kebab-case `.css` | REC | `m3-expressive-tokens.css` |
| Unit test | Colocated | `<Name>.test.ts` / `.test.tsx` | REC | `graphAdapter.test.ts` |
| Storybook story | Colocated | `<Name>.stories.tsx` | REC | `button.stories.tsx`, `AssetCard.stories.tsx` |
| Shared test helper | `test/` | camelCase `.ts`/`.tsx` | OPT | future `renderWithQueryClient.tsx` |
| Barrel | Group/feature root | `index.ts` | OPT | `components/feedback/index.ts`; legacy `features/*/index.ts` |

**INV:** No new `features/<name>/` directories or files. Existing `features/` names are legacy and unchanged until migration.

## 2. Symbols and types

- **Components (REC):** PascalCase; file name matches the primary component (`AssetCard`, `CanvasToolbar`).
- **Hooks (REC):** `use` + PascalCase noun/verb (`useAssetsListQuery`, `useProposalMutations`). Consistency within a domain matters more than a required suffix.
- **Stores (REC):** `use<Thing>Store`; state interface `<Thing>State` or `<Thing>UiState`.
- **Zod schemas (REC):** camelCase ending in `Schema` (`assetSchema`, `createAssetInputSchema`, `retrievalScopeSchema`).
- **Inferred types/DTOs (REC):** PascalCase. Use `DTO` suffix for backend response DTOs (`ContextNodeDTO`), `Input` for API inputs (`CreateWorkspaceInput`), plain names for view/domain types where appropriate (`ContextSpace`).
- **Enums/unions (REC):** PascalCase type; values match the backend contract strings (`DirectiveStatus`, `"active" | "archived"`). Do not remap backend enum strings casually.
- **Query keys (INV):** factories return `as const` arrays; keys represent cache identity only. **REC:** nested factories (`all`, `lists`, `list`, `detail`).
- **API clients (REC):** `<domain>Api` object; methods use verbs matching the operation (`list`, `create`, `update`, `archive`, `restore`); path builders remain private module functions.
- **Query functions (REC):** descriptive verb phrases (`listAssets`, `createDirective`, `decideProposal`); avoid vague names (`getData`, `fetchStuff`).
- **Booleans (REC):** prefix `is`, `has`, `can`, or `should`; avoid boolean-prop explosions—prefer variant unions where variants exist.
- **Event handlers (REC):** props `on<Action>`; local handlers `handle<Action>`.
- **Constants (REC):** `UPPER_SNAKE_CASE` for module-level primitives; camelCase for derived config objects.
- **Types/typing (INV):** no `any` in new code; use `unknown` and narrow. Explicit prop interfaces for components (`AssetCardProps`, `ContextGraphCanvasProps`). No `I` prefix on interfaces.

## 3. Import/export and decomposition

- **INV:** Use `import type` for type-only imports (`verbatimModuleSyntax` enforces this).
- **REC:** Named exports; default exports acceptable only for route/page entry modules where required by routing.
- **REC:** Use `@/` across layers/domains; relative imports within the same module/folder.
- **REC:** Barrels export only the public surface; avoid `export *` from internal modules.
- **REC:** Keep modules roughly under 300–400 lines; decompose by responsibility (container/presentational, query hook/adapter, schema/API, state/transport). Files over ~500 lines are candidates for decomposition when touched; existing large files (`App.tsx`, `ContextGraphCanvas.tsx`, `lib/api.ts`) are migration targets, not templates.

## 4. Legacy names not to extend

- `lib/*Api.ts` files (schemas + endpoints) — migrate to `types/api/` + `services/api/`.
- Feature `utils/queryKeys.ts` files that export formatters/metadata — split as files are migrated.
- Root `features/InspectorPanel.tsx`, `features/OverviewPanel.tsx` — legacy; migrate in an approved phase.
- `lib/api.ts` as a home for new endpoints/schemas — add to canonical layers instead.
