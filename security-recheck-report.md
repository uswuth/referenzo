# Referenzo — Security & Data-Transmission Re-Check

**Date:** 2026-12-21  
**Scope:** Current working tree — backend (`backend/`, Go/Fiber), frontend (`apps/frontend/`, React/Vite), shared contracts (`shared/api-contracts/`).  
**Type:** Focused re-check of data transmission, sanitization, and frontend/backend validation, with a full findings list.  
**Companion:** Broader original audit is in `report.md`.

> **Compliance / no-write statement:** I did not edit any application source code and did not write to the project database (`backend/data/referenzo.db`; mtime unchanged at 18:18:20). Live probes ran against isolated throwaway SQLite databases under the Hermes scratch directory, with temporary servers; those servers and temp databases were stopped and deleted. The only files added are reports: `report.md` (from the earlier request) and this file. If you want the reports removed, say so; they contain no code changes.

---

## 1. Executive summary

The authentication/session and transport baseline is largely in place and was verified at runtime:

- HttpOnly session/refresh cookies, Secure/SameSite configuration, refresh-token rotation with reuse detection, email-verification gate at login, Argon2id password hashing, session revocation on password reset/deactivation, security headers, 2 MB body limit, read/write/idle timeouts, panic recovery, validated request IDs, and production config validation.
- `go test ./...`, `go vet ./...`, `go build`, `gofmt -l`, and `pnpm exec tsc -b` pass. Current `pnpm audit --audit-level high` reports no known vulnerabilities.
- Live probes confirmed the intended behavior for register/login, refresh rotation/reuse, unverified-email blocking, oversized-body rejection (413), CSRF rejection for cookie requests, and rate-limit/lockout responses.

The re-check also found **unresolved issues**, including three that matter before an internet-facing deployment:

1. **Access tokens are still returned in login/refresh JSON bodies** (H-01, High) — the HttpOnly cookie design is undermined for the access token, and the frontend schema still requires it.
2. **Profile/address PUT clears omitted optional fields** (H-02, Medium) — confirmed at runtime; the frontend never sends `profile_image`, so a normal profile edit can wipe the avatar, and blank optional username/phone are cleared rather than preserved.
3. **Account lockout enables targeted denial of service and account enumeration** (H-03, High) — confirmed: 5 wrong passwords → 429, correct password still blocked, and a nonexistent account never returns 429, which distinguishes existing accounts.

Additional medium findings: form-encoded login/register is accepted (login CSRF/registration spam, H-04), `profile_image` accepts `javascript:`/`data:`/`file:`/`ftp:` URLs (H-05), rate limiting is per-process and proxy-trust configuration is dangerous if misconfigured (H-06), and mail failures can orphan accounts / leak existence under mail outage (H-07). Lower-severity items cover inspector redaction gaps (H-08), missing `Cache-Control`/document CSP/HSTS coverage (H-09), type/contract drift (H-10), bulk-import memory (H-11), and health disclosure (H-12).

**Bottom line:** do not expose this build publicly until H-01 and H-03 are fixed and H-02/H-04/H-05 are addressed; the rest should be in the same release or a fast follow-up.

### Findings at a glance

| ID | Severity | Area | Finding | Evidence |
|---|---|---|---|---|
| H-01 | High | Auth/session | `access_token`/`csrf_token` still returned in login/refresh JSON alongside HttpOnly cookies | Runtime 200 body; `controller_auth.go:50-55,71-76`; `api.ts:39-44` |
| H-02 | Medium | Profile/address | PUT clears omitted optional fields (username, phone, profile_image; address fields) | Runtime full→partial GET; `service_profiles.go:128-132,144-162`; `api.ts:310-323` |
| H-03 | High | Auth/availability | Hard account lockout enables targeted DoS and account enumeration via 429 vs 401 | Runtime 5×401/6th 429/correct 429; `service_identity.go:113-128` |
| H-04 | Medium | API contract/CSRF | Form-encoded login/register accepted with Go field names; no CSRF on those routes | Runtime form register 201/form login 200; `controller_auth.go` binder |
| H-05 | Medium | Validation/sanitization | `profile_image` accepts `javascript:`, `data:`, `file:`, `ftp:` | Runtime 200 for all; `model_profiles.go:43` |
| H-06 | Medium | Rate limiting/scalability | Per-process in-memory limiter; proxy trust must be narrowly configured; empty list ignores XFF, broad list is risky | Code + proxy matrix (127.0.0.1 / 127.0.0.1 / 203.0.113.9) |
| H-07 | Low | Mail/account lifecycle | SMTP failure after account/profile creation orphans an unverified account; forgot-password 500 vs 200 under mail failure | Code: `service_auth.go:36-53,100-112`; no resend route |
| H-08 | Low | Logging/redaction | Inspector logs unredacted `rawBody` on contract error; redaction key list incomplete | `api.ts:163-189,206-215`; `InspectorPanel.tsx:49-51` |
| H-09 | Low | Headers/caching/CSP | No `Cache-Control: no-store`; CSP only on API responses, not the HTML document; HSTS only with Secure cookies | Probe headers; `security.go:13-25`; `index.html:1-13` |
| H-10 | Low | Type/contract drift | Frontend update types differ from server DTOs (optional vs required, missing `profile_image`) | `api.ts:310-323`, `model_profiles.go:38-52`; tsc passes |
| H-11 | Info | Bulk import/scalability | Geo importer reads the whole JSON into memory (2-minute timeout); stream/batch for large datasets | `cmd/geo-import/main.go:27-37,70` |
| H-12 | Info | Health disclosure | `/health` exposes version/platform/goroutines/uptime; consider minimal liveness/readiness | Health service/review |

**Severity key:** High = act before public exposure / likely meaningful security impact; Medium = real functional, CSRF, DoS, or validation risk; Low = defense-in-depth/data-handling; Info = operational/observability.

---

## 2. Status of the original audit’s high findings

| Original | Original finding | Re-check status |
|---|---|---|
| S-01 | Tokens returned in responses | **Not fixed** — H-01: login/refresh still return `access_token` and `csrf_token`; frontend schema requires them |
| S-02 | Password reset does not revoke sessions | **Fixed** — `ResetPassword` calls `Sessions.RevokeAll` (`service_auth.go:114-124`) |
| S-03 | Email verification not enforced | **Fixed** — unverified login returns 403; verified login 200 (`service_identity.go:136-138`) |
| S-04 | Hardcoded JWT fallback / missing prod validation | **Fixed** — `config.Validate` requires a ≥32-char non-placeholder secret, `CookieSecure`, explicit CORS, and SMTP outside dev/test; dev/test gets an ephemeral secret; container calls `Validate` (`container.go:70`, `config.go:61-89`) |
| S-05 | Rate limiting per-process/incomplete/leaky | **Partial** — 429/`Retry-After` and a bounded 4096-bucket map exist, but the limiter is per-process and proxy trust needs configuration; H-06 |
| S-08 | No timeouts/body limit/panic recovery | **Fixed** — Fiber 15s/30s/60s timeouts, 2 MB body limit, `Recover`, security headers (`container.go:191-211`, `security.go`); 3 MB probe → 413 |
| S-09 | Security headers/TLS/cookie posture | **Partial** — headers/cookies/prod validation are in place; missing `Cache-Control: no-store`, document CSP, and HSTS in dev; H-09 |
| T-01 | TS `strict` disabled | **Fixed** — `strict: true` in `tsconfig.app.json` and `tsconfig.node.json`; `tsc -b` passes |
| Q-03 / SC-05 | Bulk import scalability/memory | **Partial** — 2-minute context exists, but the file is read fully into memory; stream/batch recommendation; H-11 |

Other original findings (MCP credentials/workspaces/health details, etc.) were not re-audited in this focused pass; `report.md` remains the broader record.

---

## 3. Detailed findings

### H-01 — Access token still returned in login/refresh JSON (High)

**Where:** `backend/internal/modules/auth/controller_auth.go:50-55` and `:71-76` build `AuthResponse` with `AccessToken` and `CSRFToken`; `model_auth.go:37-42` defines those JSON fields; `apps/frontend/src/lib/api.ts:39-44` requires them in `authResponseSchema`.

**Evidence:** `POST /auth/login` returned 200 with a body containing `user_id`, `session_id`, `access_token` (JWT), and `csrf_token`, plus `Set-Cookie` for `rfz_session`, `rfz_refresh`, and `rfz_csrf`. Form login returned the same shape. The access token is a 15-minute JWT; the refresh token is in the HttpOnly cookie. The CSRF token in the body is redundant with the readable `rfz_csrf` cookie.

**Impact:** The access token is readable by any script running in the origin (XSS), browser extensions, devtools, and any proxy/log that captures response bodies. This defeats the “HttpOnly cookie only” property for the access token and expands the XSS impact window. The refresh token remains HttpOnly and rotated, which is the stronger control. The current UI uses cookies and appears not to persist the access token, but the schema and response still carry it.

**Recommendation:** Remove `AccessToken`/`CSRFToken` from `AuthResponse` and the login/refresh responses, and update `authResponseSchema` to require only `user_id`/`session_id` (or the minimal data the client needs). Add a contract test asserting the login/refresh response has no token fields. If a non-browser client genuinely needs a Bearer access token, return it deliberately, document the exposure, keep it out of logs, and do not use it as a substitute for the HttpOnly refresh flow. Coordinate the backend/frontend change; the current frontend schema would fail if only the backend changed. Existing clients that persisted tokens should re-login; the access TTL is 15 minutes.

**Test:** Login/refresh response schema has no token keys; frontend login works with cookies only; contract test fails if tokens reappear.

---

### H-02 — Profile/address PUT clears omitted optional fields (Medium)

**Where:** `backend/internal/modules/profiles/service_profiles.go:128-132` assigns `prof.Username = req.Username` (nil → NULL), `prof.PhoneNumber = phone` (`""` when omitted), and `prof.ProfileImage = strings.TrimSpace(req.ProfileImage)` (`""` when omitted). `UpdateAddress` (:144-162) builds a new `UserAddress` from all request fields, so omitted/empty values clear the rest. DTOs: `model_profiles.go:38-52`. Frontend: `apps/frontend/src/lib/api.ts:310-323` and `ProfilePage.tsx:57-87`.

**Evidence:** After setting `username=audituser7`, `phone_number=+14155550123`, and `profile_image=https://cdn.example.com/a.png`, a PUT containing only `full_name` and `display_name` returned 200; the subsequent GET had no `username`, `phone_number`, or `profile_image` (all cleared). A PUT to `/profiles/me/address` with only `postal_code=99999` returned 200; the GET showed empty `country_id`, `state_id`, `city_id`, and `street_line`. The frontend `updateMyProfile` omits `username`/`phone_number` when blank and does not send `profile_image` at all; the profile page has no profile-image field. Thus a normal profile edit can wipe the avatar, and clearing an optional field clears it (with no “unchanged vs clear” distinction).

**Impact:** Data loss/integrity, not confidentiality. The profile image is a user asset; username/phone can be wiped by an edit that intended to leave them unchanged. API clients can wipe the address with an empty/partial body. The UI does not currently expose profile-image editing, but the backend accepts and clears it.

**Recommendation:** Choose an explicit contract: (a) `PATCH /profiles/me` and `/profiles/me/address` with merge semantics where omitted = unchanged and explicit `null`/`""` = clear, or (b) keep PUT but require all fields and make the frontend send every current value (including `profile_image`) so “clear” is deliberate. Add nullable/pointer fields or a clear-flag if the API must distinguish absent vs empty. Update the frontend to send all current optional values or use PATCH; add regression tests for partial update, omitted optional fields, and explicit clears. Document the semantics and version the API if external clients exist.

**Test:** PUT with omitted optional fields preserves them; explicit null/empty clears only those fields; address partial preserves other fields; UI edit preserves the avatar.

---

### H-03 — Hard account lockout enables DoS and account enumeration (High)

**Where:** `backend/internal/modules/identity/service_identity.go:113-128` checks `cred.LockedUntil` **before** verifying the password and returns 429; a failed password increments/locks via `IncrementFailedAttempt`. Config: `backend/internal/platform/config/config.go:158-160` (5 attempts, 15 minutes). Routes: `backend/internal/modules/auth/router_auth.go:8-13`.

**Evidence:** Six failed logins for an existing account: attempts 1–5 → 401 “Invalid email or password”; attempt 6 → 429 “Too many failed login attempts; please try again later”; the correct password while locked → 429. A nonexistent account never reaches the lock logic (dummy hash + 401), so after five wrong attempts an attacker can distinguish an existing account (429 on the next attempt) from a nonexistent one (all 401). The per-IP rate limit (20/min) does not prevent an attacker from using multiple sources or enough attempts, and the lockout is per account.

**Impact:** Targeted denial of service for any known account (15 minutes per lock), and account enumeration without knowing the password. This is High for availability/identity disclosure in a user-facing product.

**Recommendation:** Replace the hard lock with progressive throttling/soft lock: exponential backoff or increasing delays after failures, CAPTCHA after a threshold, per-IP + per-account scoring, and a generic response that does not distinguish locked existing accounts from nonexistent ones (or apply the same throttling/429 behavior to nonexistent accounts using a fake counter). Notify the user and provide an unlock/recovery path; avoid permanently blocking the legitimate user. Keep the per-IP rate limit, but add a shared store so replicas cooperate. Test that correct credentials are not hard-blocked for the full window and that the 429/401 behavior does not leak existence.

**Test:** Correct password during backoff eventually succeeds (or CAPTCHA bypasses); nonexistent vs existing responses are indistinguishable after the threshold; no targeted 15-minute hard lock; load/parallel attempts handled.

---

### H-04 — Form-encoded login/register accepted (Medium)

**Where:** Controllers use `shared.BindAndValidate`/Fiber binding (`controller_auth.go:21-56`); Fiber binds form fields to Go field names. There is no content-type restriction or CSRF token on `/auth/login` and `/auth/register` (`router_auth.go:8-9`).

**Evidence:** `POST /auth/register` with `Content-Type: application/x-www-form-urlencoded` and `FullName=Form+User&DisplayName=Form&Email=formuser2@example.com&Password=...` returned 201. `POST /auth/login` with `Email=...&Password=...` returned 200 and set cookies. A snake_case form field (`full_name`) returned 422 because the binder maps Go names (`FullName`), not JSON tags — an additional contract inconsistency. The shipped frontend sends JSON, so the UI is unaffected, but a cross-site HTML form can submit the login/register forms.

**Impact:** Login CSRF: an attacker page can auto-submit a form with the attacker’s credentials and log the victim into the attacker’s account; the response sets the session/refresh/CSRF cookies. Registration CSRF/spam from a victim’s IP is also possible. This is Medium; the JSON-only shipped client reduces the practical exposure, but the API surface is ambiguous.

**Recommendation:** Reject non-JSON content types on `/auth/login`, `/auth/register`, and ideally all state-changing API routes with `415 Unsupported Media Type`; keep the frontend JSON. If form support is a product requirement, put it on a separate endpoint with a CSRF token/header and explicit field mapping, and document it. Add tests for JSON-only enforcement and the field-name contract. Do not rely on SameSite to prevent login CSRF.

**Test:** Form POST → 415 (or a CSRF-protected form endpoint); JSON login/register still 200/201; cross-site form cannot establish a session.

---

### H-05 — `profile_image` accepts non-HTTP(S) schemes (Medium)

**Where:** `backend/internal/modules/profiles/model_profiles.go:43` tags `ProfileImage` with `omitempty,url,max=512`; `service_profiles.go:132` stores it. The go-playground `url` validator accepts schemes such as `javascript:`, `data:`, `file:`, and `ftp:`.

**Evidence:** PUTs with `profile_image` values `javascript:alert(1)`, `data:image/svg+xml;base64,PHN2Zy8+`, `file:///C:/Windows/win.ini`, and `ftp://example.com/a.png` all returned 200 and stored/returned the value. The frontend has no profile-image field and the `updateMyProfile` type omits `profile_image`, but the API accepts it; if the value is ever rendered in an anchor/iframe/inline context or imported, it can enable XSS/phishing/file/ftp behavior; even as an image URL it is a validation gap.

**Recommendation:** Add a server-side URL allowlist: parse the URL and require `http` or `https` (optionally `data:image/png|jpeg|webp` with strict parsing if data URIs are a product requirement). Mirror the rule in the frontend Zod schema if the field is exposed. Sanitize/serve user images from a controlled origin with safe content types and size limits; never trust the URL scheme for rendering. Add tests for each rejected scheme and an allowed HTTPS URL.

**Test:** `javascript:`/`data:`/`file:`/`ftp:` → 422; `https://` → 200; frontend rejects if exposed.

---

### H-06 — Per-process rate limiting and proxy-trust configuration (Medium)

**Where:** `backend/internal/middleware/rate_limit.go:14-74` — per-process `map[string]*rateBucket`, keyed by `c.IP()+":"+c.Path()`, capped at 4096 buckets, with lazy cleanup. Limits: auth 20/min and public 120/min (`container.go:216-217`). Config: `config.go:133-134` (`TRUST_PROXY`, `TRUSTED_PROXIES`) and `:158-160` (lockout/rate limits). `c.IP()` respects Fiber’s proxy trust settings.

**Evidence / proxy matrix:** With `TRUST_PROXY=false`, a login with `X-Forwarded-For: 203.0.113.9` recorded the session IP as `127.0.0.1` (header ignored). With `TRUST_PROXY=true` and an empty `TRUSTED_PROXIES`, the header was also ignored (`127.0.0.1`). With `TRUST_PROXY=true` and `TRUSTED_PROXIES=127.0.0.1/32`, the header was honored (`203.0.113.9`). Behind a reverse proxy, the empty-list case means every client appears as the proxy IP: rate-limit buckets are shared and logs/auditing show the proxy, not the client. A broad trust list (e.g., `0.0.0.0/0`) would allow a direct client to spoof `X-Forwarded-For` and rotate IPs; the config does not explicitly forbid it. Behind N replicas, the per-process limiter allows roughly N× the configured per-instance limit.

**Impact:** Scalability/observability risk and a potential rate-limit bypass if the proxy trust is misconfigured broadly; the account lockout is per account, so the DoS/enumeration in H-03 persists across IPs. The limiter is bounded (memory-safe) but not distributed.

**Recommendation:** Use a shared rate-limiter store (Redis) or edge/LB rate limiting for multi-instance deployments; key by IP + route/account as appropriate. When `TRUST_PROXY=true`, require `TRUSTED_PROXIES` to be the actual proxy CIDRs (narrow, no `0.0.0.0/0`/`::/0`), validate them in `config.Validate`, and document the direct-exposure case (`TRUST_PROXY=false`). Add metrics for 429s, lockouts, and proxy-IP distribution. Test with the proxy matrix and multiple replicas.

**Test:** Limit is enforced per client behind the configured proxy; no shared bucket across distinct clients; broad CIDR rejected; multi-replica limits hold; spoofed XFF from a direct non-trusted peer is ignored.

---

### H-07 — Mail failure can orphan accounts / leak existence (Low)

**Where:** `backend/internal/modules/auth/service_auth.go:36-53` (register creates user/profile, then sends the verification email; a send failure returns 500 but leaves the pending account/profile), `:100-112` (forgot-password returns 500 when the mail send fails for an existing account; nonexistent returns nil/200), `:126-134` (email change send failure → 500). `backend/internal/modules/identity/service_identity.go:180-208` only issues resets for verified active accounts and returns nil for nonexistent/unverified/inactive. There is no resend-verification route (`router_auth.go` has register/login/refresh/verify/forgot/reset/logout/logout-all/change-email/deactivate/delete).

**Evidence:** Code path; the probe used a working in-memory/dev mailer, so the failure path was not forced. The registration response is 201 only after the mail send succeeds; if SMTP is temporarily down, the client sees 500 but the account exists and is unverified, with no resend UI/route.

**Impact:** Stuck accounts and support load during mail outages; under a mail failure, forgot-password 500 vs 200 can disclose a verified active account versus a nonexistent one (normal operation returns 200 for both). Low-to-medium depending on mail reliability.

**Recommendation:** Use an async outbox/queue with retries and idempotency; add a resend-verification endpoint/UI; return a generic accepted response for forgot-password even if the mail send fails (log/monitor the failure), or queue the mail and return 202; clean up orphaned pending accounts after a timeout; alert on mail failures and bounce/complaint rates. Test mail failure at each step.

**Test:** SMTP failure leaves a clear retry/resend path; forgot-password response is generic regardless of mail success; no account exists without a usable verification path.

---

### H-08 — Inspector raw-body logging/redaction gaps (Low)

**Where:** `apps/frontend/src/lib/api.ts:163-189` (`SENSITIVE_KEYS` exact match), `:206-215` (contract-error path logs `rawBody` unredacted), `:240-253` (error path redacts); `InspectorPanel.tsx:49-51` pretty-prints the payload; `useInspectorStore.ts` caps logs at 25 in memory.

**Evidence:** Success and ordinary error payloads are redacted for known keys, but the contract-error branch logs `rawBody` without the redactor. The key list is exact-match and misses camelCase/suffix variants (`verification_token_preview`, `authorization`, `cookie`, `api_key`, `client_secret`, `id_token`, `session`, `credentials`) and headers are not redacted. The login/refresh token in the body (H-01) would be redacted on success, but a contract failure could log the raw body including tokens.

**Recommendation:** Redact recursively by key substring and normalized camelCase, include all token/secret/authorization/cookie/session fields, redact headers and raw bodies, clear logs on logout, avoid storing raw bodies by default, and keep the 25-entry cap/test. Add a unit test with a fake contract error containing a token.

**Test:** Contract-error fixture with `access_token`/`verification_token_preview`/camelCase keys is redacted; logs clear on logout; no raw tokens in persisted/dev logs.

---

### H-09 — Missing `Cache-Control`, document CSP, and HSTS coverage (Low)

**Where:** `backend/internal/middleware/security.go:13-25` sets XCTO, XFO, Referrer-Policy, CSP (`default-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`), Permissions-Policy, and HSTS only when `enableHSTS` (CookieSecure). `container.go:191-211` wires it. `apps/frontend/index.html:1-13` has no CSP meta/header. Probe responses showed the security headers but no `Cache-Control` on register/login/profile responses.

**Evidence:** Runtime headers included XCTO/XFO/Referrer-Policy/CSP/Permissions-Policy and `Vary: Origin`; `Cache-Control` was absent. The API CSP does not include `object-src 'none'` or explicit script/style directives. HSTS was absent in the dev probe (`COOKIE_SECURE=false`); production requires `CookieSecure=true` via `config.Validate`, so HSTS would be enabled for API responses in prod, but the HTML document/edge still needs its own policy.

**Impact:** Browser/proxy caching of auth/personal responses, weaker XSS/clickjacking/defense-in-depth for the document, and inconsistent HSTS coverage. Low-to-moderate depending on caching/proxy setup.

**Recommendation:** Add `Cache-Control: no-store` (and `Pragma: no-cache` if needed) on auth/profile/session responses; set a document CSP at the web host/Wails with `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, explicit script/style policies (nonces/hashes as appropriate), and `upgrade-insecure-requests`; add `object-src 'none'` to the API CSP; enforce HSTS at the edge/document origin and HTTPS redirects. Terminate TLS at the proxy (the app itself is HTTP); ensure `COOKIE_SECURE=true` and a trusted proxy CIDR in production. Test both document and API responses, including a cached-response check.

**Test:** No-store on auth/personal; document CSP present; HSTS on HTTPS; 413/timeouts/recover still pass.

---

### H-10 — Type/contract drift (Low)

**Where:** `apps/frontend/src/lib/api.ts:310-323` (`updateMyProfile` type omits `profile_image`; `updateMyAddress` payload fields are optional while `addressSchema` requires all), `model_profiles.go:38-52` (server DTO), `ProfilePage.tsx:13-26,57-87`. `tsconfig.app.json`/`tsconfig.node.json` have `strict: true`; `tsc -b` passes.

**Evidence:** The frontend types permit partial address objects, but the runtime schema requires all five strings; the profile update type omits `profile_image` while the backend accepts and clears it (H-02); the auth schema includes tokens (H-01). These are drift risks that cause contract errors or missed fields, not current type errors.

**Recommendation:** Make the frontend types mirror the server DTOs (including nullability/optional vs required), share or generate types from the OpenAPI/contracts, add contract tests, and update them with H-01/H-02. If partial updates are introduced, define the request types to match.

**Test:** Type/contract tests for update payloads; no optional/required mismatch; schema and DTO parity.

---

### H-11 — Geo importer reads the whole file into memory (Info)

**Where:** `backend/cmd/geo-import/main.go:27-37` (`os.ReadFile` + `json.Unmarshal` into `[]ImportCountryInput`) and `:70` (2-minute context timeout) before `ReplaceDataset`.

**Evidence:** Code. The 2-minute timeout is present (unlike the earlier “no timeout” note), but the dataset is fully buffered and parsed in memory; large datasets can spike memory/runtime and the 2-minute cap may be too short.

**Recommendation:** Stream/process in batches, use chunked upserts/a transaction with progress, configurable timeout, validation/quotas, and a dry-run mode. This is an operational/scalability item, not an authentication vulnerability.

**Test:** Large dataset import memory/time, restart/resume, partial-failure rollback.

---

### H-12 — Health endpoint disclosure (Info)

**Where:** The health module returns app name/version/environment/database/Go version/platform/goroutines/uptime (per the current/prior review). It is unauthenticated.

**Evidence:** `/api/v1/health` returned 200 in probes; the detailed payload was not exhaustively re-printed in this pass.

**Recommendation:** Split liveness (process up) from readiness (dependencies) and restrict detailed build/platform/goroutine data to an internal/admin endpoint or omit it; keep the public response minimal. Info.

**Test:** Public health contains no unnecessary build/runtime details; readiness behaves correctly.

---

## 4. Frontend vs backend validation matrix

| Flow / field | Client Zod (`apps/frontend`) | Server validator/service | Observed / gap |
|---|---|---|---|
| Login email/password | `z.email()`, password min 1 | `required,email`; password `required` (no min) | Consistent; server authoritative |
| Register full_name/display_name/email/password | full_name min 2/max 120; display max 80 optional; email max 255; password min 8/max 128 | Same tags; display_name optional; server creates profile | Consistent; form-binding quirk is H-04 |
| Profile full_name/display_name | min 2/max 120/80 | `required,min=2,max=120/80` | 100-char display → 422; consistent |
| Username | max 40 only (no min 3, no alphanum) | `omitempty,min=3,max=40,alphanum` | “ab” and 41 chars → 422; client is weaker; add min/alphanum |
| Phone | max 32 only (no E.164) | max 32 + `phonenumbers` E.164 parse/format | “123” → 422; client is weaker; add E.164 validation |
| Profile image | no field | `omitempty,url,max=512` (accepts any scheme) | javascript/data/file/ftp → 200; allowlist needed (H-05) |
| Address | all strings max 64/64/64/32/255, no min | same tags, no min; empty allowed; PUT full replace | Empty/partial can wipe; UI sends all; fix semantics/required (H-02) |
| Email verification / login gate | Register message; login form | Server checks verified/active after password | Unverified → 403; verified → 200; correct behavior |
| Lockout | None | 5 failures / 15 min hard lock | DoS/enumeration (H-03) |

The server is authoritative for every endpoint; client Zod is UX-first. The main gaps are the client-side username/phone rules (backend catches them), the missing profile-image rule, the address/partial-update semantics, and the form content-type acceptance.

---

## 5. Secure-transmission checklist and deployment notes

**Transport / TLS**
- The app itself serves HTTP; terminate TLS at a reverse proxy/load balancer, enforce HTTPS redirects, and set HSTS at the edge/document origin. The backend does not terminate TLS.
- Production: `COOKIE_SECURE=true` (enforced by `config.Validate`), `CORS_ORIGINS` explicit and non-wildcard, `SMTP_HOST`/`SMTP_FROM` set, JWT secret ≥32 chars and not a placeholder. `TRUST_PROXY=true` only behind a proxy, with `TRUSTED_PROXIES` set to the proxy CIDRs (no `0.0.0.0/0`); otherwise the app is directly exposed and `TRUST_PROXY=false`.
- Bind the API to the intended interface (loopback for desktop/local, private interface behind the proxy). For the desktop app, local loopback HTTP is only appropriate when the API is local/trusted; use HTTPS/secure storage for any remote API, and treat desktop updates/transport as part of the trust boundary.
- Verify the CSP/HSTS on the HTML document and API responses, not just the API; the API’s CSP does not protect the document.

**Cookies / sessions**
- Session/refresh cookies: HttpOnly, Secure in production, SameSite per deployment (Lax for same-site; None+Secure only if truly cross-site), refresh path `/api/v1/auth`, session/CSRF path `/`. The CSRF cookie is intentionally readable by the client; it is not a bearer secret.
- Refresh rotation with reuse detection/family revocation, session/refresh token hashing, credentials-version invalidation, reset/deactivate revoke-all, and a DB session check per request are in place. Keep the access token out of response bodies/localStorage (H-01); if Bearer is used, treat it as sensitive memory-only and short-lived.
- Logout/logout-all, session revocation, and the sessions list/revoke endpoints should be covered by tests; deactivate/delete revoke all sessions (code).

**CSRF / content type / CORS**
- Cookie-authenticated state-changing requests require `X-CSRF-Token` (constant-time compare); Bearer requests skip CSRF because they are not cookie-borne. Keep that distinction.
- Require JSON (415) for auth/state-changing routes, or add CSRF to any form endpoint; the shipped frontend uses JSON. Do not rely on SameSite alone for login CSRF (H-04).
- CORS: explicit origins, no wildcard with credentials; preflight allowlist; production config must be non-empty (validated). The frontend defaults to same-origin `/api/v1`; if cross-origin, configure credentials/SameSite deliberately.

**Rate limiting / lockout / abuse**
- Shared limiter (Redis/edge) for multi-replica deployments; per IP + route and per account/IP; auth 20/min, public 120/min are starting points, not universal; add account backoff/CAPTCHA, generic responses, `Retry-After`, and metrics. Avoid hard account locks that enable DoS/enumeration (H-03).
- Proxy trust: narrow CIDRs; validate config; log the effective client IP; test the matrix. The limiter is bounded in memory but per-process; plan for horizontal scale.

**Validation / sanitization / headers**
- Server authoritative; Zod for UX; strict URL allowlist for `profile_image`; body limit 2 MB; read/write/idle timeouts; panic recovery; generic 500s (no stack/panic text to clients); validated request IDs; security headers; CSP/HSTS/`Cache-Control: no-store` as in H-09.
- Validate content types and lengths; reject unexpected fields if the API should be strict (currently ignored/bound by Go names, which is part of H-04/H-10).
- If file uploads are added later: object storage, content-type/size validation, malware scanning, served from a separate origin with `Content-Disposition`/`X-Content-Type-Options`, and no user-controlled SVG/HTML execution.

**Logging / monitoring**
- Never log passwords, tokens, reset/verification tokens, or full cookies; the auth audit logs event/type/IP/UA/detail, not credentials. The inspector redaction gaps (H-08) and the token-in-body issue (H-01) are the main client-side leaks; fix both.
- Alert on lockouts, 429s, mail failures, verification/reset token anomalies, and proxy/IP distribution. Retain audit logs per policy; redact in aggregation.

**Dependencies / supply chain**
- Current `pnpm audit --audit-level high`: no known vulnerabilities. An earlier run showed dev-only `vite-plus`/`@vitest/*` advisories with patched ranges; re-run in CI with OSV/`go govulncheck` (govulncheck was not installed in this environment) and pin/update. The earlier audit is in `report.md`.

---

## 6. Remediation plan and verification

### P0 — before public/internet exposure
1. **H-01:** Remove `access_token`/`csrf_token` from login/refresh responses and `authResponseSchema`; add a contract test. Coordinate frontend/backend; keep cookies/HttpOnly refresh.
2. **H-03:** Replace the hard lock with progressive backoff/CAPTCHA and generic responses; ensure nonexistent vs existing behavior does not leak; add unlock/notification; use a shared limiter. Test correct-credential recovery and enumeration resistance.
3. **H-02:** Define PATCH/merge or explicit clear semantics; fix the frontend to send all current optional values (including `profile_image`) or use PATCH; add regression tests. This is a data-loss fix, not just hygiene.
4. **H-04:** Require JSON (415) on login/register (and state-changing routes) or add CSRF to a separate form endpoint; add tests.
5. **H-05:** Enforce an http/https URL allowlist (and safe data images if required) server-side and client-side; add scheme tests.

### P1 — same/fast-follow release
6. **H-06:** Shared/Redis or edge rate limiting; validate `TRUST_PROXY`/`TRUSTED_PROXIES` (reject broad CIDRs), document the direct-exposure case, and test multi-replica/proxy behavior.
7. **H-07:** Async mail outbox/retry, resend verification, generic forgot-password handling, orphan cleanup/alerting.
8. **H-08:** Recursive redaction (substring/camelCase), headers/raw bodies, logout clear, no raw-body storage by default; tests.
9. **H-09:** `Cache-Control: no-store` on auth/personal; document CSP/HSTS at the host/Wails/edge; `object-src 'none'`; HTTPS/TLS/proxy runbook; test document and API responses.
10. **H-10:** Align frontend types/DTOs, share/generate contracts, update with H-01/H-02, contract tests.
11. **H-11/H-12:** Stream/batch geo import; split/minimize health; operational hardening.

### P2 / ongoing
- Dependency/OSV/govulncheck in CI, Dependabot/renovate, secret scanning, SAST/DAST, threat model, load/soak tests, browser E2E for auth/profile/refresh, security headers/CSP report-only rollout, and periodic re-audit.

### Verification checklist after fixes
- Login/refresh 200 bodies contain no token fields; frontend login works with cookies only.
- Partial profile/address updates preserve omitted fields; explicit clears work; UI edit preserves the avatar.
- Form-encoded login/register → 415 (or CSRF-protected form endpoint); JSON still works.
- `javascript:`/`data:`/`file:`/`ftp:` profile images → 422; HTTPS → 200.
- Lockout/backoff: correct credentials eventually succeed; no 429-vs-401 existence oracle; targeted lockout mitigated.
- Rate limits hold per client behind the proxy and across replicas; broad trust CIDR rejected.
- Mail failure: retry/resend/generic response; no orphan without recovery; no existence leak.
- Contract-error fixture logs are redacted; logs clear on logout.
- Auth/personal responses have `Cache-Control: no-store`; document CSP/HSTS present; 413/timeouts/recover/security headers still pass.
- `go test ./...`, `go vet ./...`, `gofmt -l`, `go build`, `tsc -b`, `pnpm audit --audit-level high`/OSV/govulncheck all clean (or documented exceptions).

---

## 7. Probe evidence / environment

- Backend run: isolated `APP_ENV=development`, SQLite temp DB, test JWT secret, port 18080, `COOKIE_SECURE=false`; separate proxy-test instances on 18081–18083 for `TRUST_PROXY` behavior. All servers stopped; temp DBs/scripts deleted; project DB untouched.
- Live checks: register 201; login 200 with token fields + cookies; profile full set 200 → partial PUT 200 → GET missing username/phone/profile_image; address partial 200 → GET empties other fields; short username 422, invalid phone 422, 100-char display 422, 41-char username 422, short full name 422; `javascript:`/`data:`/`file:`/`ftp:` profile images 200; 3 MB body 413; form register 201/form login 200; refresh 200 then old refresh 401 “reuse detected; session revoked” and old session 401; lockout 5×401 → 6th 429 → correct password 429; proxy matrix 127.0.0.1 (trust off), 127.0.0.1 (trust on/empty), 203.0.113.9 (trust 127.0.0.1/32); security headers present, no `Cache-Control`.
- Gates: `go test ./...` all packages ok; `go vet ./...` exit 0; `go build` OK; `gofmt -l` clean; `pnpm exec tsc -b` exit 0; `pnpm audit --audit-level high` no known vulnerabilities. `govulncheck` not installed; no full OSV/SAST/DAST/load/browser E2E in this pass.
- Limitations: manual source review plus targeted live probes; no TLS/proxy/load/soak/browser E2E; no production deploy/config; no file upload/OAuth/MCP deep dive; the temp DB is throwaway; results are point-in-time. The broader original audit remains in `report.md`.

---

## 8. Files of interest

- `backend/internal/modules/auth/controller_auth.go` — login/refresh token responses, cookie flags, content-type binding.
- `backend/internal/modules/auth/model_auth.go` — `AuthResponse` token fields.
- `backend/internal/modules/auth/service_auth.go` — register/mail ordering, reset revoke-all, forgot-password mail errors.
- `backend/internal/modules/identity/service_identity.go` — lock check before password, verification gate, reset token logic.
- `backend/internal/modules/profiles/service_profiles.go`, `model_profiles.go` — partial-clear semantics, DTO tags, URL validation.
- `backend/internal/middleware/rate_limit.go`, `security.go`, `auth.go`, `request_id.go`, `error_handler.go` — limiter/headers/CSRF/request ID/error handling.
- `backend/internal/app/container.go`, `backend/internal/platform/config/config.go` — timeouts/body limit/middleware, proxy/cookie/SMTP/lockout config and validation.
- `backend/internal/platform/mailer/mailer.go`, `backend/cmd/geo-import/main.go` — mail implementations, importer memory/timeout.
- `apps/frontend/src/lib/api.ts` — schemas, redaction, contract-error logging, update types.
- `apps/frontend/src/features/auth/AuthPage.tsx`, `profiles/ProfilePage.tsx`, `InspectorPanel.tsx`, `store/useInspectorStore.ts` — client validation, inspector display/log cap.
- `apps/frontend/tsconfig.app.json`, `tsconfig.node.json` — strict true.
- `apps/frontend/index.html` — no document CSP.
- `report.md` — broader original audit.