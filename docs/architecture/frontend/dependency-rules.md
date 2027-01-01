# Dependency Rules, Public Interfaces, and Enforcement

**Status:** Approved architecture; Phase 2 ownership fixes applied.
Rule labels: **INV** required invariant · **REC** recommended convention · **OPT** optional choice · **LEGACY** current exception only.

## 1. Canonical dependency direction

```text
app/                      composition root; may compose all layers
  -> pages/ -> components/, hooks/<domain>/, store/, lib/, types/
       hooks/<domain>/  -> services/api/, types/, lib/, store selectors
         services/api/  -> services/http/, types/api/, lib/
           services/http/ -> app/config/env + own modules

Page -> Domain Hook -> Domain API -> HTTP Client   (canonical server-state path)
```

| From | May import | Rule |
| --- | --- | --- |
| `app/` | pages, components, hooks, services/api (app-level coordination only), types, store, lib, site; legacy `features/*` only during migration composition | INV |
| `pages/` | components, hooks (including `<domain>/`), types, store, lib | INV |
| `components/` | shared UI groups, types, lib; global appearance store for theme-dependent visuals; no server-state/API imports | INV/REC |
| `hooks/` | services/api, types, lib, store selectors | INV |
| `services/api/` | services/http, types/api, lib | INV |
| `services/http/` | `app/config/env` and its own modules | INV |
| `store/` | types, lib (client-only state) | INV |
| `types/` | `zod` and other `types/` modules only | INV |
| `lib/` | types, other lib modules, `app/config/env` for runtime integrations | INV |
| `site/` | own modules, styles, shared UI, global appearance store, generic hooks | INV |
| `features/` | LEGACY only; existing imports preserved until migration | LEGACY |

**Pages must not import `services/api/*` or transport directly in new or migrated code. [INV]** Route-level server state goes through a domain hook. Non-React app-level orchestration may call a domain API module directly (see [layer-responsibilities.md](./layer-responsibilities.md)).

## 2. Forbidden dependencies

- **INV:** Shared layers (`components/`, `hooks/`, `lib/`, `services/`, `site/`, `store/`, `types/`) importing `@/features/*` in production code.
- **INV:** `types/` importing any runtime layer (`lib`, `services`, `components`, `hooks`, `store`, `app`, `site`, `features`).
- **INV:** `services/http/` importing React, TanStack Query, Zustand, routes, or domain modules.
- **INV:** Components, pages, hooks, stores, lib, or site importing `axios` or `@/services/http` directly. Only `services/http/`, `services/api/`, and the transitional `lib/api.ts` may own transport imports; tests may import Axios to construct error objects.
- **INV:** Components/pages calling `fetch` directly for product API data; use a domain API module through a hook. (An enforced lint rule for `fetch` is not added in Phase 1; review catches it.)
- **INV:** Cross-feature deep imports (`@/features/<other>/internal`). Use the target feature's public barrel `@/features/<other>` only while legacy code exists; prefer promoting shared code or composing at app/page level. New cross-feature dependencies are not allowed.
- **INV:** `components/ui/` importing API/query/domain modules; primitives are presentation-only.
- **INV:** `site/` importing product features, API clients, or product stores.
- **INV:** Static import cycles between source modules.
- **INV:** New files under `src/features/`.

## 3. Public exports and internal module interfaces

- **Public surfaces (REC):**
  - Group barrels exist for shared composites (`components/feedback`, `components/mcp`, legacy `features/<name>`). Consumers import those barrels, not internal files.
  - `components/ui/*` primitives are imported by file (`@/components/ui/button`) per existing convention.
  - `types/api/<domain>` and `services/api/<domain>.api` are imported by module path; no catch-all `services/api/index.ts` or `types/api/index.ts` is needed.
  - Domain folders (`hooks/<domain>/`, `components/<domain>/`, `lib/<domain>/`) expose only what consumers need; tests stay colocated and are not re-exported.
- **Internal modules (REC):** keep folder-internal helpers unexported unless another layer needs them. Do not add a barrel solely for symmetry.
- **Named exports (REC):** prefer named exports; default exports are acceptable only for route/page entry modules where a routing convention requires them. Use `import type` for type-only imports (`verbatimModuleSyntax` is enabled).
- **Import paths (REC):** use `@/` across layers/domains; use relative imports within the same module/folder.
- **No silent public shims (REC):** do not leave re-export shims longer than one migration step; mark unavoidable transitional shims for removal.

## 4. Enforcement audit (Phase 1)

The previous agent proposed an Oxlint JS plugin, a graph-check script, Vite+ registration, and a package script. They are retained as **drafts pending approval after the following audit/corrections**:

### Retained and corrected: `apps/frontend/lint/architecture-plugin.js`

Registered in `apps/frontend/vite.config.ts` under `lint.jsPlugins` as `referenzo-arch`. Rules are errors:

| Rule | Enforces (invariant) | Allowlist / known limitation |
| --- | --- | --- |
| `referenzo-arch/no-shared-to-domain` | Shared layers (`components/`, `hooks/`, `lib/`, `services/`, `site/`, `store/`, `types/`) must not import `features/`. Resolves `@/` and relative paths. | None. Phase 2 moved shared helpers to `lib/` and graph-adapter tests to the feature that owns them. |
| `referenzo-arch/no-deep-feature-import` | Files under `features/` must not deep-import another feature's internal path. Applies to feature folder and root-level legacy feature files (Phase 1 fix). | None. Phase 2 promoted context-graph/context-spaces query keys to `hooks/<domain>/queryKeys.ts`; legacy feature key files are re-export shims. |
| `referenzo-arch/no-types-to-runtime` | `types/` may import only `types/` internal modules (and external packages such as `zod`). | None. Phase 2 moved canonical context-node/relationship graph schemas into `types/api/contextNodes.ts`. |
| `referenzo-arch/no-direct-transport` | Non-test files outside `services/http/`, `services/api/`, and `lib/api.ts` must not import `@/services/http` or `axios`. | No allowlist; test files are exempt so they can construct Axios errors. `lib/api.ts` is the recorded LEGACY exception. |

Phase 1 verification: static and dynamic imports are checked; alias and relative forms resolve; existing violations are not falsely reported; all four rules were probed with representative violations and valid imports. Phase 2 removed the initial allowlists as their violations were resolved and re-ran targeted tests, typecheck, lint, and `arch:check`.

Not enforced by this plugin (proposed invariants awaiting approval and migration; no new restrictions added merely because they are easy):
- Pages/components directly importing `services/api/*` or using `useQuery`/`useMutation`/raw query keys.
- `fetch` usage outside the HTTP layer.
- Static cycle detection is handled by `arch:check`, not the plugin.
- Allowlists may only shrink. Adding an allowlist entry requires human approval and a migration note; do not add entries to bypass a new violation.

### Retained and corrected: `apps/frontend/scripts/check-architecture.mjs` (`pnpm run arch:check`)

- Walks `.ts`/`.tsx` modules under `src/`, resolves `@/` and relative static imports, and fails on unresolved internal code imports and static import cycles.
- Phase 1 correction: replaced raw regex scanning with a lightweight lexer so import-like text in comments, string literals, and template literals no longer causes false positives. Verified import counts unchanged on the current codebase and probes confirmed both comment/string false-positive removal and static violation detection.
- Known limitation (documented, not a failure): dynamic `import()` edges are intentionally excluded, so the dynamic-only legacy chain is not reported as a static cycle. Asset extensions (CSS, JSON, images, fonts, media, wasm) are ignored for unresolved checks. It is a lightweight check, not a full parser.
- `apps/frontend/package.json` retains `"arch:check": "node scripts/check-architecture.mjs"`.
- `apps/frontend/vite.config.ts` retains the plugin registration and the four error rule entries. No new packages were installed.

### Enforcement not yet automated
Raw query keys, page/component `useQuery`/API imports, and cross-domain canonical-layer rules should be considered only after Phase 2/3 migrations reduce legacy noise. Do not expand enforcement in a way that forces legacy exceptions to be allowlisted wholesale.

## 5. Legacy exceptions and migration rule

- Existing violations are preserved for migration; see [migration-plan.md](./migration-plan.md).
- **INV:** Do not add new violations, do not add new cross-feature edges, and do not expand allowlists without documented approval.
- **INV:** When a migration removes a violation, remove its allowlist entry in the same change.
- **REC:** Do not rename or move legacy files outside an approved phase.
