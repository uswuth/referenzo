# Referenzo — Code & Security Audit

**Target:** `referenzo` monorepo (Go/Fiber v3 backend, React + TypeScript frontend, Wails v3 desktop shell, SQLite/Postgres, geography dataset importer)
**Scope reviewed:** `backend/`, `apps/desktop/`, `apps/frontend/src`, `shared/api-contracts`, `docs/openapi.json`, build/tooling config
**Method:** manual source review of ~8k Go and ~4k TypeScript/React lines (excluding `node_modules` and build output), plus automated checks: `go vet ./...`, `go test ./...`, `gofmt -l`, `pnpm exec tsc -b`, `pnpm audit`, and a local panic-propagation experiment.
**Report status:** findings are from static review and targeted runtime checks; this is not a certified penetration test or a load test.

---

## 1. Executive summary

The codebase is structurally clean for a small application: clean layered architecture, parameterized queries, Argon2id password hashing, opaque session/refresh tokens hashed at rest, refresh-token rotation with reuse detection, CSRF protection for cookie sessions, and server-side tenancy checks with tests for the main authorization paths.

It is **not ready for an internet-facing production deployment as currently configured**. The most important issues are:

1. **Password-reset/verification tokens are returned in HTTP responses whenever `APP_ENV != "production"`**, and there is no email-sending code or dependency at all. In any non-production environment this is a direct account-takeover primitive (call `/auth/forgot-password` with a victim's email and read `reset_token_preview`); in production the reset/verification emails are simply undeliverable.
2. **Password reset revokes sessions best-effort with an ignored error**, so a stolen session can remain valid after the victim rotates their password.
3. **Email verification is not enforced** at login or when accepting a workspace invitation, allowing an unverified account registered with someone else's email to accept that address's invitation and gain workspace membership.
4. **No HTTP server timeouts, request body limit, or panic recovery.** A handler panic terminates the whole process — verified locally with the pinned Fiber v3.8.0.
5. **Security headers, HTTPS assumptions, and production secret validation are missing**; the JWT secret has a hardcoded fallback and `COOKIE_SECURE` can be `false` in production via `.env.example`.
6. **Frontend type safety is weakened by a missing `"strict": true`** in both tsconfigs, and several API/client contracts drift (`profile_image`, partial address updates, uppercase JSON keys).
7. **Dependency audit:** 6 advisories in dev-only tooling (`vite-plus`, `@vitest/browser`, `@vitest/ui`), including 1 critical / 2 high; all patched by `vite-plus >= 1.5.1` and `@vitest/* >= 5.0.5`.

**Risk posture:** 3 High, 18 Medium, 16 Low/Info (37 findings; see register). Fix S-01 through S-04 and S-08 before exposing this to untrusted users or the internet.

---

## 2. Findings register

Severity: **High** = account compromise/data loss/crash of the whole service; **Medium** = significant weakness or operational risk; **Low** = defense-in-depth/hygiene; **Info** = observation.

| ID | Sev | Area | Finding | Location |
|---|---|---|---|---|
| S-01 | High | Security / functional | Reset, verification, and invitation tokens are returned in JSON when `APP_ENV != "production"`; no mailer exists, so production delivery is broken. | `controller_auth.go:39-41,136-139,168-170`; `workspaces/controller_workspaces.go:96-100`; no SMTP/mail dependency found |
| S-02 | High | Security | `ResetPassword` ignores `RevokeAll` error; existing sessions survive a password reset. | `auth/service_auth.go:115` (also `:128,:137`) |
| S-03 | High | Security / authz | Email verification is not enforced at login or invitation acceptance; unverified account can accept an invitation addressed to its email. | `identity/service_identity.go:88-135`; `workspaces/service_workspaces.go:144-178` |
| S-04 | Medium | Security / config | Hardcoded JWT fallback secret; no production minimum-length/entropy validation. | `platform/config/config.go:83` |
| S-05 | Medium | Security | Authentication timing side channel (early return for unknown email) enables email enumeration. | `identity/service_identity.go:90-95` vs `:112` |
| S-06 | Medium | Security | Account lockout counter writes are ignored; lockout is per-account only and can be abused for targeted denial of service; races can lose increments. | `identity/service_identity.go:117-132` |
| S-07 | Medium | Security / scalability | Rate limiting is per-process in-memory, keyed by IP+path, map only swept above 2048 entries, not applied to most routes; proxy IP trust not configured. | `middleware/rate_limit.go:26-56`; `app/container.go:187-192` |
| S-08 | Medium | Security / availability | No server timeouts, request body limit, or panic recovery; handler panic kills the process (verified). | `app/container.go:174-181` |
| S-09 | Medium | Security / deployment | No security headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy, frame-ancestors); plain HTTP listener; `COOKIE_SECURE=false` in `.env.example`; no TLS/proxy contract. | `app/container.go:174-181`; `.env.example:24` |
| S-10 | Low | Info disclosure | `/health` exposes Go version, platform, goroutine count, environment; `/openapi.json` serves a stale spec with unrelated `/users`, `/records`, `/tasks` routes. | `health/service_health.go:30-54`; `docs/openapi.json`; `app/container.go:185-192` |
| S-11 | Low | Privacy | API inspector stores/renders full responses, including `access_token`/`csrf_token`, with no redaction. | `frontend/src/lib/api.ts:177-226`; `features/InspectorPanel.tsx` |
| S-12 | Low | Security / logging | Client-supplied `X-Request-ID` is trusted and echoed/logged without validation (log forging / trace confusion). | `middleware/request_id.go:14-23` |
| S-13 | Low | Security / authz | MCP credentials never expire; any workspace member can create/rotate agent credentials with arbitrary scopes, while revoke/permissions require owner/admin. | `mcp_agents/service_mcp_agents.go:28-107,126-169`; `model_mcp_agents.go:54-63` |
| S-14 | Low | Observability | Audit events are fire-and-forget (`_ = RecordAuthEvent`) and non-auth actions are not audited; audit writes can be silently dropped. | `sessions/service_sessions.go:227` |
| S-15 | Low | Security | Registration returns 409 for existing emails; lockout/status messages reveal account state. | `identity/service_identity.go:34-38,98-100` |
| Q-01 | Medium | Code quality | GORM log-level mapping is wrong: `"debug"` → Info and the default/`"info"` → Silent, so `LOG_LEVEL=info` silently disables SQL logging and `debug` does not enable it. | `platform/database/database.go:90-101` |
| Q-02 | Medium | Code quality / API | `clampLimit` cap (500) differs from per-endpoint fallbacks (250/200/50); a limit of 400 returns 400 rows instead of 250/200/50. LIKE wildcards `%`/`_` are not escaped. | `modules/geography/service_geography.go:26,41,49,64,97-102`; `repository_geography.go:26-73` |
| Q-03 | Medium | Data quality / import | `ReplaceDataset` replaces the whole dataset in one transaction with row-by-row inserts, ignores lat/lng parse errors (stores 0,0), and counts `len(rows)` including skipped rows; no coordinate/phone/timezone/duplicate validation. | `modules/geography/repository_geography.go:89-231` (esp. 194-204, 216-225) |
| Q-04 | Medium | Documentation / API | Served OpenAPI spec is stale and describes nonexistent `/users`, `/records`, `/tasks` endpoints; not generated from routes. | `docs/openapi.json`; `app/container.go:185-192` |
| Q-05 | Medium | Operations / migrations | GORM `AutoMigrate` runs on every boot and in `cmd/migrate`; no versioned migrations, no rollback, unsafe for multiple instances. | `app/container.go:84-87`; `cmd/migrate/main.go:31-36` |
| Q-06 | Medium | Code quality | Several errors are ignored in non-critical but operationally important paths (lockout counter writes, `TouchSession`, audit write, close-on-error paths). | `identity/service_identity.go:123,131`; `sessions/service_sessions.go:193,227` |
| Q-07 | Low | Code quality | `hydrateAgentDTO` silently ignores profile/permission/credential lookup errors, producing partially populated DTOs. | `mcp_agents/service_mcp_agents.go:240-250` |
| Q-08 | Low | Code quality | 5 product Go files are not `gofmt`-clean (alignment only); some duplication (cookie clearing, DTO mapping, repeated env checks). | `gofmt -l`: `geography/model_geography.go`, `mcp_agents/service_mcp_agents.go`, `profiles/service_profiles.go`, `sessions/service_sessions.go`, `workspaces/service_workspaces.go` |
| Q-09 | Medium | API correctness | `UpdateProfileRequest` requires full name/display name (full replace, no partial update); `UpdateAddress` accepts arbitrary country/state/city IDs with no existence/hierarchy check or FKs; username/email uniqueness races return 500 instead of 409. | `profiles/model_profiles.go:38-52`; `profiles/service_profiles.go:99-159`; `profiles/repository_profiles.go:82-101`; `identity/service_identity.go:34-38,105-117` |
| Q-10 | Medium | Testing | Only 3 integration tests (auth/CSRF/rotation/lockout, geography import/lookup, workspace/MCP isolation). No tests for password reset, email change, duplicate registration races, rate limits, or concurrent refresh. | `internal/app/app_test.go` |
| SC-01 | Medium | Scalability / architecture | Default SQLite with `DBMaxOpenConns=1` for single-process use; not suitable for web/multi-instance deployments. `.env.example` defaults to SQLite. | `platform/config/config.go:59-64,79-81`; `platform/database/sqlite_adapter.go:36-49`; `.env.example:9` |
| SC-02 | Medium | Scalability / performance | Authenticated requests perform session lookup + user lookup + a `last_seen_at` write on every request (3 queries, one write). | `sessions/service_sessions.go:182-195`; `middleware/auth.go:29-75` |
| SC-03 | Medium | Scalability / performance | `hydrateAgentDTO` runs 3 queries per agent (N+1) in list/rotate/revoke responses. | `mcp_agents/service_mcp_agents.go:240-250` |
| SC-04 | Medium | Scalability / data growth | `authentication_events`, used/expired refresh tokens, email verifications, reset tokens, and invitations grow without purge/retention. | `sessions/model_sessions.go`; `identity/model_identity.go`; no purge jobs found |
| SC-05 | Low | Scalability / performance | No caching/ETag/compression for hot geography reads; some list endpoints return all rows; bulk import holds a write lock and can block the web app on shared SQLite. | `modules/geography/*`; `cmd/geo-import/main.go:70` |
| SC-06 | Low | Operations | No load/soak testing, no prefork/multi-instance story, no readiness/liveness separation; single process assumption. | `app/app.go:30-38`; `app/container.go` |
| T-01 | Medium | Type safety | `tsconfig.app.json` and `tsconfig.node.json` do not enable `"strict": true` (so `strictNullChecks`, `noImplicitAny`, etc. are off); `skipLibCheck` is true. | `frontend/tsconfig.app.json:2-27`; `frontend/tsconfig.node.json:2-23` |
| T-02 | Low | Type safety / contracts | API contracts are hand-maintained Zod schemas; country keys are uppercase (`ID`, `ISO2`...) because Go structs lack JSON tags — fragile and easy to break silently. | `frontend/src/lib/api.ts:81-92`; Go `geography/model_geography.go:5-14` |
| T-03 | Low | Type safety / contracts | `updateMyProfile` TS type omits `profile_image` (Go accepts it); `updateMyAddress` requires all fields while Go accepts partial; TS `personalAccountSchema` nullability is loosely modeled. | `frontend/src/lib/api.ts:282-295`; `profiles/model_profiles.go:38-52` |
| T-04 | Low | Type safety (Go) | `AppError.Details`/`ErrorPayload.Details` are `any`; validation details are typed but error details are not, so error envelopes are dynamically typed. | `shared/errors.go:20-27`; `shared/response.go:17-22` |
| T-05 | Low | Type safety (Go) | `ImportCountryInput` uses anonymous nested structs and string coordinates parsed with ignored errors; typed `float64`/validated fields would catch bad data earlier. | `geography/model_geography.go:98-123` |
| T-06 | Low | Design / typing | DI container resolves concrete types (`*sessions.SessionService`, etc.) and one service injects a repository interface; reduces substitutability/testability and leaks the DB layer into a service. | `app/container.go:141-172`; `sessions/service_sessions.go:27-32` |

**Totals:** 3 High, 18 Medium, 16 Low/Info = 37 findings.

---

## 3. Detailed findings — highest risk

### S-01 (High) — Tokens returned in responses; no email delivery

**Evidence.** `AuthController.ForgotPassword` returns `reset_token_preview` whenever `!strings.EqualFold(Config.Env, "production")` (`controller_auth.go:131-139`). `Register` returns `verification_token_preview` (`:39-41`), `ChangeEmail` returns `verification_token_preview` (`:168-170`), and the workspace controller returns `invitation_token_preview` (`workspaces/controller_workspaces.go:96-100`). The guard is a single string equality against `"production"`; `staging`, `prod`, `dev`, or a misconfigured value all leak tokens. A repository-wide search found no SMTP/mail sending code or dependency, so in a correctly configured production the reset/verification links are never sent.

**Impact.** In any non-production environment (or with a misnamed production env), anyone who knows a victim's email can request a password reset and receive the raw token in the response → full account takeover. In production, users cannot verify email or recover a password; support becomes the only recovery path and is likely to leak tokens manually.

**Recommendation.**
- Never return raw tokens. Send them only out-of-band (email/OTP) and return a generic `{"accepted": true}`.
- Remove all `*_preview` fields and the dev banner; keep dev convenience behind an explicit, non-production **build flag** that also requires local-only access.
- Replace the `Env != "production"` check with an explicit allowlist of environments that may never leak (`development`, `test`) and fail startup if mail is not configured for any environment that sends mail.
- Add a mail adapter (SMTP/API) with templates, rate limiting, and audit; make the reset token single-use, short-lived, and hashed at rest (current token handling is otherwise correct: 32 random bytes, SHA-256 hash, 1 h expiry, consumed atomically).
- Add a test that asserts no token material appears in any auth response in the production configuration.

**Effort:** S (1–3 days) including mail integration and tests.

---

### S-02 (High) — Password reset does not reliably revoke sessions

**Evidence.** `AuthService.ResetPassword` calls `ConsumePasswordReset` (password changed, token consumed) and then `_ = s.Sessions.RevokeAll(ctx, uid)` (`auth/service_auth.go:109-118`). The error is discarded. `Sessions.RevokeAll` is a separate transaction (`sessions/repository_sessions.go:130-141`). `verifyActiveSession` checks only `RevokedAt`, expiry, and account status — it does not track a password/version version (`sessions/service_sessions.go:182-195`). The same ignored-error pattern exists for `Deactivate`/`DeleteAccount` (`:128,:137`), though there the account status check blocks the session afterwards.

**Impact.** If the bulk revocation fails (DB transient error, deadlock, timeout, partial write), the victim's password is changed but existing session cookies/JWTs remain valid. A attacker holding a stolen session keeps access after the victim resets the password — exactly the scenario revocation is supposed to defeat.

**Recommendation.**
- Revoke sessions **in the same transaction** as the password update, or store `credentials_version`/`password_changed_at` on the user and compare it in session validation; bump it in the password-reset transaction.
- Do not ignore the revocation error: return a 500/partial-failure state, log loudly, and (if the password was already changed) alert operations; consider compensating revocation on retry.
- Add a test: reset password while forcing `RevokeAll` to fail, then assert the old session is rejected (or that the transaction rolls back cleanly).
- Same treatment for account deletion/deactivation where revocation is security-critical.

**Effort:** S (half a day to 1 day, depending on transaction design).

---

### S-03 (High) — Email verification not enforced; invitation acceptance binds to unverified email

**Evidence.** `IdentityService.Authenticate` only checks `user.Status == StatusActive`; it never checks `UserEmail.Verified` (`identity/service_identity.go:88-135`). `WorkspaceService.AcceptInvitation` fetches the primary email and compares it to the invitation email, but does not check `Verified` (`workspaces/service_workspaces.go:154-160`). Registration creates the account `StatusActive` with an unverified email (`Register`, `:50-72`).

**Impact.** An attacker can register `victim@example.com` (without the mailbox), log in, and accept an invitation that was sent to `victim@example.com`, gaining the invited workspace role (potentially admin). Even without invitations, unverified addresses are accepted as valid identities, enabling duplicate/alias accounts and weakening contact-based recovery. The current web UI does not expose workspace invites, but the API does and any client/integration can use it.

**Recommendation.**
- Add email verification to the auth state machine: `StatusPendingVerification` until the primary email is verified; block login (or block all non-read-only actions) until verified, or at minimum block invitation acceptance and workspace membership changes.
- In `AcceptInvitation`, require `primaryEmail.Verified == true`; return 403 otherwise.
- Consider requiring verification before any workspace/agent credential creation, and before password-reset delivery if the address is not verified (or send reset to the verified address only).
- Add tests: unverified login, unverified invitation acceptance, verified acceptance.

**Effort:** S–M (1–3 days; touches auth state, UI badge, and invitation flow).

---

### S-04 (Medium) — Hardcoded JWT fallback and missing production secret validation

**Evidence.** `config.go:83` falls back to `"referenzo-dev-secret-change-in-production-min-32-bytes"` when `JWT_SECRET` is unset. There is no startup check for secret length/entropy, issuer/audience, or `COOKIE_SECURE`/TLS in production.

**Impact.** If `JWT_SECRET` is omitted in production, access tokens are signed with a publicly known value. The current bearer path requires a valid server-side session ID, which limits immediate blast radius, but the design is one refactor (stateless JWT, cached sessions, leaked UUID) away from full forgery. It also allows cross-environment token confusion if issuer/audience match.

**Recommendation.**
- Remove the default; require `JWT_SECRET` (>= 32 random bytes) and fail fast in production. Use a secret manager/KMS, not env files in images.
- Add startup assertions: production requires TLS/reverse proxy, `COOKIE_SECURE=true`, explicit CORS origins, DB credentials, and mail configuration.
- Consider key IDs/`kid` and rotation if you move to multi-language or multiple issuers.

**Effort:** S (hours–1 day).

---

### S-07 (Medium) — Rate limiting is per-process, incomplete, and leaky

**Evidence.** `RateLimit` keeps a map keyed by `c.IP()+":"+c.Path()` with a mutex and only sweeps expired entries when `len(buckets) > 2048` (`middleware/rate_limit.go:26-56`). It is applied only to `/auth/*` routes (`container.go:187-192`); geography, profile, session, workspace, and MCP routes have no limit. Behind a reverse proxy, `c.IP()` is the proxy address unless `TrustProxy`/trusted proxies are configured, so one client can consume the limit for many users or NAT users share a bucket. Memory grows with distinct IP/path combinations (slow leak below 2048).

**Impact.** Unauthenticated and authenticated endpoints can be hammered; brute-force protection depends on a per-process counter that restarts on deploy and multiplies incorrectly across instances. No `Retry-After` headers.

**Recommendation.**
- Use a shared store (Redis) with a token bucket/fixed window, keyed by IP + route + optional account; include a global circuit breaker.
- Apply limits to all unauthenticated routes (especially geography and health) and to login/refresh/reset per account as well as per IP.
- Configure Fiber's trusted proxy setting explicitly (and validate `X-Forwarded-For` only from known proxies); return `Retry-After` and a stable error code.
- Add tests for boundary conditions and a load test.

**Effort:** M (1–3 days with Redis; can start with a middleware-level per-route limit and bounded map).

---

### S-08 (Medium) — No timeouts, body limit, or panic recovery; panic kills the process

**Evidence.** The Fiber app is created with only `AppName` and `ErrorHandler` (`app/container.go:174-181`); no `ReadTimeout`/`WriteTimeout`/`IdleTimeout`, no `RequestBodyLimit`, no `Recover` middleware, and no security headers. A grep found no `recover` middleware registration. **Empirical check:** a standalone Fiber v3.8.0 server with a nil-pointer handler panicked and exited; `curl` returned `000` and the log showed a full goroutine dump. This confirms that one bad handler input (nil dereference, type assertion, index out of range) takes down the entire server.

**Impact.** Remote denial of service (Slowloris/large bodies) and availability risk from a single panic. In a multi-instance deployment, one pod crashing may be tolerable, but a single-process deployment (default SQLite/desktop-like deployment) goes fully down.

**Recommendation.**
- Set server timeouts (e.g., read 15 s, write 30 s, idle 60 s), `RequestBodyLimit` (e.g., 1–2 MB), and a recover middleware that logs with request ID and returns a generic 500.
- Put limits/timeouts at the reverse proxy as well; add connection/header limits.
- Add a test that panics in a handler and asserts the process/servers continues and returns 500 (integration test with a test-only route, or a middleware unit test).
- Add security headers (`secure` middleware) and TLS termination documentation.

**Effort:** S (hours) for the basics; M for comprehensive proxy/TLS/headers.

---

### S-09 (Medium) — Security headers, TLS/cookie posture

**Evidence.** No `secure`/CSP/HSTS/`X-Content-Type-Options`/`Referrer-Policy` middleware. The server listens plain HTTP (`app.Start` → `Fiber.Listen`). `COOKIE_SECURE` defaults to true only when `APP_ENV == "production"`, but `.env.example` sets `COOKIE_SECURE=false`; if a production deployment copies that file, session cookies can be sent over HTTP. Cookies lack the `__Host-` prefix.

**Impact.** MITM/session theft if traffic is not TLS-terminating; missing CSP increases the impact of any XSS (the app has no obvious DOM sinks, but user-controlled profile image URLs and future features raise risk). `SameSite=Lax` and CSRF tokens help, but are not substitutes for transport security.

**Recommendation.**
- Terminate TLS at a trusted proxy/load balancer; enforce HTTPS redirects/HSTS there; document the proxy contract and trusted-proxy settings.
- Add `secure` middleware with a restrictive CSP (start with `default-src 'self'`, allow only required fonts/styles; tune with reports), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`, and HSTS after HTTPS is confirmed.
- Prefer `__Host-session`/`__Host-csrf` cookies (host-only, Secure, Path=/) where feasible; keep the refresh cookie path-scoped.
- Derive `CookieSecure` from the actual TLS/proxy posture or force it in production; remove the `false` example or comment it as dev-only.

**Effort:** S–M (1–2 days including header/CSP tuning).

---

### T-01 (Medium) — TypeScript `strict` is disabled

**Evidence.** `apps/frontend/tsconfig.app.json` and `tsconfig.node.json` do not set `"strict": true`; `strictNullChecks`, `noImplicitAny`, `strictPropertyInitialization`, `strictFunctionTypes`, etc. are therefore off. `skipLibCheck: true` is set. `tsc -b` passes, but that is expected with strict off.

**Impact.** Null/undefined and implicit-any bugs compile; API response shapes can be accessed without narrowing, and refactors can silently introduce runtime errors. The project otherwise has good settings (`noUnusedLocals/Parameters`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `noFallthroughCasesInSwitch`).

**Recommendation.**
- Enable `strict` (start with `strictNullChecks` + `noImplicitAny` and fix in batches), then `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Remove `skipLibCheck` or isolate it to a separate library tsconfig.
- Add `strict` to CI and fail the build; keep `noUnusedLocals/Parameters`.
- Add a `tsc --noEmit`/build gate and a type-level test for shared contracts.

**Effort:** S–M (1–3 days depending on error count; incremental strictNullChecks first).

---

### Q-03 / SC-05 (Medium) — Bulk geography import: lock, memory, and data-quality hazards

**Evidence.** `ReplaceDataset` deletes every geography row and inserts countries/codes/timezones/states/cities in a single transaction, row by row (some city batches of 500) with no staging table, batching across countries, or progress (`repository_geography.go:89-231`). `geo-import` reads the entire JSON with `os.ReadFile` + `json.Unmarshal` and runs with `context.Background()` and no timeout (`cmd/geo-import/main.go:26-35,70`). Lat/Long are strings parsed with ignored errors (`lat, _ := strconv.ParseFloat`), so invalid values become 0,0. `CountryCnt` is `len(rows)`, including rows skipped for missing ISO/name fields. Coordinate ranges, phone code format, timezone identifiers, and duplicates are not validated.

**Impact.** On a shared SQLite database, the import holds the write lock for the whole operation; the web server (SQLite, max 1 connection) will hit `busy_timeout`/lock errors and return 500s, and WAL/disk usage can spike. Large files can exhaust memory. A filtered/partial JSON would wipe the live dataset. Silent 0,0 coordinates and wrong counts corrupt data and reports.

**Recommendation.**
- Import into a staging schema/table, validate all rows (coordinate ranges `-90..90`/`-180..180`, ISO2/ISO3 format, phone codes, known timezones), then atomic swap/rename in a short transaction; batch inserts and stream the JSON.
- Require a full dataset and a version/license; add dry-run, confirmation, and audit; never let a partial file replace production data.
- Use a context timeout/cancellation and run imports against a separate database/file or a maintenance window; report counts of inserted/skipped/invalid rows.
- Add tests for invalid coordinates, skipped rows, atomic rollback on failure, and concurrent access.

**Effort:** M (2–5 days depending on dataset size and swap strategy).

---

## 4. Other findings (short form)

| ID | Recommendation |
|---|---|
| S-05 | For unknown emails, perform a dummy Argon2 verify (or a fixed-cost HMAC/KDF) and return the same 401/body/timing class as a bad password; avoid status-specific messages. Add a test comparing latency distributions. |
| S-06 | Atomic SQL increment/lock for failed attempts; hybrid per-IP + per-account throttling with exponential backoff and CAPTCHA; do not disclose lockout state; alert on distributed lockouts; handle DB write errors. |
| S-10 | Reduce `/health` to `{status, database}` (optionally version) and restrict depth; generate the OpenAPI spec from routes/validators or add a contract test that every route is documented and every documented path exists. Do not serve the full spec publicly in production. |
| S-11 | Redact `access_token`, `refresh`, `csrf_token`, cookies, and authorization headers in the inspector; skip body logging for `/auth/*`; clear logs on logout; keep the inspector dev-only or behind a flag. |
| S-12 | Validate `X-Request-ID` as a bounded token (e.g., UUID or `^[A-Za-z0-9._-]{1,64}$`); otherwise generate a new one. Do not reflect arbitrary client strings into logs/headers. |
| S-13 | Require owner/admin for agent credential creation/rotation (or explicitly allow members with a scope permission model); define an allowlist of scopes; add credential expiry/rotation policy and `last_used_at`; audit every create/rotate/revoke. |
| S-14 | Make auth audit writes transactional or queued with retry; fail closed for security-critical events or alert on loss; add audit events for workspace membership, invitations, MCP credential changes, and profile/address changes. |
| S-15 | Use uniform registration/forgot-password responses and rate limiting; if 409 is kept for UX, document the enumeration trade-off and add CAPTCHA/proof-of-work. Normalize lockout/status messages. |
| Q-01 | Map log levels explicitly: debug→Debug, info→Info, warn→Warn, error→Error; reject unknown values or default to Info with a warning. Add a unit test. |
| Q-02 | Define per-endpoint explicit maxima (e.g., countries 250, states 200, cities 200, postal 50) and clamp to those; reject or clamp out-of-range values consistently; escape `%`/`_` in LIKE or use full-text/trigram indexes. |
| Q-04 | Generate OpenAPI from the router/validators (or add a route↔spec test) and remove stale paths. Serve it only in dev/internal or require auth in production. |
| Q-05 | Adopt versioned migrations (golang-migrate/Atlas/Goose) with up/down, checksums, a separate migrate job, and advisory locks; remove AutoMigrate from the server boot path (or restrict it to tests/dev). |
| Q-06 | Distinguish critical vs best-effort errors: handle/alert security-critical writes; for telemetry/audit, use a retry/outbox and metric on failure. Avoid `_ =` on state changes. |
| Q-07 | Propagate or aggregate errors in `hydrateAgentDTO`; return a clear 500/partial marker rather than silently omitting scopes/credential state. |
| Q-08 | Run `gofmt -l`/`goimports` in CI and format the 5 files; deduplicate cookie-clearing/response building; centralize environment checks. |
| Q-09 | Use PATCH/optional fields for partial profile updates, or explicitly document full-replace semantics; validate country/state/city existence and hierarchy (and add FKs); map unique-constraint violations to 409; make username/email updates transactional. |
| Q-10 | Add integration tests for reset/email-change/duplicate registration/rate limits/concurrent refresh and lockout; run `go test -race`; use typed response decoding in tests. |
| SC-01 | Use PostgreSQL for any multi-instance/web deployment; size pools per instance (e.g., 25 open/5 idle is a start, but keep total ≤ DB limits); keep SQLite for desktop/local with a single writer. Document the deployment matrix. |
| SC-02 | Avoid a write per request: throttle `last_seen_at` (e.g., once per minute) or drop it for read-only requests; combine session+user lookup in one query; consider a short-TTL cache with explicit revocation on password/session changes. |
| SC-03 | Load profiles/permissions/credentials in one query (or batched by agent IDs) instead of 3 queries per agent; add tests for large lists. |
| SC-04 | Add retention/purge jobs (e.g., 90–180 days for auth events, immediate purge of used/expired tokens/verifications/invitations) with indexes; archive if needed; monitor table growth. |
| SC-05 | Add TTL caching/ETag for geography reads, compression, pagination where appropriate, and a read-only replica/cache for hot datasets; measure before adding complexity. |
| SC-06 | Add load/soak tests, readiness/liveness probes, and a documented scaling model (prefork or multiple instances + shared DB + Redis rate limit); avoid single-process assumptions in the deployment docs. |
| T-02 | Add JSON tags to Go models and generate TS types from OpenAPI/contracts; add a contract test that validates real responses against the Zod schemas (currently a mismatch would surface only as a runtime CONTRACT_ERROR). |
| T-03 | Align TS payloads with Go request types (include `profile_image`, allow partial address or define full-replace), and model nullable/omitted fields precisely; consider generated types. |
| T-04 | Define typed error detail unions (validation vs conflict vs not-found) instead of `any`; keep `details` optional and schema-validated. |
| T-05 | Replace anonymous nested structs with named, typed DTOs (`*float64` or validated `string` with a parser), and reject malformed coordinates instead of silently storing 0,0. |
| T-06 | Register interfaces as beans and resolve interfaces in `container.go`; move user-status/credential lookups behind a port/service interface rather than injecting a repository into a service. |

---

## 5. Positive observations

- **Password storage:** Argon2id with per-password random salt, 64 MiB / t=3 / p=2, constant-time verification, and encoded parameters (`shared/crypto.go`).
- **Token handling:** 256-bit opaque session/refresh tokens, SHA-256 hashes at rest, refresh rotation with reuse detection that revokes the family and session; old access JWTs are rejected after reuse because the session is revoked (covered by `app_test.go`).
- **CSRF:** cookie-based state changes require `X-CSRF-Token` compared in constant time; bearer tokens skip CSRF by design; test confirms 403 without the header.
- **Authorization:** workspace membership checks are server-side; tests cover outsider access (403) and MCP rotation/revoke behavior.
- **SQL:** reviewed repositories use GORM placeholders; no string-interpolated SQL or `os/exec`/`unsafe` in production code was found.
- **Error handling:** generic 500 responses, internal details logged with request ID, structured JSON logs in production, request IDs propagated.
- **Frontend:** no `dangerouslySetInnerHTML`/`eval`, no tokens in `localStorage`, HttpOnly cookies for session/refresh, CSRF header injection, Zod validation at the API boundary, and a clean responsive UI.
- **Tooling:** `go vet ./...`, `go test ./...`, and `tsc -b` pass; `pnpm lint` reports no diagnostics.

---

## 6. Remediation roadmap

### P0 — before any internet-facing or multi-user deployment
1. **S-01:** remove token previews from all responses; implement real email delivery; replace the `!= "production"` guard with an explicit safe/non-safe policy; add a regression test that production responses contain no tokens.
2. **S-02:** transactional password reset/session revocation or credential-version check; stop ignoring revocation errors; add a failure-injection test.
3. **S-03:** enforce verified email for login-sensitive actions and invitation acceptance; add pending-verification state.
4. **S-04:** remove JWT default, enforce strong secrets, add production startup validation (TLS/cookies/CORS/mail).
5. **S-08:** add timeouts, body limit, recover middleware, and a regression test; keep the reverse proxy limits.
6. **S-09:** add security headers/CSP, TLS/HSTS, fix `COOKIE_SECURE`, document the proxy contract.
7. **Dependencies:** upgrade `vite-plus` to `>=1.5.1` and `@vitest/browser`/`@vitest/ui` to `>=5.0.5`; never expose dev servers; pin/lockfile review.

### P1 — next 30 days
8. **S-05/S-06/S-07:** timing-safe auth, hybrid lockout, shared Redis rate limiting with global/per-route limits, trusted proxy config, `Retry-After`.
9. **S-10…S-15:** trim health/OpenAPI exposure, redact inspector logs, validate request IDs, fix MCP credential/scope authorization, harden audit writes, reduce enumeration.
10. **Q-01…Q-09:** fix log-level mapping, pagination/clamp consistency, import validation/counts/transactions, generate OpenAPI, replace AutoMigrate with versioned migrations, handle ignored errors, format code, align API semantics, add tests (`-race`).
11. **SC-01…SC-04:** PostgreSQL for web/multi-instance, reduce per-request writes/queries, fix N+1, add retention/purge.
12. **T-01…T-03:** enable TS strict incrementally, generate/validate contracts, align payload types.

### P2 — backlog / hardening
13. **SC-05/SC-06/T-04…T-06:** caching/ETag/compression, load testing, readiness/liveness, typed error details, typed import DTOs, interface-based DI.
14. Add security headers/CSP reporting, dependency scanning in CI (`govulncheck`, `pnpm audit --audit-level high`), secret scanning, and pre-commit hooks (`gofmt`, `tsc`, lint).
15. Add a threat model/security checklist for the workspace/MCP feature set, especially member→agent credential capabilities and invitation lifecycle.

**Acceptance criteria for P0:** production deployment has no token material in responses; password reset invalidates all old sessions (tested with failure injection); unverified emails cannot accept invitations or access restricted actions; startup fails without a strong JWT secret and required production settings; a handler panic no longer crashes the process; security headers are present; dependency audit is clean for production runtime (dev advisories tracked/updated).

---

## 7. Verification performed and results

| Check | Command | Result |
|---|---|---|
| Go vet | `go vet ./...` (backend) | Pass |
| Go tests | `go test ./...` (backend) | Pass — 3 test functions in `internal/app/app_test.go` (auth/CSRF/refresh reuse/lockout; geography import/lookup; workspace isolation/MCP rotate/revoke) |
| Formatting | `gofmt -l` | 5 product files unformatted (alignment only): `geography/model_geography.go`, `mcp_agents/service_mcp_agents.go`, `profiles/service_profiles.go`, `sessions/service_sessions.go`, `workspaces/service_workspaces.go` (plus non-product `.agents/skills` assets) |
| TS typecheck | `pnpm exec tsc -b` (frontend) | Pass (TS 7.0.2; strict off) |
| Frontend lint | `pnpm lint` (`vp lint`) | No diagnostics reported |
| Dependency audit | `pnpm audit` | 6 advisories: 1 critical, 2 high, 3 moderate — all dev-only (`vite-plus`, `@vitest/browser`, `@vitest/ui`); patched by `vite-plus >= 1.5.1`, `@vitest/* >= 5.0.5` |
| Panic propagation | Standalone Fiber v3.8.0 server + nil-pointer handler + `curl` | Process panicked/exited; `curl` returned `000`; confirms no built-in panic recovery in this configuration |
| Static searches | grep for SMTP/mail send, `os/exec`, `unsafe`, `panic(`, `dangerouslySetInnerHTML`, `eval(`, token storage in `localStorage`, hardcoded `http://127.0.0.1:8080` in frontend | No mail sender; no exec/unsafe/panic in production Go; no dangerous DOM sinks/token storage/hardcoded backend URL in frontend source |

**Not performed (limitations):** `govulncheck` (not installed) for Go dependencies; load/soak testing; browser E2E; full manual penetration testing of every endpoint; review of generated `dist/` binaries; third-party license/supply-chain review beyond `pnpm audit`; database constraint/locking analysis under production-like concurrency.

---

## 8. Appendix — key file map

- Backend entrypoint/composition: `backend/cmd/server/main.go`, `backend/internal/app/app.go`, `backend/internal/app/container.go`
- Auth/session core: `backend/internal/modules/auth/*`, `backend/internal/modules/identity/*`, `backend/internal/modules/sessions/*`, `backend/internal/middleware/auth.go`, `backend/internal/shared/jwt.go`, `crypto.go`
- Workspaces/MCP authorization: `backend/internal/modules/workspaces/*`, `backend/internal/modules/mcp_agents/*`
- Geography: `backend/internal/modules/geography/*`, `backend/cmd/geo-import/main.go`
- Platform/config/DB: `backend/internal/platform/config/config.go`, `platform/database/*`, `backend/internal/shared/response.go`, `errors.go`
- Frontend: `apps/frontend/src/lib/api.ts`, `App.tsx`, `features/auth/AuthPage.tsx`, `features/profiles/ProfilePage.tsx`, `features/sessions/SessionsPage.tsx`, `store/useInspectorStore.ts`, `tsconfig.app.json`
- Contracts/docs: `shared/api-contracts/api.ts`, `backend/docs/openapi.json`, `Taskfile.yml`
- Tests: `backend/internal/app/app_test.go`

**Note on line numbers:** references are to the working tree at review time; line numbers may shift after edits. Findings are tied to code patterns/functions so they remain actionable after refactoring.
