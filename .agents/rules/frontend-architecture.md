# Frontend Architecture Rules (Phase 1 Draft)

**Status:** draft for human review; **not approved**. Do not start migration phases or architectural refactors until the human owner approves the proposal.

Reference: `docs/architecture/frontend/overview.md` (index of the eight proposed documents: audit, directory structure, layer responsibilities, dependency rules, naming, testing, migration).
Working skill: `.agents/skills/referenzo-frontend-arch/SKILL.md` (reconstructed Phase 1 draft).
Visual/M3E rules remain owned by `referenzo-m3-expressive` and `.agents/rules/component-standards.md`; API cancellation/caching rules by `.agents/rules/api-and-query-rules.md`; reuse rules by `.agents/rules/test-reuse.md`.

Rule labels in the docs: **INV** required invariant, **REC** recommended, **OPT** optional, **LEGACY** current exception only.

## Non-negotiable constraints for new and migrated code

1. **Layer-first, domain-organized.** Place files by responsibility: `pages/<domain>/`, `hooks/<domain>/`, `services/api/<domain>.api.ts`, `types/api/<domain>.ts`, `components/<domain>/`, `store/<domain>/`, `lib/<domain>/`. Optional domain subfolders inside layers only when useful.
2. **`features/` is legacy and frozen.** No new files, folders, or imports into `features/`. Do not automatically migrate existing feature code; follow `migration-plan.md` one approved phase at a time.
3. **Canonical server-state path:** `Page -> Domain Hook -> Domain API -> HTTP Client`.
   - Pages compose route UI; domain hooks own TanStack Query + query keys; `services/api` owns endpoint calls; `services/http` owns transport/auth/CSRF/refresh/cancel/errors/redaction.
   - New/migrated pages and reusable UI components must not implement server-state fetching or call `services/api`/`lib/*Api`/transport directly.
   - Do not add artificial hooks for operations that gain nothing from React Query or React lifecycle; non-React app orchestration may call a domain API directly.
4. **Type ownership is singular.** Backend DTOs/inputs/enums/Zod schemas live in `types/api/<domain>.ts`. Never duplicate or permissively re-declare a contract; `types/` imports only `zod` and other `types/` modules.
5. **Transport stays behind API modules.** Only `services/http/`, `services/api/`, and the transitional legacy `lib/api.ts` may import `axios`/`@/services/http`. Tests may import Axios to construct errors. New endpoint modules import `apiRequest`/`RequestOptions` from `@/services/http`.
6. **State ownership.** TanStack Query owns server data; never copy fetched entities into Zustand. URL owns shareable navigation state. Zustand only for client-only UI state; component state first when local. `useInspectorStore.activeTab` mixing navigation/logs is LEGACY.
7. **Shared layers never depend on product domains.** `components/`, `hooks/`, `lib/`, `services/`, `store/`, `types/`, `site/` must not import `features/` in production. `components/ui/` has no API/Query/domain imports. `services/http/` has no React/Query/Zustand/routing/domain imports.
8. **Domain boundaries.** Cross-domain consumers use public surfaces, never another domain's internal files. No new cross-feature imports; legacy cross-feature imports use the public barrel only. Shared needs are promoted to canonical shared layers (2+ consumers).
9. **No static import cycles.** Run `pnpm run arch:check` from `apps/frontend`; require 0 unresolved code imports and 0 static cycles.
10. **Scope discipline.** No generator/scaffolding CLI; router migration deferred; no broad refactors, backend/API-contract/DB/Supabase/UI redesign changes as part of architecture work. Preserve existing uncommitted work.

## Enforcement and exceptions

- Local Oxlint plugin `apps/frontend/lint/architecture-plugin.js` (registered in `vite.config.ts`): `no-shared-to-domain`, `no-deep-feature-import`, `no-types-to-runtime`, `no-direct-transport`.
- `pnpm run arch:check` runs `apps/frontend/scripts/check-architecture.mjs` (unresolved internal imports + static cycles; dynamic imports intentionally ignored).
- Existing violations are allowlisted in the plugin (four `services/api/*.test.ts` files, `features/proposals/hooks/useProposals.ts -> @/features/context-spaces/queryKeys`, `types/api/contextNodes.ts -> @/lib/contextGraphApi`). **Never expand an allowlist to bypass a new violation.** Remove entries when the violation is fixed.
- Rules not yet automated (page/component `useQuery`/API imports, raw query keys) are still INV for new/migrated code; review enforces them until migration reduces legacy noise.
- Do not mark this architecture or your own changes as approved; architectural decisions belong to the human owner.

## Required verification (from `apps/frontend`)

```bash
pnpm exec tsc -b --noEmit --pretty false
pnpm run lint
pnpm run arch:check
pnpm exec vitest run --project unit
pnpm run build
# additionally when UI/stories change:
pnpm run build-storybook
```

Architecture lint errors are blocking. Pre-existing warnings are not permission to add new ones. Use `vite-plus/test` imports and shared helpers under `src/test/`.
