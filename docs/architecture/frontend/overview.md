# Referenzo Frontend Architecture (Phase 1 Proposal)

**Status:** Phase 1 draft proposal — **awaiting human review and approval**. Nothing in this directory is an approved standard yet, and it must not be treated as describing completed implementation.
**Scope:** `apps/frontend/src/` only. Backend, API contracts, database, Supabase, UI design, routing migration, and product features are out of scope.
**Phase 1 rule:** define and review the architecture only. Do not migrate application code until this proposal is approved.

> Earlier `docs/frontend/*` files are historical Phase 0 material and are not authoritative for the current codebase. The `referenzo-frontend-arch` skill was overwritten during an earlier unapproved task; its original contents are not recoverable. The current skill is a reconstruction (see `.agents/skills/referenzo-frontend-arch/SKILL.md`).

## 1. Recommended direction (for approval)

Referenzo frontend should use a **Layer-First Modular Architecture with Domain-Based Organization**:

- **Technical layers are the primary organization.** Every file has one owning layer (`app`, `pages`, `components`, `hooks`, `services`, `types`, `store`, `lib`, etc.).
- **Domains live inside layers when they need their own space** (for example `hooks/context-graph/`, `components/context-graph/`, `pages/context-graph/`, `services/api/context-graph.api.ts`, `types/api/context-graph.ts`).
- **A business feature spans layers.** It is not a single `features/<feature>/` folder, and not every feature needs every layer.
- **No new `features/<feature>/` implementation directories.** Existing `features/` code is legacy and frozen for new development.
- **Services naming is retained:** `services/http/` owns transport, `services/api/` owns endpoint modules. No parallel `api/` top-level layer is introduced.
- **Canonical server-state path:**

```text
Page -> Domain Hook -> Domain API -> HTTP Client
```

- **Enforcement is kept only after review:** the local Oxlint plugin, `arch:check` script, and their configuration are audited and corrected in Phase 1 (see [dependency-rules.md](./dependency-rules.md)).
- **Deferred choices:** feature scaffolding generator (Phase 5), router migration (after routing/authentication are characterized), and any broad code migration.

## 2. Rule-strength vocabulary

Every rule in this document set uses one of these labels:

- **INV (Required invariant):** must hold for new and migrated code; target architecture. Violations are defects unless recorded as a legacy exception.
- **REC (Recommended convention):** expected default; deviate only with a stated reason during review.
- **OPT (Optional implementation choice):** valid either way; no enforcement.
- **LEGACY (Legacy exception):** exists in current code only; preserved during Phase 1, tracked for migration, and must not be copied or expanded. Adding an exception or allowlist entry requires human approval.

## 3. Architecture philosophy

- **One owner per concern (INV).** Schemas/DTOs belong to `types/api`; endpoint calls to `services/api`; transport to `services/http`; server state to domain hooks; client-only UI state to stores; pure logic to `lib`; route composition to pages.
- **Depend inward on stable layers (INV).** Higher-level composition code depends on lower-level infrastructure, never the reverse. `types/` has no runtime dependencies; shared infrastructure never imports legacy features.
- **Server state is not client state (INV).** TanStack Query owns fetched data; Zustand holds client-only UI state. URL owns shareable navigation state.
- **Explicit domain boundaries (INV).** Cross-domain consumers use public surfaces, not another domain's internal files. Shared needs are promoted to a shared layer.
- **No artificial abstraction (REC).** Do not add a hook, store, barrel, or folder unless it has a real consumer or responsibility. Do not wrap a non-React operation in a hook merely for symmetry.
- **Incremental migration (INV).** Legacy code is preserved until an approved migration phase moves one coherent ownership unit at a time.

## 4. Proposed layer map

```text
apps/frontend/src/
  app/                 composition root: bootstrap, providers, routing/shell, config
  pages/               route/screen entry composition (target; not yet existing)
  components/          reusable UI primitives and shared composites; domain UI subfolders
  hooks/               cross-cutting hooks; domain hooks and queryKeys subfolders
  services/
    http/              HTTP transport (existing)
    api/               typed endpoint modules (existing pattern)
  types/
    api/               backend contracts: Zod schemas, DTOs, input types (canonical owner)
  store/               client-only global state; domain UI stores under subfolders
  lib/                 pure helpers, adapters, formatters, integrations
  styles/              tokens and shared CSS (existing)
  site/                isolated public marketing surface (existing)
  assets/              imported static assets (existing)
  test/                Vitest setup and shared test helpers (existing setup)
  features/            LEGACY ONLY — current product code, frozen for new work
```

This map is a **target for new and migrated code**, not a claim that every folder currently exists or is populated. `pages/` does not exist yet; `components/` currently has `ui/`, `feedback/`, and `mcp/`; `app/` currently has only `config/`. Current implementation details are recorded in [audit.md](./audit.md).

## 5. Documents in this proposal

- [overview.md](./overview.md) — this document: direction, philosophy, layer map, rule vocabulary.
- [audit.md](./audit.md) — evidence-based current-state baseline and findings.
- [directory-structure.md](./directory-structure.md) — current tree, proposed target layout, folder ownership, placement table, domain/feature introduction workflow.
- [layer-responsibilities.md](./layer-responsibilities.md) — layer ownership, server/client state ownership, API/type ownership, utilities and promotion rules.
- [dependency-rules.md](./dependency-rules.md) — dependency direction, forbidden edges, public exports/internal modules, enforcement status and allowlists.
- [naming-conventions.md](./naming-conventions.md) — file, symbol, export, test/story naming.
- [testing-strategy.md](./testing-strategy.md) — test/story expectations and validation commands.
- [migration-plan.md](./migration-plan.md) — phased migration strategy, legacy exceptions, risks.

The earlier `module-boundaries.md` draft was rejected and merged into [dependency-rules.md](./dependency-rules.md) and [layer-responsibilities.md](./layer-responsibilities.md) to avoid duplicated, conflicting rules.

## 6. Non-goals of Phase 1

- No application code migration, refactor, or new feature work.
- No backend/API-contract/database/Supabase changes.
- No feature generator or scaffolding CLI.
- No router migration or app-shell rewrite.
- No UI redesign.
- No claim that this proposal is approved.
