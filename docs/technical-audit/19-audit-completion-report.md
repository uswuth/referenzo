# 19 — Audit Completion Report

## 1. Audit Completion Status

**Status: Complete (read-only source audit)** with explicitly documented verification gaps caused by the non-hermetic shared backend test database and the absence of live runtime/E2E execution.

| Item | Result |
|---|---|
| Application/schema/API modifications | None |
| Files created | 20 Markdown files under `docs/technical-audit/`: 19-document package (`00`–`18`) + this completion report (`19`) |
| Git history/commit audit | Not performed (out of scope by instruction) |
| Working tree pre-existing modifications | Preserved untouched; treated as audited source |
| Evidence basis | Source code, build tools, available automated checks, error outputs; existing `docs/` used as intent evidence only |

## 2. Documents Created

| File | Content |
|---|---|
| `docs/technical-audit/00-executive-summary.md` | Executive verdict, inventory, findings summary, validation results, discrepancies, priorities, unverified concerns |
| `docs/technical-audit/01-product-spec.md` | Product intent, personas, implemented requirements, non-goals, intent drift |
| `docs/technical-audit/02-repository-structure.md` | Repository layout, working-tree state, module/layer map, configs |
| `docs/technical-audit/03-system-architecture.md` | Current vs intended architecture (Mermaid), component/auth/authz/MCP/deployment views |
| `docs/technical-audit/04-domain-model-and-database.md` | PostgreSQL pipeline, tables, ER diagram, constraints, capability data model |
| `docs/technical-audit/05-backend-reference.md` | Bootstrap/DI/config/middleware and module-by-module reference |
| `docs/technical-audit/06-frontend-reference.md` | Stack, routing/auth gate, HTTP layer, feature areas, styling, frontend gaps |
| `docs/technical-audit/07-api-reference.md` | Full REST inventory by domain, auth requirements, contract gaps |
| `docs/technical-audit/08-mcp-reference.md` | MCP transport/auth/scopes/tools/resources/observatory/security |
| `docs/technical-audit/09-auth-and-security.md` | Auth flows, desktop OAuth, authorization matrix, scoped grants gap, security controls |
| `docs/technical-audit/10-feature-matrix.md` | 40-feature status matrix and counts |
| `docs/technical-audit/11-bugs-and-findings.md` | 14 structured findings |
| `docs/technical-audit/12-integration-workflows.md` | End-to-end workflows (Mermaid/step) and status |
| `docs/technical-audit/13-testing-and-build.md` | Commands, results, blocked suites, hygiene recommendations |
| `docs/technical-audit/14-technical-debt.md` | Debt inventory, deep dives, prioritization |
| `docs/technical-audit/15-roadmap.md` | Phased remediation roadmap with acceptance criteria |
| `docs/technical-audit/16-onboarding.md` | Setup, conventions, gotchas, first tasks |
| `docs/technical-audit/17-open-questions.md` | Q1–Q19 decisions + runtime verification questions |
| `docs/technical-audit/18-source-code-traceability.md` | Finding/feature/validation evidence index and inspected/not-inspected lists |
| `docs/technical-audit/19-audit-completion-report.md` | This report |

## 3. Files Inspected / Not Inspected

### Inspected (source-level)
- **Backend:** app bootstrap/DI (`container.go`), router, config, logger, database adapters/migrations (`database.go`, `p0_schema.go`, `p7_schema.go`, `observatory_schema.go`, `context_packs_schema.go`), testdb, middleware, security authorization/password/identity, shared helpers, all modules (`auth`, `identity`, `sessions`, `desktopauth`, `profiles`, `geography`, `workspaces`, `health`, `mcp_agents`, and all `contextspaces/*` submodules), `backend/docs/openapi.json`, contract/hardening tests, CLI directories.
- **Frontend:** `package.json`, architecture script, `App.tsx`, `main.tsx`, app composition, config/env, HTTP client stack, `lib/api.ts`, `lib/desktopAuthApi.ts`, `lib/desktopAuthBridge.ts`, all feature areas/pages/components/hooks/stores surveyed with targeted reads, site shell/pages, tests/validation commands.
- **Desktop:** `main.go`, `auth_binding.go`, `app_service.go`, `internal/auth/*`, `e2e_auth_test.go`, `README.md`, Go tests/vet.
- **Root/shared/docs:** `README.md`, `Taskfile.yml`, `apps/web/README.md`, `shared/api-contracts/api.ts`; `docs/` directory listed and selectively used as intent evidence.

### Not Inspected / Not Executed
- Git history/commits (out of scope).
- Diff contents of pre-existing uncommitted changes (working tree treated as snapshot).
- `node_modules/`, `dist/` build artifacts, binary assets/images, generated output.
- `backend/.env` secret values (intentionally not printed).
- Shared `referenzo_test` DB contents/cleanup (not mutated; failure signature only).
- Live server/browser/desktop runtime, Wails WebView, OS credential store runtime, external MCP client interoperability, SSE runtime.
- `cmd/migrate`, `cmd/seed`, `cmd/geo-import` execution (read-only audit avoided data mutation).
- Frontend production build, Storybook build, `e2e_postgres` desktop test.
- Dependency vulnerability/load/performance testing.
- Existing `docs/**` full line-by-line audit (intent evidence only).
- Pre-existing `docs/` design docs not reconciled beyond doc-drift finding.

## 4. Feature Status Counts (40 Features)

| Status | Count |
|---|---:|
| Implemented-and-verified | 5 |
| Implemented-partially-verified | 23 |
| Partially implemented | 5 |
| Scaffolded | 1 |
| Mock-placeholder | 1 |
| Broken | 1 |
| Planned | 3 |
| Deprecated | 1 |
| Cannot determine | 0 |
| **Total** | **40** |

**Grouping:** 33 features have concrete implementation (5 verified, 23 partially verified, 5 partial); 1 is broken end-to-end (desktop authenticated session); 6 are scaffolded/mock/planned/deprecated (feature gating, billing UI, embedded SQLite/Goose backend, binary asset storage, Stripe backend, shared contracts). Missing/absent capabilities: embedded SQLite/Goose backend, binary asset storage, billing/entitlements, plan gating. "Verified" = source + available build/tests; no live E2E was executed.

## 5. Defects by Severity

| Severity | Count | Findings |
|---|---:|---|
| Critical | 0 | — |
| High | 2 | `DESKTOP-01` (desktop native auth disconnected from WebView API session), `AUTHZ-01` (scoped deny-wins grants not enforced on primary CRUD) |
| Medium | 4 | `RBAC-02` (node restore checks wrong capability), `RBAC-03` (directive archive/restore UI ungated vs admin-only backend), `OPENAPI-01` (context-pack routes missing from OpenAPI), `TEST-01` (non-hermetic shared test DB blocks suites; no frontend `test` script) |
| Low | 6 | `DESKTOP-02` (StartLogin/Cancel concurrency, unverified), `MCP-01` (scope allowlist/mapping/tool checks inconsistency), `FE-01` (unused React Router/feature-control), `FE-03` (stale shared API contracts), `MOJIBAKE-01` (replacement-character corruption), `DOC-01` (stale SQLite/Goose/embedded-backend docs) |
| Info | 2 | `FE-02` (static billing placeholder, no entitlement backend), `AUTHZ-02` (workspace admin bypasses capability checks) |
| **Total** | **14** | Disproven `RBAC-01` (`verification.decide` is not admin-only) excluded |

## 6. Build and Test Results

| Check | Result |
|---|---|
| Backend `go vet ./...` | Passed |
| Backend `go build ./cmd/server ./cmd/migrate ./cmd/seed` | Passed |
| Backend `go test ./...` | **Partial/blocked**. Passing: `middleware`, `contextspaces`, `contextspaces/contextpacks`, `platform/config`, `platform/logger`, `platform/testdb`, `security/authorization`, `shared`. Blocked by shared `referenzo_test` P0 validation: `internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions` — `p0 schema step post_backfill_validation failed: ERROR: post-backfill validation failed: context_nodes=468 but baseline revisions=447`. Shared DB not reset. |
| Frontend `pnpm exec tsc -b --pretty false` | Passed |
| Frontend `pnpm exec vitest run` | Passed: 29 files / 147 tests |
| Frontend `pnpm run arch:check` | Passed: 247 modules, 699 imports, 0 unresolved, 0 cycles |
| Frontend `pnpm run lint` | Passed with warnings (fast-refresh exports, refs in render in `useDebouncedValue`/`useObservatoryStream`, set-state-in-effect, `exhaustive-deps` in Observatory, RHF compiler warning in Profile) |
| Desktop `go test ./...` and `go vet ./...` | Passed (Go binding/service level; not WebView integration) |
| Desktop `e2e_postgres` test | Not run; build-tagged and Go-binding only |
| Migrate/seed/geo-import | Not run (read-only audit) |
| Frontend build/Storybook build/browser E2E | Not run |

## 7. Unverified Concerns

1. **Runtime desktop login/cancel behavior** (`DESKTOP-02`): blocking `StartLogin` vs concurrent `CancelLogin` under Wails dispatch never executed.
2. **Runtime desktop WebView integration** (`DESKTOP-01`): code-level inference not executed in a Wails build; likely stuck sign-in/unauthenticated API state.
3. **All DB-backed backend behavior in blocked packages** (`internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions`): source reviewed but tests could not execute due to dirty shared test DB.
4. **SMTP delivery** for verification/reset/invitation emails never exercised.
5. **External MCP client interoperability**, tool/resource schemas, SSE replay/heartbeat/reaper runtime.
6. **Live browser flows and observability SSE rendering** never exercised.
7. **OS credential store integration** on real target Windows profile not runtime-verified.
8. **Fresh DB migration/seed** (`cmd/migrate`, `cmd/seed`, `cmd/geo-import`) not executed; idempotency and validation behavior on fresh DB unverified.
9. **Production config validation** behavior in deployment environment not executed.
10. **Multi-instance behavior** of in-memory throttles/rate limits and MCP observability state not verified (deployment topology unknown).

## 8. Critical Architectural Discrepancies

1. **Desktop docs vs implementation:** README/desktop README/OverviewPanel claim embedded Go Fiber backend, SQLite, and Goose migrations; actual is external-API Wails shell + PostgreSQL-only backend with GORM AutoMigrate + raw DDL. (`DOC-01`)
2. **Desktop authentication split:** Go OAuth PKCE tokens stored in Go/OS credential store are not forwarded/proxied to WebView; frontend uses cookie+CSRF auth against `/api/v1`, so native login does not authenticate desktop UI/API. (`DESKTOP-01`)
3. **Authorization layer split:** scoped deny-wins context grants enforced in retrieval/packs/queue/observatory/proposal approval but not primary content CRUD; workspace admins bypass capability checks. (`AUTHZ-01`, `AUTHZ-02`)
4. **Contract drift:** OpenAPI missing all context-pack routes despite backend/frontend implementation; shared API contract stale; MCP scope allowlist/mapping/tool checks inconsistent. (`OPENAPI-01`, `FE-03`, `MCP-01`)
5. **Schema/migration narrative drift:** no Goose/SQLite; hybrid GORM AutoMigrate + manually maintained raw PostgreSQL DDL with validation that breaks shared test DB. (`DOC-01`, `TEST-01`)
6. **Product scaffolding vs real functionality:** feature-control unused, billing static placeholder, asset binary storage absent, shared contracts unused. (`FE-01`, `FE-02`)

## 9. Immediate Priorities

| Priority | Action | Findings |
|---:|---|---|
| 1 | Make backend tests hermetic (per-run schema/db) + document guarded test-only recovery; add frontend `test` script | `TEST-01` |
| 2 | Fix desktop authenticated API path via explicit architecture decision (native bearer proxy/token handoff or cookie-compatible WebView flow) + Wails E2E test; make login async/cancel-safe | `DESKTOP-01`, `DESKTOP-02` |
| 3 | Enforce scoped deny-wins grants uniformly across content services or explicitly narrow/document model; apply content authorization facade | `AUTHZ-01`, `AUTHZ-02` |
| 4 | Fix node restore capability + directive admin action UI gating | `RBAC-02`, `RBAC-03` |
| 5 | Add all 8 context-pack paths/schemas to OpenAPI and green contract test | `OPENAPI-01` |
| 6 | Correct docs/UI architecture claims and repair mojibake strings | `DOC-01`, `MOJIBAKE-01` |
| 7 | Centralize MCP scope registry and add tool/scope contract tests; clean unused frontend scaffolding/dependency and stale contract | `MCP-01`, `FE-01`, `FE-03` |
| 8 | Product decisions/implementation for binary assets, billing/plans, workspace update/archive, migration strategy | Open questions Q1–Q19; `FE-02` |

## 10. Remaining Work

1. **Owner decisions** from `17-open-questions.md` (scoped grant boundary, desktop auth architecture, admin bypass, `mcp:invoke` semantics, migration strategy, test DB reset authorization, asset storage, billing/entitlements, workspace routes, shared contract disposition).
2. **Runtime verification** on hermetic PostgreSQL test DB and clean environment: run all blocked backend suites, `cmd/migrate`/`cmd/seed`, contract tests, integration hardening tests.
3. **Implement remediation** per `15-roadmap.md` Phases 0–3, including tests and CI gates.
4. **Add E2E coverage:** browser Playwright flows, Wails desktop login→API flow, external MCP client handshake/tools/SSE, Storybook build, production frontend build.
5. **Re-run this audit validation suite** after remediation and refresh `docs/technical-audit/` findings/statuses; confirm all High/Medium findings closed and docs match implementation.
6. **Security/performance hardening** (shared throttles if multi-instance, dependency scanning, CSP/security headers review, metrics/tracing, observability retention tests).

## 11. Audit Sign-Off

- **Audit completion:** Complete for read-only source audit scope.
- **Confidence:** High for code-level findings with direct source evidence (`DESKTOP-01`, `AUTHZ-01`, `RBAC-02`, `RBAC-03`, `OPENAPI-01`, `DOC-01`, `MCP-01`, `FE-*`, `MOJIBAKE-01`); medium/conditional for runtime-dependent items (`DESKTOP-02`, SMTP, MCP interoperability, SSE, OS credential store) and for DB-backed behaviors in blocked test packages.
- **Artifacts location:** `docs/technical-audit/00-executive-summary.md` through `docs/technical-audit/19-audit-completion-report.md`.
