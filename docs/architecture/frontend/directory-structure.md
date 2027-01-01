# Directory Structure, Ownership, and Feature Introduction

**Status:** Phase 1 draft proposal — awaiting human approval.
Rule labels: **INV** required invariant · **REC** recommended convention · **OPT** optional choice · **LEGACY** current exception.

## 1. Current tree (verified)

`apps/frontend/src/` has 221 TS/TSX modules at the audit baseline:

```text
src/
  App.tsx, main.tsx, App.css, index.css
  app/config/env.ts
  assets/                 static assets + fallback MiniAgentAvatar.tsx
  components/{ui,feedback,mcp}/
  features/               15 legacy product folders + InspectorPanel.tsx, OverviewPanel.tsx
  hooks/                  useSmoothScroll.ts, useDebouncedValue.ts
  lib/                    pure helpers, integrations, legacy *Api.ts modules
  services/http/, services/api/
  site/{brand,components,data,pages,shared}/
  store/                  useAppearanceStore.ts, useInspectorStore.ts
  styles/{m3,site}/
  test/setup.ts
  types/api/              six schema modules
```

Current `app/` is config-only; `pages/` does not exist. Do not read the target below as existing implementation.

## 2. Proposed target structure

**INV:** New code uses **technical layers first**, with optional domain subdirectories inside a layer. Business features span layers; they are not nested under `features/`.

```text
src/
  app/                 composition root: bootstrap, providers, router, shell, config/env
  pages/               route/screen entry: pages/<domain>/<Name>Page.tsx
  components/
    ui/                M3/shadcn-style primitives (existing)
    feedback/          shared feedback composites (existing)
    mcp/               shared MCP visuals (existing)
    <domain>/          domain UI reused within that domain (target)
  hooks/
    <domain>/          domain TanStack Query hooks + queryKeys.ts (target)
    use*.ts            cross-cutting generic hooks (existing pattern)
  services/
    http/              transport only (existing)
    api/               endpoint modules: <domain>.api.ts (existing pattern)
  types/
    api/<domain>.ts    canonical backend contracts: Zod schemas, DTOs, inputs
    <domain>.ts        frontend-only shared types only if needed (OPT)
  store/
    use*Store.ts       global client-only stores (existing)
    <domain>/          domain UI stores if justified (OPT)
  lib/                 pure helpers, adapters, formatters, integrations
    <domain>/          optional grouping for pure domain helpers (OPT)
  styles/              tokens and shared CSS (existing)
  site/                isolated public marketing surface (existing)
  assets/              imported static assets (existing)
  test/                Vitest setup + shared test helpers (existing setup)
  features/            LEGACY ONLY — frozen for new work
```

**INV:** Do not create a top-level `api/` or `utils/` layer; retain `services/api`, `services/http`, and `lib`.
**INV:** Do not require every domain to have every folder or file. Create only the layers a feature actually needs (see section 4).
**REC:** Domain subfolder names are lowercase/kebab-case (`context-graph`, `context-spaces`); file names follow [naming-conventions.md](./naming-conventions.md).
**OPT:** Small domains may keep flat files inside a layer (for example `services/api/workspaces.api.ts`) rather than creating a domain folder.

## 3. Folder ownership / placement table

| Artifact | Owner (proposed target) | Rule |
| --- | --- | --- |
| Runtime config, bootstrap, providers, router, shell | `app/` | INV for new app-level code; current `App.tsx`/`main.tsx` remain LEGACY until an approved migration. |
| Route/screen entry | `pages/<domain>/<Name>Page.tsx` | INV for new/migrated pages; thin composition calling domain hooks. |
| Backend DTO, input, enum, Zod schema | `types/api/<domain>.ts` | INV; single canonical owner. |
| Frontend-only shared type | `types/<domain>.ts` or colocated | OPT when not backend-owned. |
| Endpoint module (path/verb/schema wiring) | `services/api/<domain>.api.ts` | INV; imports schemas from `types/api`; transport from `services/http` for new code. |
| HTTP transport/auth/CSRF/refresh/cancel/errors/redaction/log hooks | `services/http/` | INV; do not duplicate or import from UI/domain layers. |
| Domain query/mutation hooks + query-key factory | `hooks/<domain>/` (`queryKeys.ts`) | INV for new/migrated server-state React usage. |
| Cross-cutting generic hook | `hooks/` | REC; no product API endpoint calls. |
| UI primitive | `components/ui/` | Existing pattern; no API/Query/domain/store (except global appearance where already shared). |
| Shared composite UI | `components/feedback/`, `components/mcp/`, future shared groups | REC; requires 2+ domain consumers; stories required. |
| Domain-specific UI | `components/<domain>/` | REC; domain-only, presentational by default. |
| Page-private component | Colocated with page | OPT. |
| Global client-only store | `store/` | INV; UI/preferences only. |
| Domain client-only UI store | `store/<domain>/` | OPT when a domain needs shared UI state. |
| Pure helper/adapter/formatter | `lib/` or `lib/<domain>/` | INV: no schemas, endpoints, React, or feature imports. |
| Runtime integration/bridge | `lib/<integration>/` | REC grouping when touched; not API/schema ownership. |
| Tests | Colocated `*.test.ts(x)` | INV for logic; shared helpers in `test/`. |
| Stories | Colocated `*.stories.tsx` | REC/required for reusable components per component standards. |
| Legacy product implementation | `features/` | LEGACY; no new files; move only in approved migration phases. |

## 4. Introducing or extending a domain (manual process)

**No generator exists.** Until Phase 5, follow this checklist. Introduce only the parts the feature needs.

1. **Schema first (if the backend contract needs a type):** add or extend `types/api/<domain>.ts` with Zod schemas and inferred DTO/input types. Reuse existing canonical enums/schemas; never duplicate a contract in `lib/` or a feature file.
2. **Endpoint module (if there is a network call):** add `services/api/<domain>.api.ts`; import schemas from `types/api`, `apiRequest`/`RequestOptions` from `@/services/http`. Decide cancellation/background behavior per `.agents/rules/api-and-query-rules.md`; ask if unclear.
3. **Hooks (if React/Query lifecycle or caching benefits):** add `hooks/<domain>/queryKeys.ts` and focused hooks in `hooks/<domain>/use*.ts`. Hooks own `useQuery`/`useMutation`, invalidation, `enabled`, and Query cache behavior. Do not create a hook for a pure helper or non-React operation that gains nothing from React Query (REC).
4. **Pure logic (if any):** put formatters, adapters, normalizers in `lib/<domain>/` with tests, not in `queryKeys.ts` or components.
5. **UI (if needed):** put domain UI reused within the domain under `components/<domain>/`; shared UI goes to `components/ui|feedback|mcp` with a story. Shared extraction requires a real second consumer.
6. **Client state (only if justified):** use `store/<domain>/` for UI-only selection/filters/viewport/dialogs. Do not store server entities or URL-owned state (see [layer-responsibilities.md](./layer-responsibilities.md)).
7. **Page/route:** add `pages/<domain>/<Name>Page.tsx` that composes domain hooks and components. Wire it into the app's current routing mechanism; router migration is deferred. Pages must not call `services/api` or transport directly in new/migrated code.
8. **Tests/stories:** add colocated tests for schemas, pure helpers, hooks, and behavior; stories for reusable components.
9. **Validate:** run the commands in [testing-strategy.md](./testing-strategy.md), including lint and `arch:check`.

**Extending an existing domain:** follow the same layer rules and reuse that domain's existing schema/API/keys/hooks instead of creating parallel modules. Do not add cross-domain imports into another domain's internal folders; promote shared code to a shared layer.

## 5. Future feature development workflow (Phase 5 scope — generator not built)

**INV:** A future generator must place files into the global technical layers shown above, never into a nested feature-first folder. **No generator is implemented now.**

Before scaffolding, decide which layers the feature actually requires:

| Capability | Layer destination | Required when |
| --- | --- | --- |
| Backend types/schemas | `types/api/<domain>.ts` | Feature has backend payloads/inputs. |
| API endpoints | `services/api/<domain>.api.ts` | Feature performs HTTP operations. |
| Query hooks / key factory | `hooks/<domain>/` | Server state is consumed through React Query or React lifecycle. |
| Mutations | `hooks/<domain>/` (or pure API for non-React orchestration) | Feature changes server state. |
| Components | `components/<domain>/` (or shared group) | UI is reused in the domain or shared by domains. |
| Pages/routes | `pages/<domain>/` + app routing module | Feature has a route/screen. |
| Store | `store/<domain>/` | Feature genuinely needs shared client-only UI state. |
| Adapters/helpers | `lib/<domain>/` | Feature has pure logic worth unit testing. |
| Tests | Colocated next to each module | Per [testing-strategy.md](./testing-strategy.md). |
| Stories | Colocated with reusable components | Per component standards. |

**OPT:** Scaffolding may offer optional capabilities (types, API, query hooks, mutations, components, pages/routes, store, adapters, tests, stories) and create only selected ones. Prefer a small template set over a large generic skeleton. Revisit this workflow after Phases 2–4 stabilize the layer conventions.

## 6. Legacy-to-target mapping

Detailed path mappings, ownership rationale, risks, and suggested domain order live in [migration-plan.md](./migration-plan.md). Do not move legacy files outside an approved migration phase.
