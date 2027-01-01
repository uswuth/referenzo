# Testing, Storybook, and Validation Strategy

**Status:** Phase 1 draft proposal — awaiting human approval.
Rule labels: **INV** required invariant · **REC** recommended convention · **OPT** optional choice · **LEGACY** current exception only.

## 1. Current tooling (verified)

- **TypeScript:** strict project references (`tsconfig.json` -> `tsconfig.app.json`, `tsconfig.node.json`); `@/*` aliases `./src/*`; `verbatimModuleSyntax` and `erasableSyntaxOnly` enabled.
- **Unit tests:** Vitest 5 via `vite-plus/test`, one `unit` project in `apps/frontend/vitest.config.ts` (`jsdom`, setup `src/test/setup.ts`, include `src/**/*.test.@(ts|tsx)`).
- **Component testing:** `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom/vitest`.
- **Stories:** Storybook 11 (`@storybook/react-vite`) with `@storybook/addon-a11y`, `@storybook/addon-themes`, `@storybook/addon-vitest`; stories glob `src/**/*.stories.@(ts|tsx)`.
- **Lint/architecture:** Vite+ (`vp lint`), local `referenzo-arch` Oxlint plugin, and `pnpm run arch:check`.

## 2. Baseline coverage (at audit baseline)

- 18 test files, 117 tests passing in the baseline run.
- 28 story files: UI primitives, shared MCP visuals, selected feature cards/panels.
- Known gaps: **[V]** no page-level tests for `App`/routing, `ContextSpacesPage`, `CanvasPage`, `ObservatoryPage`, `ProfilePage`, `SessionsPage`, auth flows; **[I]** thin hook/store coverage; some UI primitives lack stories. Do not add coverage claims that are not measured.

## 3. What to test by layer

| Layer | Focus | Location | Rule |
| --- | --- | --- | --- |
| `types/api/` | Valid/invalid schema parsing, defaults, enum values, contract regression | Colocated `.test.ts` | REC |
| `services/http/` | Client behavior, refresh/retry/cancellation, error classification, redaction, log listener | Existing colocated tests | INV to preserve when touching transport |
| `services/api/` | Method/path/body/schema wiring with mocked transport; error propagation; signal forwarding | Colocated `.test.ts` | REC |
| `lib/` | Pure helpers/adapters/formatters, edge cases, bridge detection with injected globals | Colocated `.test.ts` | REC |
| `hooks/<domain>/` | Key factories, enabled/disabled behavior, mutations/invalidation, cancellation/race behavior with isolated `QueryClient` wrappers | Colocated `.test.ts(x)` | REC |
| `store/` | Initial state, actions, persistence/versioning for preferences | Colocated `.test.ts` | REC |
| `components/ui/` | Interaction/accessibility/state behavior; avoid brittle markup snapshots; stories + a11y | Colocated `.test.tsx` + `.stories.tsx` | REC |
| Shared/domain components | User-visible behavior, keyboard/focus, loading/empty/error, prop variants | Colocated tests/stories | REC |
| `pages/` | Critical composition flows (auth gate, workspace/space selection, canvas open, error/empty) with mocked hooks/API or a route harness | Colocated or `test/` helpers | REC; prioritize before routing/auth changes |

## 4. Conventions

- **REC:** Import test APIs from `vite-plus/test` (not directly from `vitest`) to stay aligned with tooling.
- **REC:** Reuse shared render wrappers/fixtures in `src/test/` rather than duplicating `QueryClientProvider` setup (per `.agents/rules/test-reuse.md`).
- **INV:** Every test gets an isolated `QueryClient` and cleans up mocks/timers; do not share mutable state between tests.
- **INV:** API-module tests must not depend on feature UI helpers. If a helper is needed, first move it to its canonical layer (`lib/` formatter/adapter, hook module for query keys/metadata) and update the test. This is enforced by `referenzo-arch/no-shared-to-domain` with no allowlist; the former four test-only imports were moved in Phase 2.
- **REC:** Stories are deterministic and network-free; use typed fixture props and cover loading/empty/error/edge states where applicable.
- **REC:** Use `@storybook/addon-a11y` and assert roles/labels/keyboard behavior for interactive controls.
- **REC:** Test adapters/state logic separately from DOM-heavy React Flow tests to keep canvas tests fast.

## 5. Required validation commands

From `apps/frontend`:

```bash
pnpm exec tsc -b --noEmit --pretty false
pnpm run lint
pnpm run arch:check
pnpm exec vitest run --project unit
pnpm run build
# additionally when UI or stories change:
pnpm run build-storybook
```

Notes:
- `pnpm run lint` includes the `referenzo-arch/*` rules. It currently has 14 pre-existing warnings (React refs, `only-export-components`, profile incompatible-library, observatory effects, Storybook preview); **errors are blocking**, and new warnings should be avoided. Do not weaken tsconfig or disable rules to hide failures.
- `pnpm run arch:check` must report 0 unresolved code imports and 0 static cycles. It intentionally excludes dynamic imports; see [dependency-rules.md](./dependency-rules.md).
- Existing `pnpm` deprecation warning about `pnpm-workspace.yaml` `peerDependencyRules` and existing chunk-size/React Compiler bundler warnings are pre-existing and unrelated.
- For architecture/documentation-only changes, run lint/arch checks appropriate to the changed tooling; run typecheck/build if configuration changes require them. Report actual commands and results; do not claim production readiness.

## 6. Migration testing expectations

For each approved migration phase:

1. **REC:** Add or preserve tests at the moved layer boundary before moving consumers.
2. **REC:** Update tests/imports in the same change; avoid tests importing both legacy and target modules.
3. **REC:** Verify query invalidation behavior after extracting hooks/keys (especially cross-domain cache updates).
4. **REC:** Rebuild Storybook when component locations/stories move.
5. **INV:** Remove the corresponding lint allowlist entry only after the violation is gone and verification passes.
