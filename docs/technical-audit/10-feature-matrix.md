# 10 — Feature Matrix

## Status Taxonomy

- **Implemented-and-verified** — code present; exercised by passing automated checks available during this audit and consistent with inspected source.
- **Implemented-partially-verified** — code path present and coherent in source/build; runtime/DB integration not fully verified (commonly because backend DB test suites are blocked by the shared test database, or because no end-to-end runtime test was executed).
- **Partially implemented** — meaningful subset or one layer implemented; gaps in enforcement/coverage or missing mirror layer.
- **Scaffolded** — structure/UI/hooks exist but not wired into product behavior.
- **Mock-placeholder** — static/mock UI or data with no backend behavior.
- **Planned** — documented/intended but no implementation found.
- **Broken** — implemented components exist but primary end-to-end flow is disconnected/nonfunctional.
- **Deprecated** — unused/stale artifact superseded by another implementation.
- **Cannot determine** — insufficient evidence.

> "Verified" here means source + available build/tests during this read-only audit; no live browser/desktop/DB end-to-end session was executed. Backend DB-backed packages were blocked by `TEST-01`.

## Matrix (40 Features)

| # | Feature | Status | Evidence / Notes | Findings |
|---:|---|---|---|---|
| 1 | Email/password authentication lifecycle (register, verify, login, forgot/reset) | Implemented-partially-verified | Argon2id, verified-email requirement, backoff/throttle, reset revokes sessions; backend auth tests not runnable due DB blocker | `TEST-01` |
| 2 | Session lifecycle (list, revoke, revoke-all, refresh rotation, reuse detection, logout-all) | Implemented-partially-verified | DB session binding, family revocation, web/desktop isolation; `sessions` tests blocked | `TEST-01` |
| 3 | Email change flow | Implemented-partially-verified | `/auth/change-email` route/controller/service; DB tests not verified | `TEST-01` |
| 4 | Desktop OAuth PKCE backend | Implemented-partially-verified | Strict client allowlist, loopback callback, PKCE S256, state, approve/deny/exchange/burn; `desktopauth` tests blocked | `TEST-01` |
| 5 | Desktop native shell auth bridge | Implemented-partially-verified | Wails bridge + Go auth service + OS credential store + serialized refresh; desktop Go tests pass (binding-level) | `DESKTOP-02`, `TEST-01` |
| 6 | Desktop WebView authenticated dashboard/API session | **Broken** | Native tokens never forwarded to WebView; frontend uses cookie auth; dashboard gated on cookie `/me` | `DESKTOP-01` |
| 7 | Profile, address, deactivate/delete account | Implemented-partially-verified | Real API endpoints + frontend UI; backend DB tests not verified | `TEST-01` |
| 8 | Geography reference data | Implemented-partially-verified | Public endpoints + seed/import commands; runtime import not executed | — |
| 9 | Workspace CRUD/list, members, invitations | Implemented-partially-verified | Creation requires verified email; invite requires `permissions.manage`; accept requires matching verified email; no update/archive routes | `TEST-01` |
| 10 | Capability authorization core | Implemented-and-verified | `security/authorization` tests passed; admin/comms capability mapping, admin bypass, MCP mapping inspected | `AUTHZ-02` |
| 11 | Scoped context access grants enforced end-to-end | **Partially implemented** | Deny-wins enforced in retrieval, packs, verification queue, observatory filter, proposal approval; bypassed in CRUD services | `AUTHZ-01` |
| 12 | Context space CRUD/global context/archive/restore | Implemented-partially-verified | Routes/services present; archive/restore admin-only; scoped grants not applied | `AUTHZ-01` |
| 13 | Context nodes CRUD/revisions/tree/move/positions/entry point | Implemented-partially-verified | Rich lifecycle + revisions; restore capability bug | `RBAC-02`, `AUTHZ-01` |
| 14 | Context directives CRUD | Implemented-partially-verified | CRUD present; archive/restore admin-only | `AUTHZ-01` |
| 15 | Directive archive/restore UI capability gating | **Partially implemented** | Backend gates admin-only; frontend exposes controls without capability gating | `RBAC-03` |
| 16 | Context relationships CRUD + cycle validation | Implemented-partially-verified | Self-loop/cycle validation; global-authz only | `AUTHZ-01` |
| 17 | Context assets metadata CRUD | **Partially implemented** | Metadata + references + archive/restore; hard delete blocked when referenced; no binary upload/download/storage | `AUTHZ-01` |
| 18 | Provenance records | Implemented-partially-verified | Record/list with revision FK validation; global-authz only | `AUTHZ-01` |
| 19 | Verification history/propose/decide/queue | Implemented-partially-verified | Human-only decide; agents denied; queue scoped-grant filtered; `verification.decide` is collaborator-capable | `TEST-01` |
| 20 | Change proposals (idempotent, approval-gated transactional apply) | Implemented-partially-verified | Graph lock, version/expiry/archive/scope rechecks, node/relationship/verification mutations, revisions/provenance; `proposals` tests blocked | `TEST-01` |
| 21 | Retrieval (authorization-first snapshot + decisions) | Implemented-partially-verified | Read-only `RepeatableRead` snapshot + RW audit tx; scoped deny-wins applied | `TEST-01` |
| 22 | Context packs (preview/CRUD/snapshots/delivery/archive/restore) | Implemented-and-verified | `contextspaces/contextpacks` tests passed; immutable snapshots/digest/staleness/filtered delivery; human-only writes | `OPENAPI-01` |
| 23 | MCP agent lifecycle (register/rotate/revoke/permissions/activity/summary) | Implemented-partially-verified | Endpoints/services present; `mcp_agents` tests blocked; observatory storage | `TEST-01` |
| 24 | MCP Streamable HTTP protocol, 23 tools, 3 resource templates | Implemented-partially-verified | Per-session isolated server, ownership checks, tools/resources; not exercised against external MCP client | `TEST-01` |
| 25 | MCP scope allowlist/mapping/tool-check consistency | **Partially implemented** | `allowedMcpScopes` ∩ `CapabilitiesFromMcpScopes` drift; `mcp:invoke` unmapped; only `whoami` direct scope check | `MCP-01` |
| 26 | MCP observatory REST + SSE + reaper | Implemented-partially-verified | REST/SSE endpoints, replay/heartbeats, reaper config; backend DB tests blocked; frontend SSE lint warnings | `TEST-01` |
| 27 | Frontend app shell/dashboard/navigation/auth gate | Implemented-and-verified | Typecheck + 147 Vitest tests + arch check pass; hand-rolled routing | `FE-01` |
| 28 | Frontend directives/assets/proposals/verification UI | Implemented-partially-verified | API-backed pages/hooks/forms; no runtime browser e2e; directive gating gap | `RBAC-03` |
| 29 | Frontend observatory/usage telemetry | Implemented-partially-verified | Observatory/usage pages + SSE hook; lint warnings; backend observability tests blocked | `TEST-01` |
| 30 | Settings/appearance/profile/sessions pages | Implemented-and-verified | Appearance persisted in localStorage; profile/sessions API-backed; frontend tests/typecheck pass | — |
| 31 | Plan gating / feature-control registry | **Scaffolded** | `features/feature-control` (`useFeature`, `FeatureUnavailable`, registry) unused; no entitlement enforcement | `FE-01` |
| 32 | Billing/checkout/subscriptions | **Mock-placeholder** | Static pricing/comparison UI, disabled "Coming Soon" checkout/contact sales; no API/Stripe/entitlement | `FE-02` |
| 33 | Marketing site pages (home/features/pricing/download/docs) | Implemented-and-verified | `site/*` source present; theme/motion; typecheck/tests pass (static content) | — |
| 34 | Design system / Storybook | Implemented-partially-verified | M3 tokens, Radix primitives, stories, Storybook config; Storybook build not executed | `MOJIBAKE-01` |
| 35 | OpenAPI 3.1 contract | **Partially implemented** | 88 paths published; 8 context-packs routes registered but absent; contract test likely fails on clean DB | `OPENAPI-01` |
| 36 | Shared `api-contracts` TS package | **Deprecated** | Generic starter contract (users/records/tasks/health) unused by frontend; superseded by `src/lib/api.ts` + Zod | `FE-03` |
| 37 | Database migrate/seed CLIs | Implemented-partially-verified | `cmd/migrate`, `cmd/seed`, `cmd/geo-import`, `cmd/migrate-sessions` implemented; intentionally not run (read-only audit) | `TEST-01` |
| 38 | Embedded desktop backend with SQLite + Goose | **Planned** | Documented in README/desktop README/OverviewPanel; not implemented (Postgres-only external API; no SQLite/Goose) | `DOC-01` |
| 39 | Binary asset upload/download/storage | **Planned** | Asset feature is metadata-only (`storage_key`, filename, MIME, size, SHA256); no storage service/endpoints | — |
| 40 | Stripe/subscription backend + entitlement enforcement | **Planned** | No billing service/routes/models found; billing UI static | `FE-02` |

## Summary Counts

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

### Grouping for Reporting

- **Verified or mostly present implementation (Implemented-and-verified + Implemented-partially-verified / partial):** 33 of 40 features have concrete implementation (5 verified, 23 partially verified, 5 partial).
- **Broken end-to-end:** 1 (`DESKTOP-01` desktop authenticated session).
- **Scaffolded/mock/planned/deprecated:** 6 (feature gating, billing UI, embedded backend, binary assets, Stripe backend, shared contracts).
- **Missing/absent core capabilities:** embedded SQLite/Goose backend, binary asset storage, billing/entitlements, plan gating.
