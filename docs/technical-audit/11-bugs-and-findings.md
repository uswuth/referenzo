# 11 — Bugs and Findings

## Summary

| ID | Severity | Category | Title |
|---|---|---|---|
| `DESKTOP-01` | High | Architecture / Authentication | Desktop native auth disconnected from WebView API session |
| `AUTHZ-01` | High | Authorization | Scoped deny-wins context access grants not enforced on primary CRUD |
| `RBAC-02` | Medium | Authorization / Defect | Node restore authorizes `canvas.node.update` instead of `canvas.node.restore` |
| `RBAC-03` | Medium | Authorization / UX | Directive archive/restore UI lacks capability gating despite admin-only backend |
| `OPENAPI-01` | Medium | API Contract | Context Pack routes missing from `openapi.json` |
| `TEST-01` | Medium | Test Hygiene | Non-hermetic shared test DB blocks suites via P0 validation; no frontend `test` script |
| `DESKTOP-02` | Low | Usability / Concurrency | `StartLogin` blocks while `CancelLogin` requires concurrent Wails call (unverified runtime) |
| `MCP-01` | Low | Security Contract | MCP scope allowlist/mapping/tool-level enforcement inconsistency |
| `FE-01` | Low | Maintainability | `@tanstack/react-router` and `feature-control` registry unused |
| `FE-03` | Low | Maintainability | `shared/api-contracts/api.ts` stale generic starter contract unused |
| `MOJIBAKE-01` | Low | Quality / Encoding | Replacement-character corruption (`�?`) across source/UI strings |
| `DOC-01` | Low | Documentation | Docs/UI claim SQLite, Goose migrations, and embedded desktop backend; actual differs |
| `FE-02` | Info | Product Completeness | Billing page is static placeholder; no billing/entitlement backend |
| `AUTHZ-02` | Info | Authorization Semantics | Workspace admins bypass all capability checks |

Counts: **Critical 0, High 2, Medium 4, Low 6, Info 2 (Total 14).**

> Disproven hypothesis: `RBAC-01` (alleging `verification.decide` / `CapVerifDecide` is admin-only) is **not reported**. `verification.decide` is not in `administrativeCapabilities`; collaborators have it by default; agents do not receive it through MCP mapping.

---

## High

### DESKTOP-01 — Desktop Native Auth Disconnected from WebView API Session

- **Severity:** High
- **Category:** Architecture / Authentication
- **Locations:**
  - `apps/desktop/main.go:22-39` (`desktopBridgeBootstrapJS` exposes only `GetAppInfo` and auth calls; no token/request proxy)
  - `apps/desktop/auth_binding.go` (`DesktopAuthBinding`: `GetStatus`, `RestoreSession`, `StartLogin`, `CancelLogin`, `RefreshSession`, `Logout`; no access-token getter)
  - `apps/desktop/internal/auth/*` (Go session manager keeps access token in Go memory; `AuthStatus` contains no tokens)
  - `apps/frontend/src/App.tsx` (dashboard gated on `["me"]` query; `isDesktopAuthAvailable` only renders `DesktopAuthControl`)
  - `apps/frontend/src/services/http/client.ts` (axios `withCredentials: true`, cookie + CSRF auth against `VITE_API_BASE_URL` default `/api/v1`)
  - `apps/frontend/src/features/desktop-auth/DesktopAuthControl.tsx` (displays native status; does not wire API auth)
- **Evidence:**
  - The desktop OAuth PKCE flow and token lifecycle are implemented and tested Go-only (`apps/desktop` `go test ./...` passes; `e2e_postgres` test covers Go binding against backend).
  - The Wails bridge script only imports `/wails/runtime.js` and exposes `main.AppService.GetAppInfo` plus `main.DesktopAuthBinding` methods; there is no proxy or token injection into `httpClient`.
  - Frontend `httpClient` sends requests with cookies/CSRF only; it never reads native status or a bearer token.
  - `App.tsx` gates the authenticated dashboard on the `["me"]` query backed by cookies; native sign-in (`GetStatus` = signed_in) does not populate that query.
- **Expected Behavior:** After successful desktop login, the desktop UI should be able to make authenticated API requests using the native session (or the app should clearly use a supported browser/loopback cookie flow that establishes API cookies in the WebView).
- **Actual Behavior:** Native login succeeds in Go, but the WebView remains unauthenticated from the API's perspective; dashboard/API calls are unauthenticated unless a separate cookie login occurred (which the desktop UI does not perform).
- **Root Cause:** Two independent auth designs were built without an integration layer: Go desktop OAuth session with OS credential store vs web cookie+CSRF session consumed by the React `httpClient`. Wails bridge exposes status/control RPCs only.
- **Impact:** Desktop app cannot fulfill authenticated user workflows; core desktop product path is broken. High risk of "signed in natively but stuck on sign-in screen" behavior.
- **Dependencies:** Desktop bridge design; CORS/cookie policy for Wails origin; API bearer auth already supports JWTs; `auth_binding.go` could expose an authenticated request proxy or short-lived token handoff (with careful origin/CSRF protections).
- **Recommended Resolution:**
  1. Choose a single architecture:
     - **Option A (native bearer proxy):** Add a Wails service method that performs allowlisted API requests with in-memory access token and refresh-on-401, returning responses to frontend; or expose a short-lived access token to the WebView over an authenticated channel and have `httpClient` attach `Authorization: Bearer` in desktop mode.
     - **Option B (cookie flow):** Have desktop login establish API cookies accepted by the WebView origin (requires same-site/CORS cookie design with Wails local origin) using the existing backend cookie session.
  2. Ensure refresh reuse detection/rotation remains correct in Go and tokens are never persisted in WebView storage.
  3. Add an integration test (build-tagged) that runs desktop auth then performs an authenticated `/profiles/me` request through the same path the WebView uses.
- **Verification:** Desktop e2e test proves WebView-equivalent client gets 200 on `/me` after native login; manual smoke test in Wails build; negative test for revoked/expired session.

### AUTHZ-01 — Scoped Deny-Wins Access Grants Not Enforced on Primary CRUD

- **Severity:** High
- **Category:** Authorization
- **Locations:**
  - `backend/internal/modules/contextspaces/nodes/service_nodes.go:43` (`authorizeAndVerifyGraph` → `Authz.Authorize(actor, ResourceScope{WorkspaceID, SpaceID}, capability)` only)
  - `backend/internal/modules/contextspaces/directives/service_directives.go` (CRUD uses `Authz.Authorize` only; archive/restore lines 204-219)
  - `backend/internal/modules/contextspaces/relationships/*`, `assets/*`, `spaces/*`, `provenance/*` (services authorize global capabilities only)
  - Scoped evaluation present in: `contextspaces/retrieval/service_retrieval.go`, `contextspaces/contextpacks/{service_contextpacks.go,delivery_contextpacks.go}`, `contextspaces/verification/repository_verification.go`, observatory space filter, `contextspaces/proposals/repository_proposals.go` approval re-check
  - Grant store: `contextspaces/access/{repository_access.go,service_access.go}`, table `context_access_grants`
- **Evidence:**
  - Scoped grants support principal/scope/allow-deny with deny-wins and are consumed by retrieval, pack delivery/list, verification queue, observatory filter, and proposal approval re-checks.
  - Node, relationship, directive, asset, provenance, and space CRUD services call only global capability authorization; no `context_access_grants` lookup is performed.
  - REST endpoints for these CRUD services accept direct requests from workspace members with global capabilities.
- **Expected Behavior:** If `context_access_grants` with deny-wins semantics represent an access boundary over context content, all content reads/mutations should honor deny grants (and allow grants where applicable), not only retrieval/packs/queue/observatory/approval.
- **Actual Behavior:** A workspace member with capability access can directly call CRUD endpoints to read or mutate content that a scoped deny grant would exclude from retrieval and context-pack delivery.
- **Root Cause:** Scoped grant enforcement was implemented as retrieval/delivery filtering rather than as a shared authorization component applied in every content service.
- **Impact:** Inconsistent security boundary; potential unauthorized access/modification of context inside a workspace; audit/compliance risk; surprises between retrieval view and direct API.
- **Dependencies:** Shared access-grant evaluator in `contextspaces/access`; actor/space/directive/graph/node resource scopes; admin bypass semantics (`AUTHZ-02`); UI expects grant management.
- **Recommended Resolution:**
  1. Extract a reusable `AuthorizeContent(actor, resourceScope, capability)` that evaluates global capability AND scoped deny-wins grants (admin policy decided explicitly).
  2. Apply to nodes (list/get/tree/children/descendants/ancestors/revisions/restore/move/update/archive), relationships, directives (list/get/update/archive/restore), assets, provenance, verification history/decide, spaces if grants apply at space scope.
  3. Extend list/queue responses to filter consistently with retrieval.
  4. Add negative tests: deny grant blocks GET/PATCH/DELETE/list and proposal approval effects; allow grant behavior defined; admin bypass defined.
- **Verification:** Integration tests across node/directive/relationship/asset endpoints with deny grants returning 403/filtered; retrieval/pack consistency tests; existing authorization package tests still pass.

---

## Medium

### RBAC-02 — Node Restore Authorizes `canvas.node.update` Instead of `canvas.node.restore`

- **Severity:** Medium
- **Category:** Authorization / Defect
- **Locations:** `backend/internal/modules/contextspaces/nodes/service_nodes.go:629-631` (`Service.Restore` calls `authorizeAndVerifyGraph(..., CapCanvasNodeUpdate)`)
- **Evidence:**
  - Other node operations use their named capability through `authorizeAndVerifyGraph` (`service_nodes.go:43`).
  - `CapCanvasNodeRestore` exists and is granted to collaborators (`DefaultCollaboratorCapabilities` includes `canvas.node.restore`), and nodes router exposes `POST /:nodeId/restore`.
  - Restore passes `CapCanvasNodeUpdate`, not `CapCanvasNodeRestore`.
- **Expected Behavior:** Restore checks `canvas.node.restore`.
- **Actual Behavior:** Restore checks `canvas.node.update`.
- **Root Cause:** Copy/paste or wrong capability constant in `Restore`.
- **Impact:** Capability semantics broken: an actor granted update but not restore could restore; an actor granted restore but not update would be denied. Currently both are in collaborator defaults, so impact is latent/defense-in-depth, but any capability customization/agent scope change would expose it.
- **Dependencies:** Authorization capability registry; node service tests.
- **Recommended Resolution:** Change constant to `secauthz.CapCanvasNodeRestore`; add unit test asserting restore requires that capability and fails with only `canvas.node.update`.
- **Verification:** `go test` for nodes authorization (with isolated DB), or unit test with fake authz verifying capability argument.

### RBAC-03 — Directive Archive/Restore UI Ungated vs Admin-Only Backend

- **Severity:** Medium
- **Category:** Authorization / UX
- **Locations:**
  - `backend/internal/security/authorization/model_capability.go:37-52` (`directive.archive`, `directive.restore` in `administrativeCapabilities`)
  - `backend/internal/security/authorization/policy_authorization.go:30-64` (`DefaultCollaboratorCapabilities` excludes both)
  - `backend/internal/modules/contextspaces/directives/service_directives.go:204-219` (enforces `CapDirectiveArchive` / `CapDirectiveRestore`)
  - `apps/frontend/src/features/directives/components/DirectiveCard.tsx:106-139` (Archive/Restore buttons rendered without capability check)
  - `apps/frontend/src/features/directives/components/DirectiveDetailPanel.tsx`
  - `apps/frontend/src/features/directives/pages/DirectivesPage.tsx`
- **Evidence:** Backend treats directive archive/restore as administrative (admin actors bypass; collaborators lack capabilities and get 403). Frontend directives UI exposes Archive/Restore controls for all users without consulting capabilities or hiding for non-admins.
- **Expected Behavior:** Controls requiring admin-only capabilities should be hidden or disabled for non-admin actors (or at minimum clearly reflect permission), matching backend policy.
- **Actual Behavior:** Collaborators/viewers see actionable Archive/Restore controls that fail with 403.
- **Root Cause:** Frontend lacks a capability/role presentation layer for these administrative actions; relies solely on server errors.
- **Impact:** Confusing UX, failed actions/error noise, appears broken to collaborators. Not a privilege escalation (server enforces), but security-UX mismatch.
- **Dependencies:** Actor/role info exposure to frontend (`/workspaces/:id` or members), capability helper; existing frontend hooks for directives.
- **Recommended Resolution:** Expose actor role/capabilities from workspace/auth context; gate Archive/Restore controls (disabled with tooltip or hidden) for non-admin; handle 403 gracefully; add component test with collaborator vs admin.
- **Verification:** Frontend tests assert controls absent/disabled for collaborator; admin sees them; backend remains enforcing.

### OPENAPI-01 — Context Pack Routes Missing from OpenAPI Document

- **Severity:** Medium
- **Category:** API Contract
- **Locations:**
  - `backend/internal/modules/contextspaces/contextpacks/controller_contextpacks.go:16-24` (registers 8 routes)
  - `backend/docs/openapi.json` (0 occurrences of `context-packs`; 88 paths total)
  - `backend/internal/app/openapi_contract_test.go` (contract test comparing routes/spec; not runnable in current dirty test DB state)
- **Evidence:** Route registration: `POST /preview`, `POST /`, `GET /`, `GET /:packId`, `PATCH /:packId`, `POST /:packId/snapshots`, `POST /:packId/archive`, `POST /:packId/restore` under `/workspaces/:workspaceId/context-spaces/:spaceId/context-packs`. Search of `openapi.json` for `context-packs` returns zero matches.
- **Expected Behavior:** OpenAPI document includes all implemented REST routes, including context-pack endpoints and schemas.
- **Actual Behavior:** Context packs entirely absent from published OpenAPI; contract test will fail once DB/contract execution is unblocked.
- **Root Cause:** OpenAPI document not updated when context packs module was added (statically maintained JSON).
- **Impact:** API clients/codegen/docs incomplete; contract test failing/blocked; integrators cannot discover context-pack endpoints.
- **Dependencies:** OpenAPI document structure; request/response DTO schemas for context packs.
- **Recommended Resolution:** Add all 8 perspective path entries + schemas (`ContextPack`, preview/delivery/snapshot request/response) to `openapi.json`; update contract test assertions; consider generating/validating OpenAPI in CI against registered routes.
- **Verification:** Contract test passes on clean DB; `Select-String context-packs` > 0; route coverage check passes.

### TEST-01 — Non-Hermetic Shared Test Database Blocks DB Suites; Missing Frontend Test Script

- **Severity:** Medium
- **Category:** Test Hygiene / Build
- **Locations:**
  - `backend/internal/platform/testdb/testdb.go` (shared mutable `referenzo_test` connection/migration harness)
  - `backend/internal/platform/database/p0_schema.go:767-783` (post-backfill validation raising error)
  - `backend/internal/app`, `proposals`, `desktopauth`, `mcp_agents`, `sessions` test packages (blocked)
  - `apps/frontend/package.json` (no `test` script; Taskfile uses `vp test`)
- **Evidence:**
  - `go test ./...` passed packages: `middleware`, `contextspaces`, `contextspaces/contextpacks`, `platform/config`, `platform/logger`, `platform/testdb`, `security/authorization`, `shared`.
  - Blocked packages failed during shared DB P0 migration validation with: `p0 schema step post_backfill_validation failed: ERROR: post-backfill validation failed: context_nodes=468 but baseline revisions=447`.
  - Shared database retained prior test data (468 nodes vs 447 baseline revisions) and was not reset by the audit to avoid mutating shared state.
  - `package.json` lacks `test` script; Taskfile invokes `vp test` while developers use `pnpm exec vitest run`.
- **Expected Behavior:** Tests are isolated per run (fresh schema/database or transactional reset/truncation), deterministic, and runnable without manual DB cleanup; documented test command matches scripts.
- **Actual Behavior:** Shared test DB state prevents most DB-backed suites from executing; failures are environmental rather than code regressions; contract/auth/MCP/proposal/session behavior is unverified by tests locally.
- **Root Cause:** Test harness reuses one persistent database without cleanup/versioned schema isolation; P0 validation intentionally fails on inconsistent leftovers; frontend script gap adds command friction.
- **Impact:** Regression detection broken for critical security/auth/proposal/MCP paths; CI unreliable unless DB recreated; developers may skip tests or manually reset shared DB (risk of data loss).
- **Dependencies:** Test DB provisioning; Postgres testcontainers or per-package unique schema; P0 validation behavior; task runner.
- **Recommended Resolution:**
  1. Make test DB hermetic: create/drop per-run temporary database or unique schema per package/run; run migrations once per run; truncate between tests as needed. Alternatively reset only the test DB in a documented, guarded script (not silently).
  2. Provide a safe recovery path/command for `referenzo_test` (e.g., drop/recreate test DB) clearly marked test-only; never touch dev/prod DB.
  3. Stabilize P0 validation error messaging and include remediation.
  4. Add `"test": "vitest run"` (or `vp test`) script to `apps/frontend/package.json` and align Taskfile.
- **Verification:** `go test -p 1 ./...` passes from a clean or dirty test DB state without manual intervention; `pnpm test` works; CI run green.

---

## Low

### DESKTOP-02 — `StartLogin` Blocking / `CancelLogin` Concurrency Concern

- **Severity:** Low (runtime behavior unverified)
- **Category:** Usability / Concurrency
- **Locations:** `apps/desktop/internal/auth/*` (`StartLogin`, `CancelLogin`), `apps/desktop/auth_binding.go`, `apps/desktop/main.go` (`OnShutdown` calls `CancelLogin`)
- **Evidence:** Source inspection indicates `DesktopAuthService.StartLogin()` blocks until OAuth callback/timeout; `CancelLogin()` relies on a concurrent Wails call arriving to cancel. Wails call dispatch behavior under long-running blocking calls was not runtime-tested. Shutdown also calls `CancelLogin`.
- **Expected Behavior:** Starting login returns/pending state in a way that does not prevent the UI from invoking Cancel or observing progress; cancel reliably aborts the pending flow.
- **Actual Behavior:** Potential serialization/UI freeze or cancel not reaching service if Wails serializes calls per service; unverified.
- **Root Cause:** Blocking design in `StartLogin` coupled with cancel via separate RPC.
- **Impact:** Possible poor UX/hung login on timeout/close; uncertain.
- **Dependencies:** Wails v3 call dispatch semantics; UI `DesktopAuthControl` awaiting `startLogin()`.
- **Recommended Resolution:** Make `StartLogin` asynchronous (return immediately with state/pending), expose status/polling or event; ensure `CancelLogin` always callable; test in real Wails WebView.
- **Verification:** Manual/e2e test in Wails app: start login, cancel before timeout, close window during login, observe no hang; unit test concurrency behavior.

### MCP-01 — MCP Scope Allowlist/Mapping/Tool-Level Enforcement Inconsistency

- **Severity:** Low
- **Category:** Security Contract
- **Locations:**
  - `backend/internal/modules/mcp_agents/service_mcp_agents.go:72-93` (`allowedMcpScopes`)
  - `backend/internal/security/authorization/policy_authorization.go:68-137` (`CapabilitiesFromMcpScopes`)
  - `backend/internal/modules/mcp_agents/server_mcp_agents.go:474-480` (`referenzo_whoami` scope check)
  - `backend/internal/modules/contextspaces/mcptools/*` (tools delegate to services; no per-tool scope declarations)
- **Evidence:**
  - `allowedMcpScopes` accepts only bundles, limited fine-grained caps, and `mcp:invoke`; `validateAndBuildPermissions` rejects other scopes.
  - `CapabilitiesFromMcpScopes` maps many capabilities not in allowed fine-grained list (`canvas.node.*`, `relationship.create/update/delete`, `provenance.record`, `verification.propose`, `canvas.asset.add/remove`, `workspace.read`, `canvas.edit`), reachable only via bundles.
  - `mcp:invoke` is accepted but has no case in `CapabilitiesFromMcpScopes` (grants nothing).
  - Only `referenzo_whoami` checks scope directly; all other tools rely on service-level authorization with mapped capabilities.
- **Expected Behavior:** A single canonical scope registry; allowlist and mapping aligned; clear semantics for `mcp:invoke`; each tool declares required scope(s) and tests verify allow/deny.
- **Actual Behavior:** Divergent lists; accepted no-op scope; per-tool scope requirements implicit and untested.
- **Root Cause:** Scope lists evolved separately from mapping and services.
- **Impact:** Harder to reason about least privilege; risk of unintended capability through bundles; contract tests absent; maintenance hazard (no confirmed privilege escalation beyond intended bundles).
- **Dependencies:** `security/authorization` capability registry; MCP tool registration; agent permissions API.
- **Recommended Resolution:** Define canonical scope definitions + mapping in one place; remove or define `mcp:invoke`; add per-tool required scope metadata/checks; add table-driven tests for all 23 tools and scope combinations.
- **Verification:** Scope contract tests pass; agent permission update rejects/accepts consistently; tool access matrix documented.

### FE-01 — Unused Router Dependency and Feature-Control Registry

- **Severity:** Low
- **Category:** Maintainability
- **Locations:**
  - `apps/frontend/package.json` (`@tanstack/react-router` dependency)
  - `apps/frontend/src/App.tsx` (hand-rolled routing with `pushState`/`popstate`)
  - `apps/frontend/src/features/feature-control/*` (`useFeature`, `FeatureUnavailable`, registry)
- **Evidence:** `@tanstack/react-router` is declared but no imports/usages observed; routing implemented manually in `App.tsx`. Feature-control registry/hooks exist but are not consumed by feature pages or billing.
- **Expected Behavior:** Unused dependencies/components removed or adopted; routing consistent with architecture decision.
- **Actual Behavior:** Dead dependency and scaffolded gating system add confusion and bundle/maintenance overhead; plan-based feature gating not enforced.
- **Root Cause:** Iterative architecture change without cleanup; feature gating planned but not integrated.
- **Impact:** Maintenance debt; contributor confusion; misleading impression that plan gating exists (`FE-02`).
- **Dependencies:** Routing architecture; product decision on plan gating.
- **Recommended Resolution:** Either migrate routing to React Router and remove hand-rolled code, or remove dependency and document hand-rolled router; wire feature-control into product or delete until needed.
- **Verification:** Dependency removal/adoption compiles and tests pass; grep shows no unused feature-control exports if deleted.

### FE-03 — Stale Shared API Contract Package

- **Severity:** Low
- **Category:** Maintainability
- **Locations:** `shared/api-contracts/api.ts`
- **Evidence:** Contains generic starter contract entities (users/records/tasks/health) unrelated to Referenzo domain; frontend imports its own Zod schemas from `src/lib/api.ts` and feature APIs.
- **Expected Behavior:** Shared contract reflects real API or is removed/deprecated clearly.
- **Actual Behavior:** Stale unused contract can mislead contributors and tooling.
- **Root Cause:** Starter scaffold never updated after product domain design.
- **Impact:** Documentation/contract confusion; potential accidental use.
- **Dependencies:** Frontend API types; OpenAPI.
- **Recommended Resolution:** Delete or regenerate from OpenAPI; if retained, align with REST domain types and add usage or mark clearly deprecated.
- **Verification:** Repository search shows no imports; contract doc aligned.

### MOJIBAKE-01 — Replacement-Character Corruption in Source and UI Strings

- **Severity:** Low
- **Category:** Quality / Encoding
- **Locations (examples observed):**
  - `apps/desktop/main.go` window title (`"Referenzo �? Dev Validation Console"`)
  - `apps/frontend/src/App.tsx` loading text
  - `apps/frontend/src/features/desktop-auth/DesktopAuthControl.tsx` ("Restoring.")
  - `apps/frontend/src/pages/workspaces/WorkspacesPage.tsx`
  - `apps/frontend/src/features/observatory/ObservatoryPage.tsx`
  - `apps/frontend/src/features/profiles/ProfilePage.tsx`
  - `apps/frontend/src/features/sessions/SessionsPage.tsx`
  - `apps/frontend/src/features/OverviewPanel.tsx`
  - `apps/frontend/src/pages/billing/BillingPage.tsx`
  - Comments/strings in backend/frontend files
- **Evidence:** Literal Unicode replacement character sequences (`�?`) embedded in source text where intended characters (punctuation/emoji/arrows/dashes likely) were lost.
- **Expected Behavior:** Clean UTF-8 text without replacement corruption.
- **Actual Behavior:** User-visible garbled characters and corrupted copy.
- **Root Cause:** Encoding mismatch during file editing/saving (likely non-UTF-8 round-trip) or copy from corrupted source.
- **Impact:** Reduced polish/trust, potential confusing or broken labels, harder search/i18n; no functional logic impact observed.
- **Dependencies:** Source encoding normalization; editor settings.
- **Recommended Resolution:** Identify replacement pairs and restore intended text; enforce UTF-8/lint check; add CI grep guard against `U+FFFD`.
- **Verification:** `rg "�"` returns no hits; UI snapshot/tests unaffected.

### DOC-01 — Documentation and UI Copy Describe Non-Implemented Architecture

- **Severity:** Low
- **Category:** Documentation
- **Locations:**
  - `README.md:8-9` ("pure-Go SQLite", "Goose v3 versioned SQL migrations", "embedded Go backend")
  - `apps/desktop/README.md:3,8-9` ("embeds the Go Fiber v3 modular monolith", SQLite/Goose)
  - `apps/frontend/src/features/OverviewPanel.tsx:71` ("GORM pure-Go driver with Goose migrations")
  - `Taskfile.yml` (migrate description mentions GORM AutoMigrate only; omits raw DDL steps)
- **Evidence:**
  - `backend/internal/platform/database/database.go`: PostgreSQL only; error if no `DATABASE_URL`.
  - `database.Migrate`: GORM AutoMigrate + raw SQL DDL steps; no Goose dependency.
  - `apps/desktop/main.go`: Wails app + desktop auth service only; calls external API base URL default `http://127.0.0.1:8080/api/v1`.
- **Expected Behavior:** Docs accurately describe actual PostgreSQL-only backend and external-API desktop architecture.
- **Actual Behavior:** Docs/UI state SQLite/Goose/embedded backend that do not exist.
- **Root Cause:** Architecture changed (or starter docs never updated); stale intent docs retained.
- **Impact:** Misleads onboarding, deployment, and architectural decisions; contributors may look for nonexistent components.
- **Dependencies:** None technical; product/architecture sign-off.
- **Recommended Resolution:** Rewrite root/desktop READMEs and OverviewPanel copy; document migration pipeline accurately (GORM AutoMigrate + raw DDL, Postgres-only) and desktop external API + auth gap; mark docs/ as historical intent or update.
- **Verification:** Docs match code; onboarding run steps work from clean checkout; grep for SQLite/Goose returns only migration history notes if any.

---

## Info

### FE-02 — Billing Page Is Static Placeholder; No Entitlement Backend

- **Severity:** Info
- **Category:** Product Completeness
- **Locations:** `apps/frontend/src/pages/billing/BillingPage.tsx:168,216-218,276-278`; `apps/frontend/src/features/feature-control/*`; backend (no billing/Stripe routes/models found)
- **Evidence:** Pricing/comparison UI rendered from static data; primary CTA disabled; "Checkout Coming Soon" and "Contact Sales (Coming Soon)" text; no API calls, Stripe integration, subscription models, or entitlement checks; feature-control registry unwired.
- **Expected Behavior (if billing is in scope):** Plan selection, checkout/subscription integration, entitlement enforcement across features.
- **Actual Behavior:** Presentation-only placeholder.
- **Root Cause:** Product feature not yet built.
- **Impact:** Users may perceive billing as available; no monetization or plan controls. Must not be treated as implemented subscription system.
- **Dependencies:** `FE-01`, product pricing/entitlement model, payment provider.
- **Recommended Resolution:** Label as coming soon/marketing-only or implement billing domain + entitlement middleware + feature gating; remove dead feature-control or wire it.
- **Verification:** Product decision documented; if implemented, integration tests for checkout webhooks/entitlements; if placeholder, copy clearly communicates non-availability.

### AUTHZ-02 — Workspace Admins Bypass All Capability Checks

- **Severity:** Info
- **Category:** Authorization Semantics
- **Locations:** `backend/internal/security/authorization/service_authorization.go` (`Service.Authorize` admin branch); `policy_authorization.go` (`ActorFromWorkspaceMembership` maps owner/admin to `ActorAdmin`)
- **Evidence:** When actor type is `ActorAdmin` (owner/admin membership/flag), `Authorize` allows capability requests without checking capability maps; collaborators/viewers check their capability sets.
- **Expected Behavior:** Typically workspace admins/owners are intended to have unrestricted workspace access. Confirm this is deliberate and documented; verify whether capability revocation/least privilege should ever constrain admins.
- **Actual Behavior:** Admin bypass is implicit in code; not documented as product policy; makes tests/specs potentially assume capability checks apply universally.
- **Root Cause:** Simplification in authorization service.
- **Impact:** Low/informational if intentional; could surprise if admin accounts should be restricted (e.g., read-only admin, suspension). Deactivated/deleted accounts and workspace membership status are separately rejected, so bypass does not apply to non-members.
- **Dependencies:** Role model, workspace membership lifecycle.
- **Recommended Resolution:** Document admin bypass explicitly; add tests asserting inactive/non-member admins are denied and active admins allowed; decide if any capability should be non-bypassable.
- **Verification:** Authorization unit tests cover admin bypass and non-member rejection.
