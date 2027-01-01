# 15 — Remediation and Completion Roadmap

This roadmap converts audit findings into sequenced work. It assumes the audit's read-only constraint has ended and application changes are authorized. Each workstream includes acceptance criteria and verification. Priority reflects risk × effort.

## Phase 0 — Stabilize Verification and Stop the Bleeding (1–2 weeks)

### 0.1 Make Backend Tests Hermetic (`TEST-01`) — Highest Leverage
**Tasks**
- Replace persistent shared `referenzo_test` reliance in `backend/internal/platform/testdb/testdb.go` with per-run isolated database/schema (e.g., unique schema per test run/package, or ephemeral Postgres via testcontainers).
- Run `database.Migrate` once per run/schema; ensure cleanup drops test-only schema/database.
- Provide guarded test-only recovery command/documentation for developers currently stuck on shared `referenzo_test` (`P0 post_backfill_validation` failure). Never touch non-test DBs.
- Add frontend `"test"` script (`vitest run` or `vp test`) and align `Taskfile.yml`.

**Acceptance**
- `go test -p 1 ./...` in `backend/` passes or reports real code failures regardless of prior DB state; no manual DB cleanup required.
- `pnpm test` works; Taskfile `task test` works end-to-end.

### 0.2 Fix Concrete RBAC Defects (`RBAC-02`, `RBAC-03`)
**Tasks**
- Change node `Restore` capability from `CapCanvasNodeUpdate` to `CapCanvasNodeRestore` (`nodes/service_nodes.go`).
- Add authorization unit tests asserting the exact capability per node operation.
- Expose current workspace actor role/capabilities to frontend; hide/disable directive Archive/Restore for non-admins; handle 403 gracefully.

**Acceptance**
- Node restore denied when only `canvas.node.update`; allowed with `canvas.node.restore`.
- Collaborator UI does not show directive archive/restore controls; admin does; server remains enforcing.

### 0.3 Repair Documentation Truth and Encoding (`DOC-01`, `MOJIBAKE-01`)
**Tasks**
- Update root `README.md`, `apps/desktop/README.md`, `OverviewPanel.tsx`, and migration docs: PostgreSQL-only; GORM AutoMigrate + raw idempotent DDL; desktop calls external API; no embedded backend; no SQLite/Goose.
- Label legacy `docs/` as intent/history or update it.
- Fix mojibake replacement sequences across frontend/backend/desktop source; add CI/check script for `U+FFFD`.

**Acceptance**
- Repository docs/UI accurately describe runtime architecture; grep for stale claims shows only historical notes.
- Encoding guard passes.

## Phase 1 — Fix High-Severity Architecture and Authorization (2–4 weeks)

### 1.1 Desktop Authenticated Session (`DESKTOP-01`, `DESKTOP-02`)
**Architecture decision required:** choose one option and document it.

- **Option A — Native proxy (recommended for token isolation):**
  - Add Wails service method(s) to perform authenticated API requests using in-memory access token, refreshing with Go session manager on 401, with allowlisted hosts/paths and no arbitrary URL proxying.
  - Frontend `httpClient` detects desktop mode and routes requests through bridge (or attaches short-lived bearer token obtained over Wails RPC).
- **Option B — Cookie session integration:**
  - Make desktop OAuth/browser flow establish API cookies compatible with Wails WebView origin (same-site/CORS/cookie policy), ensuring CSRF and refresh rotation continue to work.

**Tasks (regardless of option)**
- Refactor `StartLogin` so it returns promptly with status and CancelLogin is reliable/observable (`DESKTOP-02`).
- Add build-tagged integration test: native login → WebView-equivalent authenticated `/profiles/me` request → refresh → logout/revocation.
- Verify token storage remains out of WebView persistent storage.

**Acceptance**
- Wails desktop build signs in via native flow and lands on authenticated dashboard with real API data.
- Cancel during login and window close terminate cleanly without hang.
- E2E test covers the integrated path.

### 1.2 Unified Scoped Authorization (`AUTHZ-01`, `AUTHZ-02`)
**Tasks**
- Create shared content authorization facade combining global capability check, admin policy, and scoped deny-wins grants.
- Apply to nodes (list/get/get children/descendants/ancestors/revisions/move/create/update/archive/restore/entrypoint/positions), relationships, directives, assets, provenance, verification (history/decide), context packs, proposals, spaces as appropriate.
- Filter list/queue results consistently; define behavior for allow grants vs default-deny vs default-allow explicitly.
- Document and test workspace admin bypass (`AUTHZ-02`), including non-member/inactive admin rejection.
- Add negative tests proving deny grants block CRUD and proposal effects.

**Acceptance**
- Deny grant blocks direct REST CRUD and MCP tool effects; retrieval/pack delivery consistent with CRUD.
- Authorization package + integration tests pass on hermetic DB.

### 1.3 OpenAPI Contract Update (`OPENAPI-01`)
**Tasks**
- Add all 8 context-pack paths and schemas to `backend/docs/openapi.json`; verify other route/spec drift.
- Make contract test run independent of dirty shared DB; cover route registration vs spec.
- Consider generating spec from route metadata or adding CI check.

**Acceptance**
- OpenAPI lists context-packs; contract test passes in hermetic CI.

## Phase 2 — Harden MCP, Contracts, and Frontend Quality (3–5 weeks)

### 2.1 MCP Scope Contract (`MCP-01`)
**Tasks**
- Create single canonical scope registry (name, description, bundle expansion, capability mapping, allowed-for-agent flag).
- Derive `allowedMcpScopes` and `CapabilitiesFromMcpScopes` from it; decide `mcp:invoke` semantics (require it for transport? map it? remove it?).
- Add per-tool required-scope metadata/checks; table-driven tests for 23 tools × scope combos; ensure approval/decision/admin capabilities impossible.
- Verify agents can access only own proposals; document resource template auth.

**Acceptance**
- Contract tests enforce scope matrix; no unmapped accepted scope; no tool bypass without service authorization.

### 2.2 Frontend Cleanup and Gating (`FE-01`, `FE-02`, `FE-03`)
**Tasks**
- Decide routing: remove unused `@tanstack/react-router` or migrate; reduce `App.tsx` orchestration if feasible.
- Either wire `feature-control` to real entitlements or remove scaffolding; ensure billing page clearly labeled static until backend exists.
- Remove/regenerate `shared/api-contracts/api.ts` from OpenAPI or delete.
- Resolve lint warnings; add frontend `test` script (done Phase 0).
- Add UI capability gating helper and tests where admin-only actions exist.

**Acceptance**
- No unused dependency/feature-control confusion; lint clean (warnings resolved or explicitly allowed); billing messaging truthful.

### 2.3 Frontend/Desktop Runtime E2E
**Tasks**
- Add browser E2E (Playwright) for registration/login (with test SMTP/mail capture or seeded verified user), workspace creation, context authoring, retrieval UI, observatory stream.
- Add desktop Wails E2E path after `DESKTOP-01` fix.
- Run `pnpm run build` and Storybook build in CI.

**Acceptance**
- CI runs web build, Storybook build, unit tests, architecture check, and browser smoke tests.

## Phase 3 — Platform Hardening and Product Completion (5–10 weeks)

### 3.1 Migration Strategy Consolidation
**Tasks**
- Decide migration approach: versioned SQL migrations (recommended) vs keeping GORM AutoMigrate + DDL functions.
- If versioned: move P0/P7/observatory/context-packs DDL into ordered idempotent migrations with version tracking and tests against fresh + existing schemas.
- Ensure `cmd/migrate` is safe/idempotent and documented; remove stale Goose/SQLite text.
- Improve P0 validation remediation and test utility.

**Acceptance**
- Fresh DB migrates in CI; migration tests pass; docs match.

### 3.2 Asset Binary Storage (if in scope)
**Tasks**
- Specify storage backend (object storage/local dev), upload/download endpoints, virus scanning/authz, presigned URLs or streaming, checksum verification, reference integrity, quota/limits.
- Connect metadata records (`storage_key`, SHA256) to actual binaries; ensure scoped grants applied.

**Acceptance**
- Upload/download/delete lifecycle works with integrity checks and authorization tests; metadata-only limitations removed from docs.

### 3.3 Billing / Plans / Entitlements (if in scope)
**Tasks**
- Product decision on monetization and plan matrix.
- Implement subscription/entitlement domain, payment provider integration (e.g., Stripe) with webhooks/idempotency, entitlement middleware, server-side gating, frontend plan/checkout UI.
- Remove or wire `feature-control` accordingly.

**Acceptance**
- Checkout flow works in test mode; entitlements enforced server-side; billing page no longer placeholder.

### 3.4 Security & Observability Hardening
**Tasks**
- Replace process-local unknown-email throttle/backoff with shared store if multi-instance deployment is planned.
- Add security headers/CSP review, dependency scanning, secrets management review, rate-limit tests.
- Add metrics/tracing for auth failures, authorization denials, MCP tool latency/outcomes, retrieval volume; verify observatory retention/reaper in tests.
- Verify SMTP end-to-end with test mail sink; verify desktop loopback/PKCE on real Windows.

**Acceptance**
- Deployment hardening checklist complete; observability dashboards/alerts defined; security checks in CI.

## Dependencies and Sequencing Summary

```mermaid
flowchart LR
    T0["Phase 0: Hermetic tests<br/>TEST-01"] --> A["AUTHZ-01 / RBAC-02/03<br/>with integration tests"]
    T0 --> D["DESKTOP-01/02<br/>WebView E2E"]
    T0 --> O["OPENAPI-01<br/>contract test"]
    RB["RBAC-02/03"] --> A
    DOC["DOC-01 / MOJIBAKE-01"] --> UI["Phase 2 UI cleanup"]
    O --> MCP["MCP-01 scope contract tests"]
    A --> H["Phase 3 hardening"]
    D --> E2E["Browser/Desktop E2E"]
    UI --> E2E
    MCP --> H
    E2E --> MIG["Migration consolidation"]
    E2E --> ASSET["Asset binary storage"]
    E2E --> BILL["Billing/entitlements"]
```

## Release Readiness Criteria

1. All High/Medium findings closed with tests: `DESKTOP-01`, `AUTHZ-01`, `RBAC-02`, `RBAC-03`, `OPENAPI-01`, `TEST-01`.
2. `go test ./...` (hermetic DB), `go vet`, `go build`, desktop `go test ./...`, frontend typecheck/tests/arch/lint/build, Storybook build, and browser/desktop E2E all pass in CI.
3. OpenAPI and docs match implementation; no mojibake or stale SQLite/Goose/embedded-backend claims.
4. Desktop login → authenticated UI workflow demonstrated end-to-end.
5. Scoped grant enforcement verified across CRUD and retrieval/pack/MCP paths.
6. Product decisions documented for admin bypass (`AUTHZ-02`), MCP scope semantics (`MCP-01`), asset binary storage, billing/plans, and migration strategy.
