# 13 — Testing and Build

## 1. Test and Build Tooling

### Backend
- Go toolchain; tests in package-local `*_test.go` files across modules and app.
- Taskfile commands: `go test -p 1 -v ./...` in `backend/`; `go vet ./...`; `go build -o bin/server.exe ./cmd/server`.
- Test database: shared mutable `referenzo_test` via `backend/internal/platform/testdb/testdb.go`, configured through `TEST_DATABASE_URL`/`.env`.
- Dedicated hardening/contract tests exist in `backend/internal/app` (including OpenAPI contract test) and module-specific integration tests (e.g., `p7_hardening_integration_test.go`).
- Desktop e2e auth test is build-tagged `e2e_postgres` and tests the Go binding against a backend; it does not exercise WebView or browser UI.

### Frontend
- TypeScript project build: `pnpm exec tsc -b --pretty false`.
- Unit/component tests: Vitest + Testing Library (`pnpm exec vitest run`).
- Architecture checker: `node scripts/check-architecture.mjs` (`pnpm run arch:check`).
- Lint: `pnpm run lint` (`vp lint`, with type-aware/compiler warnings).
- Storybook: `pnpm run storybook` / `build-storybook` (not executed during audit).
- Build: `pnpm run build` (`tsc -b && vp build`) or Taskfile `vp build` (not executed; typecheck passed).
- **Gap:** `apps/frontend/package.json` has no `test` script, while `Taskfile.yml` invokes `vp test`; direct `vitest` invocation was used. Tracked in `TEST-01`.

### Desktop
- Go module tests: `go test ./...`; `go vet ./...`.
- Build: `wails3 build` (not executed).

## 2. Commands and Results Observed During Audit

| Area | Command | Result |
|---|---|---|
| Backend vet | `go vet ./...` (backend) | **Passed** |
| Backend build | `go build ./cmd/server ./cmd/migrate ./cmd/seed` (backend) | **Passed** |
| Backend tests | `go test ./...` (backend) | **Partial / blocked** — details below |
| Frontend typecheck | `pnpm exec tsc -b --pretty false` | **Passed** |
| Frontend tests | `pnpm exec vitest run` | **Passed: 29 files / 147 tests** |
| Frontend architecture check | `pnpm run arch:check` | **Passed: 247 modules, 699 imports, 0 unresolved, 0 cycles** |
| Frontend lint | `pnpm run lint` | **Passed with warnings only** |
| Frontend production build | `pnpm run build` / `vp build` | Not executed |
| Storybook build | `pnpm run build-storybook` | Not executed |
| Desktop tests | `go test ./...` (apps/desktop) | **Passed** |
| Desktop vet | `go vet ./...` (apps/desktop) | **Passed** |
| Desktop e2e auth | `go test -tags=e2e_postgres ./...` | Not run (requires backend + Postgres; Go binding only) |
| Migrate/seed | `go run ./cmd/migrate` / `./cmd/seed` | Not run (read-only audit; avoids DB mutation) |

## 3. Backend Test Breakdown

### Passing Packages (observed)
- `middleware`
- `contextspaces`
- `contextspaces/contextpacks`
- `platform/config`
- `platform/logger`
- `platform/testdb`
- `security/authorization`
- `shared`

### Blocked/Failing Due to Test DB State (`TEST-01`)
Packages:
- `internal/app`
- `internal/modules/contextspaces/proposals`
- `internal/modules/desktopauth`
- `internal/modules/mcp_agents`
- `internal/modules/sessions`

Failure signature:

```
p0 schema step post_backfill_validation failed:
ERROR: post-backfill validation failed: context_nodes=468 but baseline revisions=447
```

### Root Cause and Hygiene Assessment
- Test database `referenzo_test` is shared and persistent across runs; suites mutate data without sufficient cleanup/isolation.
- P0 migration validation intentionally detects inconsistent context node baseline revisions; leftover rows (468 nodes vs 447 baseline revisions) cause migration setup to fail before tests execute.
- Audit did **not** reset the shared DB to avoid destructive mutation of user/shared state.
- Consequence: auth/session/desktop OAuth/MCP agent/proposal/app integration behavior is **source-reviewed and builds**, but not runtime-tested in this audit. Findings touching those areas are unverified at runtime where stated.

## 4. Frontend Test Suite

- 29 test files / 147 tests passed, covering components/hooks/pages including:
  - `DesktopAuthControl.test.tsx` (native bridge states/unavailable runtime)
  - `CanvasRoute.test.tsx`, `ContextSpacesWorkspace.test.tsx`
  - Other feature/page tests under `src/features/**` and `src/pages/**`.
- TypeScript strict build passes.
- Architecture check enforces module boundaries/cycles.
- Lint warnings observed (non-blocking):
  - Fast-refresh export warnings.
  - Refs in render in `useDebouncedValue` and `useObservatoryStream`.
  - Set-state-in-effect warnings.
  - `exhaustive-deps` warning in Observatory.
  - React Hook Form compiler warning in Profile.
- No frontend `test` script in `package.json`; Taskfile uses `vp test`.

## 5. Desktop Tests

- Desktop Go unit tests pass; Go vet passes.
- Covers desktop auth service/binding logic (PKCE, validation, session manager behavior) but not:
  - WebView loading injected `/desktop-bridge.js`
  - Authenticated API requests from WebView
  - OS credential manager integration on real Windows profile (depending on test mocks)
  - Cancellation concurrency (`DESKTOP-02`)
- `e2e_postgres` build-tagged test validates Go binding against a running backend over Postgres. It is not a WebView integration test and did not resolve `DESKTOP-01`.

## 6. Contract, Migration, and Runtime Coverage Gaps

| Gap | Notes |
|---|---|
| OpenAPI contract test | Blocked locally by test DB state; OpenAPI missing context-packs routes (`OPENAPI-01`) |
| DB migration validation | `cmd/migrate` not executed; schema validated indirectly via tests on clean-ish packages |
| Seed/geo-import | Not executed |
| Live REST/browser E2E | Not performed |
| Desktop WebView E2E | Not performed; `DESKTOP-01` is code-level finding |
| External MCP client interoperability | Not performed |
| SSE observatory runtime | Not performed |
| Load/performance/security scanning | Not performed |
| Dependency vulnerability audit | Not performed |

## 7. Test-Hygiene Recommendations

1. **Isolate backend test databases per run/package:** ephemeral database or unique schema created/dropped by harness (testcontainers or parallel-safe naming). If using Postgres locally, provide `make test-db-reset` for the dedicated test DB only, with hard guards against non-test URLs.
2. **Migrate once per suite and truncate between tests** or use per-test transactions for repository tests.
3. **Surface P0 validation contamination clearly** with remediation instructions; avoid silent reliance on pre-existing DB state.
4. **Add test script to frontend package.json** (`"test": "vitest run"` or `vp test`) and reconcile Taskfile.
5. **Add contract tests that don't require dirty shared DB:** route inventory vs OpenAPI; MCP scope/tool matrix; desktop bridge/auth integration test.
6. **Resolve lint warnings** and consider treating warnings as errors for CI.
7. **Run `pnpm run build` and Storybook build in CI** to catch bundle/SSR issues not caught by `tsc -b`.
8. **Add WebView desktop E2E** (Wails/Playwright or manual script) after `DESKTOP-01` fix.
