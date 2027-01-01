# 18 — Source Code Traceability

This index maps every finding, feature, and validation claim to exact files/symbols observed during the audit. Working tree at audit time included pre-existing local modifications (including files under `apps/frontend/src`, `backend/internal/modules/contextspaces/**`, `backend/internal/platform/database/database.go`, `backend/internal/shared/beans.go`); evidence reflects the working tree as observed on 2027-01-01.

## 1. Findings Traceability

| ID | Severity | Primary Evidence (file/symbol/line) | Related Evidence |
|---|---|---|---|
| `DESKTOP-01` | High | `apps/desktop/main.go:22-39` (bridge bootstrap exposes only `GetAppInfo` + auth RPCs; no token proxy); `apps/desktop/auth_binding.go` (no access-token getter); `apps/desktop/internal/auth/*` (access token Go-memory only; `AuthStatus` no tokens); `apps/frontend/src/services/http/client.ts` (axios `withCredentials: true`, CSRF cookie auth); `apps/frontend/src/App.tsx` (`["me"]` gate, `DesktopAuthControl` rendering); `apps/frontend/src/features/desktop-auth/DesktopAuthControl.tsx` | Desktop Go tests pass (`apps/desktop`); `e2e_auth_test.go` build tag `e2e_postgres` covers Go binding only |
| `AUTHZ-01` | High | `backend/internal/modules/contextspaces/nodes/service_nodes.go:43` (`authorizeAndVerifyGraph` calls `Authz.Authorize` only); `directives/service_directives.go:204-219` (global authz only); relationships/assets/spaces/provenance services (global authz only); scoped grant consumers in `retrieval/service_retrieval.go`, `contextpacks/service_contextpacks.go`, `contextpacks/delivery_contextpacks.go`, `verification/repository_verification.go`, observatory space filter, `proposals/repository_proposals.go` approval re-check; `access/{repository_access.go,service_access.go}`; `platform/database/p0_schema.go:468` (`context_access_grants`) | `security/authorization/policy_authorization.go` (`DefaultCollaboratorCapabilities` etc.) |
| `RBAC-02` | Medium | `backend/internal/modules/contextspaces/nodes/service_nodes.go:629-631` (`Service.Restore` → `authorizeAndVerifyGraph(..., CapCanvasNodeUpdate)`) | `security/authorization/model_capability.go` (`CapCanvasHardDel`, capability names); `policy_authorization.go` (`canvas.node.restore` in DefaultCollaboratorCapabilities); `nodes/router_nodes.go` (`POST /:nodeId/restore`) |
| `RBAC-03` | Medium | `backend/internal/security/authorization/model_capability.go:37-52` (`directive.archive`, `directive.restore` in `administrativeCapabilities`); `backend/internal/security/authorization/policy_authorization.go:30-64` (collaborator defaults omit both); `backend/internal/modules/contextspaces/directives/service_directives.go:204-219` (`Archive`/`Restore` enforce `CapDirectiveArchive`/`CapDirectiveRestore`); `apps/frontend/src/features/directives/components/DirectiveCard.tsx:106-139` (Archive/Restore controls ungated); `DirectiveDetailPanel.tsx`; `DirectivesPage.tsx` | `DirectiveCard.tsx:112,122-138` buttons |
| `OPENAPI-01` | Medium | `backend/internal/modules/contextspaces/contextpacks/controller_contextpacks.go:16-24` (8 routes registered); `backend/docs/openapi.json` (88 paths; 0 matches for `context-packs`); `backend/internal/app/openapi_contract_test.go` | `contextspaces/router_contextspaces.go:75` mounts context-packs controller |
| `TEST-01` | Medium | `backend/internal/platform/testdb/testdb.go` (shared `referenzo_test` harness); `backend/internal/platform/database/p0_schema.go:767-783` (post-backfill validation); blocked test packages `internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions`; failure `context_nodes=468 but baseline revisions=447`; `apps/frontend/package.json` (no `test` script); `Taskfile.yml` (`vp test`) | Passing test packages: `middleware`, `contextspaces`, `contextspaces/contextpacks`, `platform/config`, `platform/logger`, `platform/testdb`, `security/authorization`, `shared` |
| `DESKTOP-02` | Low | `apps/desktop/internal/auth/*` (`StartLogin` blocking; `CancelLogin` concurrent); `apps/desktop/auth_binding.go`; `apps/desktop/main.go` (`OnShutdown: authService.CancelLogin()`) | Runtime Wails dispatch behavior not executed |
| `MCP-01` | Low | `backend/internal/modules/mcp_agents/service_mcp_agents.go:72-93` (`allowedMcpScopes`); `backend/internal/security/authorization/policy_authorization.go:68-137` (`CapabilitiesFromMcpScopes`); `backend/internal/modules/mcp_agents/server_mcp_agents.go:474-480` (`referenzo_whoami` direct `hasScope("context:read")`); `backend/internal/modules/contextspaces/mcptools/*` (services enforce authz; no per-tool scope declarations) | `validateAndBuildPermissions` in `service_mcp_agents.go` rejects unsupported scopes |
| `FE-01` | Low | `apps/frontend/package.json` (`@tanstack/react-router` dependency); `apps/frontend/src/App.tsx:108-134,235-240,307-312,356-384` (hand-rolled `pushState`/`popstate` routing); `apps/frontend/src/features/feature-control/*` (unused registry/hooks) | Frontend arch:check pass (247 modules/699 imports/0 cycles) |
| `FE-03` | Low | `shared/api-contracts/api.ts` (generic startup contract: users/records/tasks/health; unused by frontend) | Frontend API schemas live in `apps/frontend/src/lib/api.ts` and feature modules |
| `MOJIBAKE-01` | Low | `apps/desktop/main.go` window title (`Referenzo �? Dev Validation Console`); `apps/frontend/src/App.tsx` loading text; `features/desktop-auth/DesktopAuthControl.tsx`; `pages/workspaces/WorkspacesPage.tsx`; `features/observatory/ObservatoryPage.tsx`; `features/profiles/ProfilePage.tsx`; `features/sessions/SessionsPage.tsx`; `features/OverviewPanel.tsx`; `pages/billing/BillingPage.tsx` | Literal `U+FFFD`/`�?` sequences in source/comments/UI strings |
| `DOC-01` | Low | `README.md:8-9` (SQLite/Goose/embedded backend claims); `apps/desktop/README.md:3,8-9` (embedded Go Fiber monolith); `apps/frontend/src/features/OverviewPanel.tsx:71` ("GORM pure-Go driver with Goose migrations"); `backend/internal/platform/database/database.go` (`ResolveAdapter` PostgreSQL-only; `Migrate` AutoMigrate + P0/observatory/P7/context-packs DDL); `apps/desktop/main.go` (no embedded backend); `Taskfile.yml` (migrate description) | `apps/web/README.md` placeholder |
| `FE-02` | Info | `apps/frontend/src/pages/billing/BillingPage.tsx:168,216-218,276-278` (disabled checkout, "Checkout Coming Soon", "Contact Sales (Coming Soon)"); no billing backend routes/models found; `features/feature-control/*` unwired | `07-api-reference.md` route inventory lacks billing; container model list lacks billing |
| `AUTHZ-02` | Info | `backend/internal/security/authorization/service_authorization.go` (`Service.Authorize` admin bypass branch); `backend/internal/security/authorization/policy_authorization.go` (`ActorFromWorkspaceMembership` maps owner/admin to `ActorAdmin`; inactive non-owner rejected) | Authorization package tests passed |

### Explicitly Excluded Hypothesis

| Hypothesis | Disproof Evidence |
|---|---|
| `RBAC-01`: `verification.decide` / `CapVerifDecide` admin-only | `backend/internal/security/authorization/model_capability.go:37-52` administrative list excludes `verification.decide`; `policy_authorization.go:30-64` `DefaultCollaboratorCapabilities` includes `verification.decide`; `policy_authorization.go:75-137` `CapabilitiesFromMcpScopes` never maps it; verification service enforces human-only decision and rejects agents. Not reported. |

## 2. Feature → Code Traceability

| Feature | Primary Source Locations | Tests / Validation Evidence |
|---|---|---|
| Auth register/login/verify/reset/logout/deactivate/delete/change-email | `backend/internal/modules/auth/{router_auth.go,controller_auth.go,service_auth.go}`, `identity/*`, `security/password/*`, `middleware/*` | `go build`/`go vet` pass; auth/session DB tests blocked (`TEST-01`) |
| Session lifecycle, refresh rotation, reuse detection, device records | `backend/internal/modules/sessions/*`, `identity/*` | Source only; `sessions` tests blocked |
| Desktop OAuth PKCE backend | `backend/internal/modules/desktopauth/{router_desktopauth.go,service_desktopauth.go,validation_desktopauth.go}` | Source only; `desktopauth` tests blocked |
| Desktop shell auth bridge / Go client | `apps/desktop/{main.go,auth_binding.go,app_service.go}`, `apps/desktop/internal/auth/*` | `go test ./...` and `go vet` in `apps/desktop` passed; `e2e_postgres` test not run |
| Frontend desktop consent flow | `apps/frontend/src/features/desktop-auth/DesktopConsentPage.tsx`, `lib/desktopAuthApi.ts` (loopback/tx validation) | Frontend tests/typecheck pass |
| Desktop WebView auth integration | `apps/frontend/src/App.tsx`, `services/http/client.ts`, `features/desktop-auth/DesktopAuthControl.tsx`, `lib/desktopAuthBridge.ts` | Broken (`DESKTOP-01`) from source evidence |
| Profiles/address/account UI | `backend/internal/modules/profiles/*`, `apps/frontend/src/features/profiles/*`, `lib/api.ts` | Frontend tests/typecheck pass; backend tests blocked |
| Geography | `backend/internal/modules/geography/*`, `cmd/geo-import`, geography tables | Source only; runtime import not run |
| Workspaces/members/invitations | `backend/internal/modules/workspaces/{router_workspaces.go,service_workspaces.go,controller_workspaces.go}`, `security/authorization/policy_authorization.go` (`ActorFromWorkspaceMembership`) | Source + authorization package tests |
| Capability authorization core | `backend/internal/security/authorization/{model_capability.go,policy_authorization.go,service_authorization.go}` | `security/authorization` tests passed |
| Context space CRUD/global context/archive/restore | `backend/internal/modules/contextspaces/spaces/*`, `router_contextspaces.go` | Source; DB suites blocked |
| Nodes CRUD/revisions/tree/move/positions/entry-point | `backend/internal/modules/contextspaces/nodes/{router_nodes.go,service_nodes.go,repository_nodes.go,...}`, `p0_schema.go` | `contextspaces` package tests passed; `RBAC-02` defect at restore |
| Directives CRUD/archive/restore | `backend/internal/modules/contextspaces/directives/*`, frontend `features/directives/*` | Source; `RBAC-03` UI gap |
| Relationships + cycle validation | `backend/internal/modules/contextspaces/relationships/*` | Source |
| Assets metadata/references | `backend/internal/modules/contextspaces/assets/*`, frontend `features/assets/*`, `p0_schema.go` (`context_assets`, `context_asset_references`) | Source; metadata-only |
| Provenance | `backend/internal/modules/contextspaces/provenance/*`, node routes in `router_contextspaces.go:44-45` | Source |
| Verification propose/decide/queue | `backend/internal/modules/contextspaces/verification/*`, routes `router_contextspaces.go:48-51` | Source; collaborator decide confirmed |
| Proposals create/approve/reject/cancel | `backend/internal/modules/contextspaces/proposals/{service_proposals.go,repository_proposals.go,router_proposals.go}`, `p0_schema.go` (`context_change_proposals`) | Source; `proposals` tests blocked |
| Retrieval | `backend/internal/modules/contextspaces/retrieval/*`, `router_contextspaces.go:70-72`, `p0_schema.go` (`context_retrieval_decisions/items`) | Source; DB suites blocked |
| Context packs | `backend/internal/modules/contextspaces/contextpacks/{controller_contextpacks.go,service_contextpacks.go,delivery_contextpacks.go,...}`, `context_packs_schema.go`, frontend feature hooks | `contextspaces/contextpacks` tests passed; missing from OpenAPI (`OPENAPI-01`) |
| Access grants | `backend/internal/modules/contextspaces/access/{router_access.go,service_access.go,repository_access.go}`, `p0_schema.go:468` | Source; management requires `permissions.manage` |
| MCP protocol/tools/resources | `backend/internal/modules/mcp_agents/{server_mcp_agents.go,service_mcp_agents.go,router_mcp_agents.go,observatory_*.go}`, `contextspaces/mcptools/{registrar_mcptools.go,tools_read_mcptools.go,tools_contextpacks_mcptools.go,tools_proposals_mcptools.go,resources_mcptools.go}` | Source; `mcp_agents` tests blocked; 23 tools/3 resources enumerated |
| MCP observatory REST+SSE+reaper | `mcp_agents/observatory_{controller,service,repository}.go`, `observability_schema.go`, `container.go` (reaper), frontend `features/observatory/*`, `services` SSE, `pages/usage/UsagePage.tsx` | Source; lint warnings |
| Frontend app shell/dashboard/routing | `apps/frontend/src/App.tsx`, `app/composition/{DashboardShell.tsx,ContextSpacesWorkspace.tsx,CanvasRoute.tsx}`, `store/useInspectorStore.ts` | tsc, 147 Vitest tests, arch:check, lint (warnings) |
| Frontend HTTP client/auth refresh/CSRF/logging | `apps/frontend/src/services/http/{client.ts,refresh.ts,errors.ts,redaction.ts,cancellation.ts,types.ts}`, `lib/api.ts`, `app/config/env.ts` | Typecheck/tests pass |
| Frontend appearance/settings/profile/sessions | `store/useAppearanceStore.ts`, `features/settings/*`, `features/profiles/*`, `features/sessions/*`, `pages/workspaces/*` | Typecheck/tests pass |
| Frontend billing placeholder | `apps/frontend/src/pages/billing/BillingPage.tsx` | Static UI, disabled CTAs (`FE-02`) |
| Feature-control registry | `apps/frontend/src/features/feature-control/*` | Unused (`FE-01`) |
| Site pages | `apps/frontend/src/site/{shared/SiteShell.tsx,pages/*,components/*,brand/*,data/productContent.ts}` | Typecheck/tests pass |
| Migrate/seed CLIs | `backend/cmd/{migrate,seed,geo-import,migrate-sessions}`, `platform/database/database.go` (`Migrate`), `p0_schema.go`, `p7_schema.go`, `observatory_schema.go`, `context_packs_schema.go` | Build passes; not executed |
| OpenAPI | `backend/docs/openapi.json`, `internal/app/openapi_contract_test.go`, `router/router.go` | Missing context-packs (`OPENAPI-01`) |
| Shared TS contracts | `shared/api-contracts/api.ts` | Stale/unused (`FE-03`) |
| Build/test tooling | `Taskfile.yml`, `apps/frontend/package.json`, `scripts/check-architecture.mjs`, `apps/frontend/vite.config.*`, project configs | Results in `13-testing-and-build.md` |

## 3. Files / Areas Inspected

### Backend
- `backend/cmd/{server,migrate,seed,geo-import,migrate-sessions}` surveyed.
- `backend/internal/app/{container.go,openapi_contract_test.go}` and hardening tests.
- `backend/internal/router/router.go`, `backend/internal/middleware/*`.
- `backend/internal/platform/{config,logger,database,testdb}/*`.
- `backend/internal/security/{authorization,identity,password}/*`.
- `backend/internal/shared/*`.
- `backend/internal/modules/{auth,identity,sessions,desktopauth,profiles,geography,workspaces,health,mcp_agents}` routers, controllers, services, repositories/schemas/tests (targeted deep reads for auth/sessions/desktopauth/mcp_agents/workspaces).
- `backend/internal/modules/contextspaces/**` (spaces, nodes, directives, relationships, assets, provenance, verification, access, proposals, retrieval, contextpacks, mcptools, content, module/router).
- `backend/docs/openapi.json` (path inventory; context-packs absence verified).
- `backend/.env` existence noted; secret values not printed.

### Frontend
- `apps/frontend/package.json`, `scripts/check-architecture.mjs`.
- `src/main.tsx`, `src/App.tsx`, `src/app/composition/*`, `src/app/config/env.ts`.
- `src/services/http/*`, `src/lib/{api.ts,desktopAuthApi.ts,desktopAuthBridge.ts}`, store hooks, feature directories (all feature names surveyed; key pages/components read: directives, desktop-auth, observatory, profiles, sessions, context graph/spaces, assets, proposals, verification, mcp-agents, feature-control, pages/billing, pages/workspaces, pages/usage, pages/directives, OverviewPanel, site/shared/SiteShell + site pages listing).
- Tests discovered and executed via Vitest (29 files/147 tests); architecture check/lint executed.

### Desktop
- `apps/desktop/{main.go,auth_binding.go,app_service.go,README.md,e2e_auth_test.go}` and `internal/auth/*` (service, PKCE/validation, session manager/storage), Go tests/vet executed.

### Root / Existing Docs
- `README.md`, `Taskfile.yml`, `apps/web/README.md`, `shared/api-contracts/api.ts`.
- Existing `docs/` tree listed and treated as intent evidence; not exhaustively line-audited (product/architecture/frontend docs, `PROJECT_CONTEXT_SNAPSHOT.md`).

## 4. Files / Areas Not Inspected or Not Executed

| Area | Reason / status |
|---|---|
| Git history/commits | Out of scope by instruction (no history/commit audit) |
| Pre-existing uncommitted diff internals | Working tree treated as source snapshot; diff against HEAD not audited |
| `node_modules/`, `dist/` build artifacts, generated dependency code | Not source of truth; excluded |
| Binary assets/images, Storybook static build outputs | Not fully inspected |
| `backend/.env` secret values | Intentionally not printed/inspected |
| Shared `referenzo_test` database contents | Not queried beyond error signature; intentionally not reset/mutated |
| Live backend server runtime / DB migrate+seed execution | Not run (read-only, avoid data mutation) |
| Frontend browser E2E, production build, Storybook build | Not executed |
| Desktop Wails runtime WebView/OS credential store/e2e_postgres test | Not executed |
| External MCP client interoperability/SSE runtime | Not executed |
| Dependency vulnerability scanning / performance/load testing | Not performed |
| Existing `docs/**` full content | Read selectively as intent evidence only |

## 5. Validation Command Traceability

| Result | Command | Scope |
|---|---|---|
| Pass | `go vet ./...` | `backend/` |
| Pass | `go build ./cmd/server ./cmd/migrate ./cmd/seed` | `backend/` |
| Partial/blocked | `go test ./...` | `backend/`; passing packages listed in `13-testing-and-build.md`; blocked packages failed P0 validation on shared test DB |
| Pass | `pnpm exec tsc -b --pretty false` | `apps/frontend/` |
| Pass | `pnpm exec vitest run` | `apps/frontend/` — 29 files / 147 tests |
| Pass | `pnpm run arch:check` | `apps/frontend/` — 247 modules, 699 imports, 0 unresolved, 0 cycles |
| Pass with warnings | `pnpm run lint` | `apps/frontend/` — warnings enumerated in `06`/`13` |
| Pass | `go test ./...` | `apps/desktop/` |
| Pass | `go vet ./...` | `apps/desktop/` |
| Not run | `e2e_postgres` build-tagged desktop test | Requires backend + Postgres; Go binding only |
| Not run | `go run ./cmd/migrate`, `./cmd/seed` | Read-only audit constraint |

## 6. Audit Document Traceability

| Created File | Covers |
|---|---|
| `docs/technical-audit/00-executive-summary.md` | Scope, verdict, findings counts, validation summary, discrepancies, priorities, unverified concerns |
| `docs/technical-audit/01-product-spec.md` | Product intent, personas, domain concepts, implemented requirements, non-goals, drift |
| `docs/technical-audit/02-repository-structure.md` | Top-level/backend/frontend/desktop/shared layout, working-tree changes, conventions, configs |
| `docs/technical-audit/03-system-architecture.md` | Current vs intended Mermaid diagrams, runtime components, auth/authorization/MCP/deployment architecture |
| `docs/technical-audit/04-domain-model-and-database.md` | PostgreSQL-only pipeline, tables, ER diagram, constraints, authorization data model, risks |
| `docs/technical-audit/05-backend-reference.md` | Bootstrap/DI, config, middleware, module-by-module behavior and defects |
| `docs/technical-audit/06-frontend-reference.md` | Stack, shell/routing/auth gate, HTTP client, feature areas, styling, frontend findings |
| `docs/technical-audit/07-api-reference.md` | REST endpoint inventory by domain, auth, contract gaps, invariants |
| `docs/technical-audit/08-mcp-reference.md` | MCP transport/session/scopes/tools/resources/observatory/security and `MCP-01` |
| `docs/technical-audit/09-auth-and-security.md` | Auth flows/desktop OAuth/authorization model/matrix/scoped grant gap/security controls/threats |
| `docs/technical-audit/10-feature-matrix.md` | 40 features with status taxonomy and counts (5 verified, 23 partial-verified, etc.) |
| `docs/technical-audit/11-bugs-and-findings.md` | 14 structured findings (Critical 0, High 2, Medium 4, Low 6, Info 2) |
| `docs/technical-audit/12-integration-workflows.md` | End-to-end Mermaid/step workflows and statuses |
| `docs/technical-audit/13-testing-and-build.md` | Test/build commands, results, blocker analysis, coverage gaps, recommendations |
| `docs/technical-audit/14-technical-debt.md` | Debt inventory, deep dives, prioritization |
| `docs/technical-audit/15-roadmap.md` | Phased remediation roadmap with acceptance criteria and dependency diagram |
| `docs/technical-audit/16-onboarding.md` | Setup, env, commands, mental model, conventions, gotchas, first tasks |
| `docs/technical-audit/17-open-questions.md` | Decisions and runtime verifications needed (Q1–Q19 + runtime list) |
| `docs/technical-audit/18-source-code-traceability.md` | This index |
| `docs/technical-audit/19-audit-completion-report.md` | Final audit completion report |
