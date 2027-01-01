# Incremental Migration Plan

**Status:** Approved architecture. The approved Phase 2 incremental ownership fixes are applied; remaining migration phases require separate go-ahead.
Rule labels: **INV** required invariant · **REC** recommended convention · **OPT** optional choice · **LEGACY** current exception only.

Each phase must leave the app building, linting, and passing unit tests. Do not combine high-risk ownership work with UI moves. Remove a lint allowlist entry in the same change that resolves its violation.

## Phase 1 — Architecture review and approval (this task)

**Deliverables (proposal status):**
- Reviewed/rewritten architecture documents in this directory; rejected overlapping draft (`module-boundaries.md`).
- Reconstructed `referenzo-frontend-arch` skill and rewritten `frontend-architecture.md` rule (both drafts).
- Audited/corrected Oxlint plugin, `arch:check` script, and their configuration; validation evidence.
- This migration plan and future feature workflow.

**Exit criteria:** human review explicitly approves (or amends) the architecture, dependency rules, and enforcement. No application source migration in Phase 1.

## Phase 2 — Critical ownership fixes

**Goal:** establish canonical ownership of contracts, API infrastructure, and misplaced shared responsibilities without changing product behavior.

### 2A. Schema ownership and duplicate contracts [HIGH]
- Move canonical backend schemas/DTOs into `types/api/<domain>.ts`; make runtime layers import them, never the reverse.
- Resolve duplicate directive contracts (`contextDirectiveSchema` vs `directiveSchema`): keep canonical `directiveSchema` and validate with contract tests before removing the permissive copy. **[N]** verify real payload shapes first (risk of stricter validation rejecting previously accepted data).
- Move `workspaceSummarySchema` ownership into `types/api/workspaces.ts`; update `services/api/workspaces.api.ts` and `lib/observatoryApi.ts` consumers.
- Remove `types/api/contextNodes.ts -> lib/contextGraphApi.ts` and its allowlist once schemas move.
- Retire/migrate legacy `lib/contextGraphApi.ts`, `contextSpacesApi.ts`, `observatoryApi.ts`, `desktopAuthApi.ts` into `types/api` + `services/api` modules in small steps (schemas first, endpoints second, consumers updated in the same change).

### 2B. Misplaced shared-layer responsibilities [MEDIUM]
- Move formatters/adapters/metadata out of feature `queryKeys.ts` files to `lib/` (or domain lib), e.g. `formatByteSize`, proposal payload helpers, verification metadata/normalizers; update the four `services/api/*.test.ts` tests and remove their allowlists.
- Keep `queryKeys.ts` files limited to cache-identity factories when they are moved to `hooks/<domain>/queryKeys.ts` in Phase 3.
- Defer low-risk asset/integration cleanup (for example `MiniAgentAvatar.tsx`, `AgentAvatar` dedupe) until touched or Phase 4.

### 2C. Separate `lib/api.ts` responsibilities [VERY HIGH — isolate as its own reviewed change]
- First add characterization tests around login/logout/refresh/cancel/session termination and `lib/api.ts` transport wiring.
- Move auth/profile/session/geography/health schemas to `types/api/*`; endpoints to `services/api/*`; session/refresh/log-listener coordination to `app/` composition.
- Keep compatibility re-exports only as long as needed; mark and remove in the next phase. Do not combine with schema moves or UI changes.
- New endpoint modules already use `@/services/http`; do not add new code to `lib/api.ts`.

**Exit criteria:** canonical schema ownership enforced; duplicate directive contract gone; misplaced shared helpers moved; `types/` has no runtime import; allowlist entries removed where fixed; auth/session behavior covered by tests before/after any `lib/api.ts` split.

## Phase 3 — Domain boundary cleanup

**Goal:** remove cross-domain coupling and put server-state fetching/invalidation behind domain hooks and key factories.

1. **Query-key factories** for remaining raw arrays in `CanvasPage`, `ContextSpacesPage`, `ObservatoryPage`, `App`, `AuthPage`, `ProfilePage`, `SessionsPage`, `DesktopConsentPage`, and `ObservatoryAgentDetailsView`. Place them in `hooks/<domain>/queryKeys.ts` (or a shared owner for truly shared resources, e.g. workspaces/auth) as domains move. Context-graph, context-spaces, and verification graph keys were promoted in Phase 2 (`hooks/context-graph/queryKeys.ts`, `hooks/context-spaces/queryKeys.ts`).
2. **Move direct `useQuery`/`useMutation`/API usage out of pages/components** into `hooks/<domain>/`:
   - auth, desktop-auth, shell (`App.tsx` me/platform/health), context-graph (`CanvasPage`, `ContextGraphCanvas`), context-spaces, observatory (+ agent details), profile/geography, sessions, verification inline keys.
   - Preserve current invalidation behavior; add tests where practical. Use the canonical path Page -> Domain Hook -> Domain API -> HTTP Client. Do not add artificial hooks for non-React operations.
3. **Break cross-feature edges:**
   - Promote workspace/context-space selection so `context-graph` does not import `context-spaces` store/keys. (Query keys are now canonical in `hooks/`; the store coupling remains.)
   - `directives`/`proposals` hooks now import canonical keys from `hooks/`; remove the legacy feature key shims once remaining feature consumers migrate.
   - Stop `context-spaces` from composing five domains; compose those screens at app/page level.
   - Remove the dynamic-only chain by promoting shared selection state, not by adding another lazy import.
4. **Split `useInspectorStore`:** move `activeTab`/navigation out to app routing state; keep API log diagnostics in a dev-only store/module (renamed if appropriate).
5. **Allowlist removed in Phase 2:** `features/proposals/hooks/useProposals.ts -> features/context-spaces/queryKeys` was resolved by promoting the keys to `hooks/context-spaces/queryKeys.ts`.

**Exit criteria:** no raw query keys in pages/components; new/migrated pages/components do not call `useQuery`/`useMutation` or API modules; cross-feature imports eliminated (or documented as approved temporary exceptions); `useInspectorStore` does not own navigation.

## Phase 4 — Incremental legacy migration

**Goal:** move legacy `features/` code into layers one domain at a time. **No new files under `features/`.**

| Legacy area | Proposed target |
| --- | --- |
| `features/not-found`, `feature-control`, `mcp-agents` | `pages/` / `components/mcp` (dedupe after checking behavior) |
| `features/assets/**` | `pages/assets/`, `components/assets/`, `hooks/assets/`, `store/assets/`, `lib/assets/` |
| `features/directives/**`, `proposals/**`, `verification/**` | Corresponding `pages/`, `components/`, `hooks/`, `store/`, `lib/` domain folders |
| `features/observatory/**` | `pages/observatory/`, `components/observatory/`, `hooks/observatory/` (stream hook included), `lib/observatory/` |
| `features/context-spaces/**`, `context-graph/**` | `pages/`, `components/`, `hooks/`, `store/`, `lib/` under each domain; `graphAdapter` -> `lib/context-graph/` |
| `features/auth`, `profiles`, `sessions`, `settings`, `desktop-auth` | `pages/` + domain hooks/components; bridge helpers -> `lib/desktop-auth/` |
| `features/InspectorPanel.tsx`, `OverviewPanel.tsx` | `pages/inspector/`, `pages/overview/` + components/hooks |
| `src/App.tsx`, `src/main.tsx` | `app/providers/`, `app/router/` (or equivalent), `app/shell/`; **router migration deferred** until routing/auth are characterized |

**Per-domain checklist (REC):** move pure helpers/keys first with tests; move hooks, then components, then pages; update imports/tests/stories in the same change; no new cross-domain edges; remove obsolete barrels/allowlists; run full validation. Suggested order: lowest-risk small domains first, then structured domains (`assets`, `directives`, `proposals`, `verification`), then `observatory`, then coupled `context-spaces`/`context-graph`, then auth/profile/sessions/settings/desktop-auth. Remove `features/` only when empty.

**Deferred:** converting manual history routing to TanStack Router remains out of scope until routing and authentication are characterized; preserve existing URLs/query behavior when it is tackled.

## Phase 5 — Future feature scaffolding (deferred)

**Goal:** build templates/generator only after the architecture is stable and proven through Phases 2–4. **Not implemented now.** The eventual generator must place files into global technical layers (types/api, services/api, hooks/<domain>, pages/<domain>, etc.), support optional capabilities (types, API, queries, mutations, components, pages/routes, stores, adapters, tests, stories), avoid forcing every layer, and never create `features/<feature>/` folders. See [directory-structure.md](./directory-structure.md) section 5.

## Risk assessment

| Workstream | Risk | Why | Mitigation |
| --- | --- | --- | --- |
| Duplicate directive schema dedupe | Med-High | Stricter parsing may reject payloads accepted by permissive schema | Contract tests with real payloads; feature flag/stepwise switch **[N]** |
| `lib/api.ts` split | Very High | Refresh coordination, session termination, cancellation, CSRF interactions | Characterization tests; separate reviewed change; keep compatibility exports until consumers move |
| `lib/*Api.ts` schema/endpoint moves | High | Broad imports (context graph ~18 modules, context spaces ~15) | Schema first then endpoints; update tests/stories; run tsc/unit/build |
| Query-key extraction + hooks | Medium | Cross-domain invalidation/selection regressions | Extract keys preserving current imports first; test workspace/space switching and mutations |
| Cross-feature boundary cleanup | Medium | Context spaces composes five domains; graph/spaces/keys coupled | Promote shared owners first; compose at app/page; tests for canvas/space switching |
| Feature moves | Medium | Import churn, stories/tests, storybook build | One domain per change; update tests/stories; remove legacy shims promptly |
| `useInspectorStore` split / routing | Medium | Tab selection used in shell/components; URL behavior | Move route identity after tests; keep diagnostics separate |
| Future generator | Low (deferred) | Could bake unstable conventions | Build only after Phases 2–4; optional layer capabilities |

## Overall definition of done

- `features/` empty/removed; no new code ever needed it.
- `lib/*Api.ts` and `lib/api.ts` responsibilities migrated; no duplicate contracts; `types/api` canonical.
- Pages/components do not fetch server state or call API modules; domain hooks and key factories own Query usage.
- No cross-domain internal imports; static graph acyclic.
- Lint architecture allowlists empty; enforcement verified with representative forbidden/allowed imports.
- Full validation (typecheck, lint, arch check, unit tests, build, Storybook when UI changes) passes.
- Each step approved by human review; the coding agent does not self-approve architectural changes.
