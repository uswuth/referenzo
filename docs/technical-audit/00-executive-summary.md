# 00 — Executive Summary

## Audit Identity and Scope

| Field | Value |
|---|---|
| Repository | `C:\VScode\referenzo` |
| Audit date | 2027-01-01 |
| Audit type | Read-only, source-code-level technical audit |
| Evidence basis | Current working tree only. No Git history/commit audit. |
| Products covered | Go backend (`backend/`), React/TypeScript web frontend (`apps/frontend/`), Wails v3 desktop shell (`apps/desktop/`), PostgreSQL schema/migrations, MCP server, API contracts, tests, and existing documentation |
| Application code changes | None. This audit created only Markdown files under `docs/technical-audit/` |
| Working tree note | The working tree already contained uncommitted changes (modified files under `apps/frontend/src`, `backend/internal/modules/contextspaces/**`, `backend/internal/platform/database/database.go`, `backend/internal/shared/beans.go`, plus untracked frontend files). Those changes were treated as part of the audited source and were not reverted or edited. |

## Executive Verdict

Referenzo is a substantial, well-structured **PostgreSQL-only modular monolith** with a React 19 SPA frontend and a Wails v3 desktop shell. The core Context Spaces domain — context spaces, graphs/nodes/directives, relationships, assets metadata, provenance, verification, transactional proposals, authorization-first retrieval, and immutable context-pack snapshots — is implemented in Go with meaningful invariants and real database constraints. The frontend is broad, type-safe, and covered by a passing Vitest suite.

However, the system is **not fully coherent or production-ready**:

1. **Desktop authentication is architecturally disconnected from the web UI** (`DESKTOP-01`, High). The Go desktop auth service successfully performs OAuth PKCE and stores tokens in the Go runtime/OS credential store, but the Wails bridge exposes no token proxy to the WebView. The frontend still uses cookie+CSRF HTTP auth against the API, so the desktop UI cannot consume the native session.
2. **Scoped deny-wins access grants are not enforced on primary CRUD paths** (`AUTHZ-01`, High). Scoped `context_access_grants` are evaluated during retrieval, context-pack delivery/listing, verification queue, observatory filtering, and proposal approval re-checks, but node/relationship/directive/asset/space CRUD services only call global workspace authorization.
3. **Two concrete RBAC defects** exist: node restore checks `canvas.node.update` instead of `canvas.node.restore` (`RBAC-02`, Medium), and directive archive/restore are admin-only in the backend while the frontend exposes those controls without capability gating (`RBAC-03`, Medium).
4. **The OpenAPI contract is stale** (`OPENAPI-01`, Medium): `backend/docs/openapi.json` lists 88 paths and contains no `/context-packs` paths, while the backend registers eight context-pack routes.
5. **The test suite is non-hermetic** (`TEST-01`, Medium): backend packages share a mutable `referenzo_test` database. Four identified failure groups (`internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions`) fail before executing because P0 migration validation rejects dirty test data (`context_nodes=468` vs baseline revisions `447`). The shared database was intentionally not reset.
6. **Documentation and UI copy contradict the implementation** (`DOC-01`, `MOJIBAKE-01`): README/desktop README/OverviewPanel claim SQLite, Goose migrations, or an embedded Go backend, while the backend is PostgreSQL-only and the desktop shell calls an external API. Numerous source/UI strings contain mojibake (`�?`).
7. **Secondary product gaps**: MCP scope mapping is inconsistent (`MCP-01`), `@tanstack/react-router` and the feature-control registry are unused (`FE-01`), billing is a static placeholder without entitlement enforcement (`FE-02`), and `shared/api-contracts/api.ts` is an unused starter contract (`FE-03`).

## Inventory Snapshot

| Area | Observed |
|---|---|
| Backend language/framework | Go 1.26 (per README/toolchain), Fiber v3, GORM, PostgreSQL driver only (no SQLite support in `database.go`) |
| Database schema | GORM AutoMigrate for base models + idempotent raw PostgreSQL DDL steps: P0 constraints/triggers/backfill, observatory schema, P7 schema, context-packs schema |
| Backend modules | `auth`, `identity`, `sessions`, `desktopauth`, `profiles`, `geography`, `workspaces`, `health`, `mcp_agents`, `contextspaces/*` (spaces, nodes, directives, relationships, assets, provenance, verification, access, proposals, retrieval, contextpacks, mcptools, content) |
| REST surface | 88 paths documented in OpenAPI + 8 registered context-pack routes absent from OpenAPI |
| MCP surface | Streamable HTTP endpoint at `/mcp`; 23 tools and 3 resource templates per isolated session |
| Frontend | React 19, TypeScript 7, Vite+, Tailwind 4, Radix UI, Zustand, TanStack Query, Zod, React Flow, GSAP, Lenis, Storybook 11, Vitest 5 |
| Frontend routing | Hand-rolled `history.pushState`/`popstate` routing in `App.tsx` (React Router dependency unused) |
| Desktop | Wails v3 shell serving built SPA + Go desktop auth service; no embedded backend |
| Auth | Argon2id passwords, JWT access tokens (15m) backed by database sessions, rotating refresh tokens with reuse detection, httpOnly cookies + CSRF for web, bearer tokens for API/MCP, OAuth PKCE for desktop |

## Findings Summary

| Severity | Count | IDs |
|---|---:|---|
| Critical | 0 | — |
| High | 2 | `DESKTOP-01`, `AUTHZ-01` |
| Medium | 4 | `RBAC-02`, `RBAC-03`, `OPENAPI-01`, `TEST-01` |
| Low | 6 | `DESKTOP-02`, `MCP-01`, `FE-01`, `FE-03`, `MOJIBAKE-01`, `DOC-01` |
| Info | 2 | `FE-02`, `AUTHZ-02` |
| **Total** | **14** | |

Full evidence, root cause, impact, and resolution guidance are in `11-bugs-and-findings.md`.

### Note on a Disproven Hypothesis

An earlier hypothesis that `verification.decide` (`CapVerifDecide`) was admin-only is **not supported** by the code. `administrativeCapabilities` in `backend/internal/security/authorization/model_capability.go` does not include `verification.decide`. Collaborators receive `verification.decide` in `DefaultCollaboratorCapabilities`, and agents with the appropriate scopes/capabilities can decide where service logic permits. No `RBAC-01` finding is reported.

## Verification Results Summary

| Check | Command | Result |
|---|---|---|
| Backend static analysis | `go vet ./...` (in `backend/`) | Passed |
| Backend build | `go build ./cmd/server ./cmd/migrate ./cmd/seed` (in `backend/`) | Passed |
| Backend tests | `go test ./...` (package-level run) | **Partial/blocked**: passing packages include `middleware`, `contextspaces`, `contextspaces/contextpacks`, `platform/config`, `platform/logger`, `platform/testdb`, `security/authorization`, `shared`; suites requiring the shared `referenzo_test` DB failed in P0 post-backfill validation (`context_nodes=468 but baseline revisions=447`). Affected packages: `internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions`. Marked unverified; no DB reset performed. |
| Frontend typecheck | `pnpm exec tsc -b --pretty false` | Passed |
| Frontend unit tests | `pnpm exec vitest run` | Passed: 29 files / 147 tests |
| Frontend architecture check | `pnpm run arch:check` | Passed: 247 modules, 699 imports, 0 unresolved, 0 cycles |
| Frontend lint | `pnpm run lint` | Passed with warnings only (fast-refresh exports, refs in render in `useDebouncedValue`/`useObservatoryStream`, set-state-in-effect, `exhaustive-deps` in Observatory, React Hook Form compiler warning in Profile) |
| Desktop tests | `go test ./...` and `go vet ./...` in `apps/desktop/` | Passed |
| Desktop e2e auth test | `e2e_postgres` build-tagged test | Not run. It exercises the Go auth binding against a backend, not WebView↔API integration. |
| Database migrate/seed | Not executed | Avoided because audit is read-only and must not mutate application/shared data |
| Runtime browser/e2e verification | Not performed | Desktop WebView and live browser flows are unverified at runtime |
| `desktop/catalog` icon | `GET /agent-catalog/:slug/icon` | Present |

## Critical Architectural Discrepancies

1. **Desktop documented as embedded monolith vs actual external-backend shell.** `README.md` and `apps/desktop/README.md` describe an embedded Go backend and SQLite/Goose; `apps/desktop/main.go` contains only Wails wiring and the desktop auth service, and `backend/internal/platform/database/database.go` supports PostgreSQL only.
2. **Two authentication worlds in desktop.** Go native OAuth PKCE session vs frontend cookie-based `httpClient` session; no bridge forwards bearer tokens to WebView requests.
3. **Authorization scope divergence.** Global workspace capability checks govern CRUD; scoped deny-wins grants govern retrieval/packs/queue/observatory/proposal-approval re-check. The scoped grant model is not a consistent data-boundary.
4. **OpenAPI contract lag.** Context Packs feature (backend and frontend) is absent from the published OpenAPI document, which also backs the contract test.
5. **Schema management narrative drift.** Actual migration is GORM AutoMigrate for models plus idempotent raw PostgreSQL DDL functions invoked by `cmd/migrate` and test setup; old docs say Goose and SQLite. No migration tool such as Goose is present in the runtime path.
6. **MCP scope contract drift.** `allowedMcpScopes` rejects several fine-grained capabilities that `CapabilitiesFromMcpScopes` knows how to map; `mcp:invoke` is accepted but is not mapped to any capability; only `referenzo_whoami` performs a direct scope check in tool code.

## Immediate Priorities

| Priority | Action | Finding |
|---:|---|---|
| 1 | Decide and implement desktop session delivery: either (a) desktop WebView uses bearer tokens obtained from the Go bridge via a secure request proxy, or (b) desktop runs against cookie-auth API via system browser/loopback flow with credentials accepted by WebView. Add WebView→API integration test. | `DESKTOP-01` |
| 2 | Enforce scoped deny-wins grants consistently in node/relationship/directive/asset/space services (and any other content service) or document and test that grants apply only to retrieval/delivery. | `AUTHZ-01` |
| 3 | Fix node restore capability to `canvas.node.restore`. Gate directive archive/restore UI by capability and handle 403s cleanly. | `RBAC-02`, `RBAC-03` |
| 4 | Add context-pack routes to `backend/docs/openapi.json` and make the contract test runnable in isolation. | `OPENAPI-01` |
| 5 | Make backend tests hermetic: per-run schema/database or transactional reset/truncation, and document how to recover shared `referenzo_test` without data loss. | `TEST-01` |
| 6 | Reconcile docs/UI copy (PostgreSQL-only, no Goose/SQLite, external API for desktop) and repair mojibake strings. | `DOC-01`, `MOJIBAKE-01` |
| 7 | Align MCP scope allowlist, mapping, and tool-level scope checks; add contract tests for every tool/scope pair. | `MCP-01` |

## Unverified Concerns

- Runtime behavior of desktop login cancellation (`StartLogin` blocking while `CancelLogin` requires a concurrent Wails call) — `DESKTOP-02`.
- Runtime behavior of WebView desktop login/dashboard after native auth succeeds — inferred from code (`DESKTOP-01`), not executed.
- All backend DB-backed integration behavior in `internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions` due to the test-database blocker.
- Real SMTP delivery, OAuth external callbacks, MCP interoperability with external clients, and desktop OS credential store integration were not exercised.
- Frontend lint warnings and Storybook build were not remediated/validated as part of this read-only audit.

## Documentation Package Map

| File | Purpose |
|---|---|
| `00-executive-summary.md` | Verdict, findings summary, validation, priorities |
| `01-product-spec.md` | Product intent, domain capabilities, personas, workflows, non-goals |
| `02-repository-structure.md` | Directory map, module ownership, file classification |
| `03-system-architecture.md` | Current vs intended architecture diagrams and component responsibilities |
| `04-domain-model-and-database.md` | Entities, tables, constraints, relationships, migration pipeline |
| `05-backend-reference.md` | Backend bootstrap, DI, module-by-module reference |
| `06-frontend-reference.md` | Frontend architecture, routes, state, API client, features, styling |
| `07-api-reference.md` | REST endpoints by domain, auth requirements, contract gaps |
| `08-mcp-reference.md` | MCP transport, auth, scopes, tools, resources, observatory |
| `09-auth-and-security.md` | Auth/session/OAuth/CSRF/authorization/MCP security analysis |
| `10-feature-matrix.md` | Feature-by-feature implementation status matrix and counts |
| `11-bugs-and-findings.md` | All findings with structured evidence |
| `12-integration-workflows.md` | End-to-end workflows and sequence diagrams |
| `13-testing-and-build.md` | Test layout, commands, results, blockers, hygiene |
| `14-technical-debt.md` | Debt inventory, architectural drift, maintainability risks |
| `15-roadmap.md` | Prioritized remediation and completion roadmap |
| `16-onboarding.md` | Setup, local dev, conventions, first tasks |
| `17-open-questions.md` | Questions requiring owner decisions or runtime verification |
| `18-source-code-traceability.md` | Finding/feature → file/symbol evidence index |
