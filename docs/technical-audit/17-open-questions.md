# 17 — Open Questions and Decisions Required

Each question includes context, why it matters, options, and what evidence would resolve it. None of these were resolved by the read-only audit; they require owner/product/architecture decisions or runtime verification.

## 1. Authorization and Security Decisions

### Q1. Are scoped context access grants intended as a hard access boundary across all content operations?
- **Context:** `context_access_grants` deny-wins is enforced in retrieval, context-pack delivery/list, verification queue, observatory filtering, and proposal approval re-checks, but not in node/relationship/directive/asset/space CRUD (`AUTHZ-01`).
- **Options:** (a) Enforce uniformly in all content services (recommended if grants are a security boundary); (b) narrow grants to retrieval/delivery only and document limitations/UI warnings.
- **Resolution evidence:** Updated authorization policy, tests for deny grants across REST CRUD, product security sign-off.

### Q2. Should workspace admins/owners remain exempt from all capability checks?
- **Context:** `Service.Authorize` bypasses capability checks for `ActorAdmin` (`AUTHZ-02`).
- **Options:** Keep admin bypass and document/test it; or make selected capabilities non-bypassable; or distinguish owner vs admin roles.
- **Resolution evidence:** Explicit policy statement + authorization unit tests for active admin, inactive/non-member rejection, and restricted admin if desired.

### Q3. Confirm `verification.decide` policy (collaborators + humans only, not admin-only, not agents).
- **Context:** Disproven `RBAC-01` hypothesis: `CapVerifDecide` is not administrative; collaborators have `verification.decide`; agents cannot decide.
- **Question:** Is it intended that any active collaborator may approve/reject verification decisions, including decisions on changes they authored? Should separation-of-duties/self-approval restrictions exist?
- **Resolution evidence:** Product policy/security review; tests if self-decision forbidden.

### Q4. What is the intended role of `mcp:invoke` and bundle vs fine-grained MCP scopes?
- **Context:** `allowedMcpScopes` accepts `mcp:invoke` (unmapped to capabilities) and a restricted fine-grained list; `CapabilitiesFromMcpScopes` maps broader capabilities reachable only via bundles (`MCP-01`).
- **Options:** Remove `mcp:invoke`; require it for transport plus content scopes; align allowlist with mapping; define canonical scope registry.
- **Resolution evidence:** Scope contract spec + tests.

### Q5. Multi-instance deployment plans and process-local throttles?
- **Context:** Unknown-email throttling/progressive backoff is in-memory; MCP reaper and observatory SSE also have per-process state/locks assumptions.
- **Question:** Will Referenzo run multiple backend replicas? If yes, throttles/rate limits and session/SSE coordination need shared storage/queue design.
- **Resolution evidence:** Deployment topology document; Redis/Postgres-backed throttle design if needed.

### Q6. SMTP/email delivery provider and requirements?
- **Context:** Config validates SMTP host/from outside dev/test; email verification/reset/invitation flows depend on mail delivery, but runtime delivery was not verified.
- **Resolution evidence:** Mail provider configuration, test sink/E2E verification, bounce/retry policy.

## 2. Desktop Architecture Decisions

### Q7. How should desktop authenticate API requests: native bearer proxy or cookie-compatible WebView session?
- **Context:** `DESKTOP-01`: Go OAuth PKCE tokens live in Go/OS store; WebView `httpClient` uses cookies+CSRF; no bridge exists.
- **Options:**
  - A: Wails native allowlisted request proxy / short-lived token handoff into `httpClient` (stronger token isolation; extra bridge complexity).
  - B: Desktop login establishes API cookies accepted by Wails WebView origin (reuses cookie/CSRF stack; requires cookie/CORS/Wails-origin design).
- **Resolution evidence:** Architecture decision record + working desktop E2E test (login → `/me` → refresh → logout/revoke).

### Q8. Does desktop need an embedded backend/offline mode, or is external API the product direction?
- **Context:** README/desktop README describe embedded Fiber + SQLite/Goose; implementation is external API client (`DOC-01`).
- **Question:** Is offline/embedded backend still planned? If not, remove docs and clarify desktop is an authenticated client shell.
- **Resolution evidence:** Product decision; docs updated.

### Q9. Runtime behavior of `StartLogin`/`CancelLogin` in Wails (`DESKTOP-02`)
- **Context:** Source suggests blocking `StartLogin` with cancel via separate RPC; actual Wails dispatch under a long-running call not runtime-tested.
- **Resolution evidence:** Manual Wails test: start login, cancel before timeout, close window mid-login; observe whether UI freezes or cancel fails. Fix by making login async/event-driven if needed.

### Q10. OS credential store support matrix?
- **Context:** Desktop refresh token storage is Windows Credential Manager in current implementation; product may target macOS/Linux.
- **Resolution evidence:** Target platform list; platform-specific credential store implementations/tests.

## 3. Contract, API, and Data Decisions

### Q11. Should OpenAPI be generated from code or kept handwritten with strict CI validation?
- **Context:** `openapi.json` is missing context packs (`OPENAPI-01`) and the shared contract file is stale (`FE-03`).
- **Options:** Generate from route/type metadata; keep handwritten with robust contract tests; adopt OpenAPI-first codegen for frontend Zod types.
- **Resolution evidence:** Contract test passing in CI; documented ownership.

### Q12. What is the canonical personal-account endpoint surface?
- **Context:** Auth router registers `DELETE /auth/account`; OpenAPI lists path `/auth/account`; frontend uses `/profiles/me` and `/profiles/me/address` for account/profile data.
- **Question:** Should `/auth/account` also expose GET/PATCH? Should profile/account endpoints be consolidated/deprecated?
- **Resolution evidence:** API contract review and frontend/API alignment.

### Q13. Are workspace update/archive endpoints intentionally deferred?
- **Context:** Capability constants `workspace.update`/`workspace.archive` exist; router only has list/create/get/members/invites/accept.
- **Resolution evidence:** Product roadmap decision; implement routes + tests or remove unused capabilities.

### Q14. Test database recovery: who authorizes resetting/cleaning `referenzo_test`?
- **Context:** Shared test DB fails P0 validation (`context_nodes=468` vs baseline `447`), blocking backend suites (`TEST-01`). Audit did not reset it.
- **Question:** Can the team drop/recreate the dedicated test database, and should the harness switch to per-run ephemeral schemas/databases?
- **Resolution evidence:** Guarded reset script/command and hermetic harness; confirmation that `referenzo_test` contains no needed data.

### Q15. Migration strategy long-term: GORM AutoMigrate + raw DDL functions vs versioned SQL migrations?
- **Context:** Current migration is hybrid (`database.go`, P0/P7/observatory/context-packs raw DDL); docs stale about Goose.
- **Options:** Versioned SQL migration files with tracking table; or formalize current hybrid with tests/tooling/documentation.
- **Resolution evidence:** Architecture decision + CI migration tests on fresh and existing databases.

## 4. Product Scope Questions

### Q16. Is binary asset storage in scope, and what are requirements?
- **Context:** Asset feature is metadata-only (`storage_key`, filename, MIME, size, SHA256, references). No upload/download/storage service.
- **Questions:** Storage backend, size limits, allowed MIME types, malware scanning, signed URLs vs streaming, retention/deletion semantics, quota.
- **Resolution evidence:** Design doc + implementation + authorization tests.

### Q17. Are billing/plans/entitlements planned? What is the plan matrix?
- **Context:** Billing page is static placeholder with disabled checkout; feature-control registry unwired (`FE-01`, `FE-02`).
- **Questions:** Payment provider, plan tiers, trial/free behavior, entitlement enforcement points, feature gating UX, webhook/refund handling.
- **Resolution evidence:** Product/pricing spec; backend billing domain; server-side entitlement checks.

### Q18. Should feature-control scaffolding be wired or removed?
- **Context:** `features/feature-control` exports `useFeature`/`FeatureUnavailable`/registry but nothing consumes it.
- **Resolution evidence:** Depends on Q17; remove if billing/plans not near-term.

### Q19. What is the disposition of `shared/api-contracts/api.ts` and `apps/web/`?
- **Context:** Stale starter contract unused; `apps/web` is README-only placeholder.
- **Options:** Delete, regenerate from OpenAPI, or adopt as shared package.
- **Resolution evidence:** Repository cleanup decision.

## 5. Runtime Verification Questions (Not Code Decisions)

These are behaviors not verifiable in the read-only audit without running services/DB:

1. **Live auth/email flow:** Does SMTP configuration deliver verification/reset/invite emails correctly? What are token expiry/rate-limit UX outcomes?
2. **Desktop WebView runtime:** Does Wails serve `dist` bridge injection correctly? Does `StartLogin` block/cancel as suspected? Does OS credential store work on target Windows machine?
3. **MCP interoperability:** Do external MCP clients handshake successfully over Streamable HTTP including SSE/streaming POST, `Mcp-Protocol-Version`, session ownership? Are tool/resource schemas acceptable to clients?
4. **Observatory SSE:** Do replay via `Last-Event-ID`, heartbeats, reaper, and rate limiting behave under real browser connections?
5. **Proposal/retrieval/context-pack DB behavior on clean DB:** All DB integration tests were blocked by dirty `referenzo_test`; run on hermetic DB.
6. **Migration/seed run:** Does `cmd/migrate` succeed on a fresh PostgreSQL database? Are seeders idempotent and safe? (Audit intentionally did not run them.)
7. **Production config startup:** Verify production validation rejects weak secrets/cookies/CORS/SMTP config as intended in deployment environment.
8. **Browser E2E:** Full registration → login → workspace → context graph → retrieval UI flows in real browser (not yet automated).
