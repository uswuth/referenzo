# 14 — Technical Debt

## 1. Debt Inventory Overview

| Area | Debt Item | Linked Finding | Severity | Effort |
|---|---|---|---|---|
| Authorization | Scoped context access grants evaluated only in retrieval/pack/queue/observatory/proposal-approval, not in content CRUD services | `AUTHZ-01` | High | Medium–Large |
| Authorization | Node restore uses wrong capability constant | `RBAC-02` | Medium | Trivial |
| Authorization | Directive admin-only actions not gated in frontend | `RBAC-03` | Medium | Small |
| Authorization | Workspace admin bypass not documented/tested as policy | `AUTHZ-02` | Info | Trivial |
| Desktop | Native OAuth session disconnected from WebView HTTP auth | `DESKTOP-01` | High | Medium–Large |
| Desktop | Blocking `StartLogin` / cancel concurrency uncertainty | `DESKTOP-02` | Low | Small |
| Desktop | Docs claim embedded backend/SQLite/Goose that do not exist | `DOC-01` | Low | Small |
| API Contract | OpenAPI document missing all context-pack routes; static handwritten spec | `OPENAPI-01` | Medium | Medium |
| API Contract | Stale `shared/api-contracts/api.ts` starter contract | `FE-03` | Low | Trivial–Small |
| MCP | Scope allowlist vs capability mapping vs tool-level enforcement drift; `mcp:invoke` unmapped | `MCP-01` | Low | Small–Medium |
| Testing | Shared mutable `referenzo_test` DB causes P0 validation failures; no per-run isolation; missing frontend `test` script | `TEST-01` | Medium | Medium |
| Frontend | Unused `@tanstack/react-router` dependency; hand-rolled routing; unused `feature-control` scaffolding | `FE-01` | Low | Small–Medium |
| Frontend | Lint warnings (fast-refresh, refs in render, set-state-in-effect, exhaustive-deps, RHF compiler) | — | Low | Small |
| Frontend | Static placeholder billing UI with no backend/entitlements | `FE-02` | Info | Large (if in scope) |
| Quality | Mojibake replacement characters across UI/source/comments | `MOJIBAKE-01` | Low | Small–Medium |
| Docs | README/desktop README/OverviewPanel architecture drift; `docs/` intent vs implementation | `DOC-01` | Low | Small |
| Database | Hand-rolled idempotent raw DDL migration steps (P0/P7/observatory/packs) alongside GORM AutoMigrate; no versioned migration history/down path; fragile validation on dirty data | `TEST-01`, `DOC-01` | Medium | Medium–Large |
| Assets | Metadata-only asset model without binary storage/upload/download | — | Medium (product gap) | Large |
| Product | Feature gating/plan entitlements planned but unwired | `FE-01`, `FE-02` | Low | Medium |
| Auth hardening | In-memory unknown-email throttle/backoff is process-local (multi-instance deployment needs shared store) | — | Low (verify deployment) | Small |
| Observability | No metrics/tracing beyond logs, MCP events, SSE, retrieval audit records; SSE runtime not tested | — | Low | Medium |
| Frontend quality | Browser E2E coverage absent; backend contract tests blocked; no Storybook build validation | `TEST-01` | Medium | Medium |
| API Surface | Workspace capability constants exist for update/archive but no HTTP routes; Personal account split between `/profiles/me` and OpenAPI `/auth/account` | — | Low | Small |

## 2. Architectural Debt Deep Dive

### 2.1 Two Authorization Worlds
The global workspace capability model (`security/authorization`) and scoped context access grant model (`contextspaces/access`) are not composed into a single policy layer. Because services call `Authz.Authorize` directly and consumers of grants reimplement filtering, enforcement coverage will drift with every new endpoint. **Recommended direction:** introduce a content authorization facade (`AuthorizeContent` / policy decision point) that takes actor + resource scope + action and internally combines workspace role/capabilities, admin policy, and scoped deny-wins grants; then require all context-space services to use it. This removes duplicated grant logic in retrieval/packs/verification/observatory/proposals and closes `AUTHZ-01` systematically.

### 2.2 Desktop Dual Runtime
Desktop currently has a high-quality Go OAuth implementation (`apps/desktop/internal/auth`) that is disconnected from the SPA's cookie-based API access. This creates two session models with different storage and transport. Resolving requires an explicit architecture decision (documented in `15-roadmap.md`): either native bearer proxy/token handoff or cookie-compatible API session inside the Wails WebView. Leaving as-is means desktop is a webview shell showing a broken login state.

### 2.3 Hand-Rolled Schema Management
Migration is a two-phase hybrid: GORM AutoMigrate for struct models plus manually maintained idempotent raw PostgreSQL DDL functions (`p0`, `p7`, `observatory`, `context_packs`) with validation backfills. This is functional but:
- DDL is huge and embedded in Go string literals, making review/schema diffs hard.
- No migration version table or down migrations (relies on idempotent `IF NOT EXISTS` and constraint guards).
- Validation fails on dirty test data in ways that block unrelated suites (`TEST-01`).
- Documentation still mentions Goose and SQLite (`DOC-01`).
A versioned migration runner (even retaining PostgreSQL) or a clear schema ownership split (GORM for base tables, versioned SQL files for constraints/triggers/backfills) would reduce risk. At minimum, make validation and test-db reset hermetic and update docs.

### 2.4 Contract Drift
- OpenAPI is manually maintained and already missing context packs (`OPENAPI-01`).
- `shared/api-contracts/api.ts` is stale (`FE-03`).
- MCP scope lists are duplicated across allowlist/mapping/tool code (`MCP-01`).
Automate at least one source of truth: route inventory vs OpenAPI, shared schema generation for frontend Zod types, and single scope definition table.

### 2.5 Test Infrastructure Debt
Shared mutable `referenzo_test` DB prevents reliable local verification of auth, sessions, desktopauth, proposals, mcp_agents, and app integration tests (`TEST-01`). This is the highest-leverage debt to fix first after authorization/desktop because it unblocks regression detection for every other fix. Also missing:
- Frontend `test` script.
- Explicit P0 validation remediation.
- Browser/desktop E2E coverage.
- Contract test execution independent of dirty DB.

## 3. Backend-Specific Debt

| Item | Notes |
|---|---|
| Large services mixing authorization, validation, transaction orchestration | `proposals` is well-structured transactional; node/directive CRUD simpler but omit scoped grants; extracting policy facade helps |
| Duplicated error mapping switches | Services map repo errors individually; consider shared mapping helpers where patterns repeat |
| In-memory throttling | Unknown-email throttle/backoff stored in process memory; not shared across replicas; acceptable for single-instance, document or move to shared store if scaling |
| No workspace update/archive endpoints | Capability constants exist; feature incomplete |
| Personal account API naming | OpenAPI lists `/auth/account`; router registers only `DELETE /auth/account`; profile UI uses `/profiles/me`; clarify/consolidate |
| Asset storage absence | Metadata fields (`storage_key`, SHA256) imply planned binary storage service; not implemented |
| No audit coverage on CRUD | Retrieval/verification/proposal paths record decisions; generic CRUD authz denials not centrally audited |
| P0/P7 raw DDL maintainability | Large embedded SQL strings and backfill validation; hard to evolve safely |
| `mcp_agents` request/reaper complexity | Needs stronger test coverage once DB test harness fixed |

## 4. Frontend-Specific Debt

| Item | Notes |
|---|---|
| Dead dependency `@tanstack/react-router` | Unused; remove or adopt |
| Hand-rolled router in `App.tsx` | Large orchestration file combining routing, auth gate, space query sync, SSE/query enablement, layout; complexity grows with routes |
| Unused `feature-control` | Misleading; either wire plan features or delete |
| Lint warnings | Fast-refresh exports, refs during render (`useDebouncedValue`, `useObservatoryStream`), set-state-in-effect, `exhaustive-deps` in Observatory, RHF compiler warning in Profile |
| Mojibake strings | Encoding corruption widespread; add guard |
| No `test` npm script | Taskfile uses `vp test`; add script |
| Billing placeholder | Static copy with disabled CTAs; ensure messaging matches pre-release status |
| Capability UI gating | Directive admin actions appear for all users (`RBAC-03`); consider a workspace actor/role query + `Can` helper for UI consistency |
| Desktop bridge UX | `DesktopAuthControl` surfaces native status but not API auth state (`DESKTOP-01`); clarify once architecture fixed |
| Error UX around blocked desktop flows | Ensure refresh/authenticated transitions provide guidance if using web login in desktop shell |

## 5. Documentation and Process Debt

- Root `README.md`, `apps/desktop/README.md`, and `OverviewPanel.tsx` describe SQLite/Goose/embedded backend (`DOC-01`). These are actively misleading and should be fixed before onboarding users.
- Existing `docs/` holds substantial intent documentation; it should either be updated or explicitly labeled as historical/product intent to avoid being mistaken for implementation truth.
- `docs/technical-audit/` is the current source-of-truth audit snapshot and should be refreshed after remediation.
- CI configuration (if any) not audited in depth; Taskfile only. Recommend CI jobs: backend vet/build/test with hermetic Postgres, frontend typecheck/test/arch/lint/build, desktop test/vet/build, OpenAPI contract test, encoding guard.

## 6. Debt Prioritization

| Priority | Debt | Rationale |
|---:|---|---|
| P0 | `TEST-01` hermetic test DB + frontend `test` script | Unblocks verification of every fix; low ambiguity |
| P0 | `DESKTOP-01` desktop auth integration | Core platform path broken |
| P0 | `AUTHZ-01` scoped grants enforcement | Authorization boundary consistency |
| P1 | `RBAC-02`, `RBAC-03`, `OPENAPI-01` | Concrete defects/contract drift with small-to-medium fixes |
| P1 | `DOC-01`, `MOJIBAKE-01`, `FE-03`, `FE-01` cleanup | Low-risk quality/trust improvements |
| P2 | `MCP-01`, `DESKTOP-02` | Contract clarity and UX robustness |
| P2 | Migration strategy, asset binary storage, billing/entitlements | Larger product/platform work requiring decisions |
