# 01 — Product Specification

> Evidence basis: source code in `backend/`, `apps/frontend/`, `apps/desktop/`, and existing `docs/` treated strictly as *intent evidence*. Where intent and implementation differ, both are stated.

## 1. Product Identity

**Referenzo** is a multi-user, workspace-scoped **context management and retrieval platform**. It organizes project knowledge into **Context Spaces** containing **Context Directives**, **Context Graphs**, **Context Nodes**, **Relationships**, **Assets**, **Provenance**, and **Verification** records. Humans work through a React web application (also wrapped by a Wails v3 desktop shell), while AI agents connect through a scoped **MCP (Model Context Protocol)** endpoint to read context, retrieve filtered/authorized context, deliver immutable **Context Pack** snapshots, and submit approval-gated **change proposals**.

The product is not a generic project-management tool. Its differentiating intent is:

- **Authoritative, reviewed context** rather than free-form documents: nodes carry lifecycle states, revision history, provenance, and verification.
- **Safe agent participation**: agents can read and propose changes but human approval/verification gates guard mutations.
- **Explicit access control inside a workspace**: workspace roles/capabilities plus scoped context access grants intended to isolate portions of a context space.
- **Deterministic, auditable delivery**: retrieval decisions and context-pack snapshots with canonical digests.

## 2. Personas and Actors

| Persona | Recognition in code | Primary capabilities |
|---|---|---|
| Visitor | Unauthenticated HTTP client | Health check, register/login, password reset/verification, geography reference data, desktop consent page, site marketing pages |
| Workspace Owner / Admin | `ActorAdmin` derived from owner flag, `owner`/`admin` membership role (`ActorFromWorkspaceMembership`) | All capabilities including administrative capabilities (`permissions.manage`, `agents.manage`, `credentials.manage`, `workspace.create/update/archive`, `context_space.archive/restore`, `directive.archive/restore`, `canvas.node.hard_delete`) |
| Collaborator (member) | `ActorCollaborator` with `DefaultCollaboratorCapabilities()` | Read/write content, create/update/archive/restore nodes, relationships, assets, provenance, proposals, verification proposals, and approve/reject/decide verification where service logic allows; cannot perform administrative capabilities |
| Viewer | `ActorCollaborator` with `DefaultViewerCapabilities()` | Read-only workspace/context/retrieval access |
| MCP Agent | `AuthenticatedAgent` + actor built from MCP scopes (`CapabilitiesFromMcpScopes`) | Tool-specific read, context-pack delivery, and proposal submission/cancellation; approval/verification decisions and administrative capabilities are denied |
| Desktop user | Human authenticating through `apps/desktop` OAuth PKCE flow | Intended: authenticated desktop app. Actual: native auth status only; WebView API auth disconnected (`DESKTOP-01`) |

## 3. Domain Model (Conceptual)

```
Workspace
 ├── Members / Invitations / Roles
 ├── MCP Agents (credentials, permissions, activity, observatory)
 └── Context Space
      ├── Global Context (free-form content)
      ├── Directives
      │    ├── Context Graph
      │    │    ├── Master Node (root)
      │    │    └── Context Nodes (hierarchy, revisions, lifecycle)
      │    └── Relationships between nodes (same graph/directive)
      ├── Assets (metadata records + asset references)
      ├── Provenance Records (on nodes)
      ├── Verification Records (on nodes; propose → decide → verified/rejected)
      ├── Access Grants (context-scoped, deny-wins)
      ├── Change Proposals (approval-gated mutations; transactional apply)
      ├── Retrieval Decisions / Items (authorization-first snapshots)
      └── Context Packs / Versions (immutable snapshots, canonical digest, staleness, filtered delivery)
```

Related cross-cutting entities: `users`, `user_credentials`, `user_emails`, `user_profiles`, `user_addresses`, `sessions`, `refresh_tokens`, `session_devices`, `desktop_auth_transactions`, geography reference tables (`countries`, `states`, `cities`, `postal_codes`, `timezones`, etc.).

## 4. Core Functional Requirements (as Implemented)

### 4.1 Identity and Account Lifecycle

- Registration with email/password, email verification, resend verification, forgot/reset password.
- Login requires verified, active email; password hashing uses Argon2id with timing mitigation for unknown emails; progressive per-user backoff and in-memory unknown-email throttling.
- Email change, account deactivation, account deletion (soft status + session revocation).
- Profile and address management.
- Session listing/revocation and logout-all.
- Refresh-token rotation with reuse detection and family revocation; absolute session TTL and credential-version invalidation.

### 4.2 Workspaces and Membership

- A user can list/create workspaces; creation requires verified primary email.
- Workspace members and invitations; inviting requires `permissions.manage`; invitation acceptance requires a verified email matching the invite.
- Actor resolution from membership role and status (`owner`/`admin` → admin; `viewer` → read-only collaborator; member → full collaborator).
- API surface: list/create workspace, get own workspace, list members, invite; invitation acceptance endpoint. There is no workspace update/archive route implemented despite capability constants existing.

### 4.3 Desktop OAuth PKCE

- Desktop client begins login against backend `/auth/desktop/authorize` with strict client ID allowlist, canonical loopback callback URI `http://127.0.0.1:<port>/oauth/callback`, PKCE S256, state validation, UUIDv4 transaction.
- User approves/denies transaction; desktop exchanges code for tokens; code burned on failed binding/PKCE checks.
- Desktop client manages access token in memory, refresh token in Windows Credential Manager, serialized refresh with generation counter, and best-effort remote logout.
- Web/desktop refresh tokens are isolated by client context.

### 4.4 Context Spaces and Content

- Context Space lifecycle: create/list/get/update/archive/restore, global context read/update.
- Directives: CRUD + archive/restore (archive/restore administrative capability).
- Context Graphs: one per directive (including master node semantics); nodes support create/update/archive/restore/move, tree queries (children/descendants/ancestors), revisions, entry point, bulk position updates.
- Relationships: create/list/get/update/delete with self-loop and cycle validation.
- Assets: metadata-only CRUD (`storage_key`, filename, MIME, size, SHA256), asset references, archive/restore; hard delete blocked when referenced. **No binary upload/download/storage service was found.**
- Provenance: record/list records tied to node revisions.
- Verification: history, propose, decide, queue; decision is human-only; approval can update node verification state.
- Access grants: CRUD of scoped grants with allow/deny effect and deny-wins semantics evaluated in retrieval/delivery/queue/observatory/proposal approval re-check.

### 4.5 Proposals

- Idempotent proposal creation; agents can inspect/cancel their own proposals only and cannot approve/reject.
- Approval executes transactionally: graph lock, version/expiry/archive/scope rechecks, node create/update/move/archive, relationship create/delete, verification verification, revisions and provenance records.
- Approval of a node change does **not** mark the node verified; it sets review state (`needs_review`); verification approval marks verified.

### 4.6 Retrieval and Context Packs

- Retrieval runs authorization-first in a read-only `RepeatableRead` snapshot, then writes audit records in a short read-write transaction. Returns filtered items plus retrieval decision; decision list/get endpoints exist.
- Context packs: preview, create/list/get/update, snapshots (advisory lock + `RepeatableRead` + canonical digest + staleness), archive/restore; list/delivery resolve authorization-filtered content with deny-wins grants, cross-field redaction, and filtered/empty suppression.

### 4.7 MCP Agent Platform

- Workspace-scoped agent registration, credential rotation/revoke, permissions update, connections, activity, summaries.
- MCP endpoint `/mcp` (Streamable HTTP) with isolated per-session servers; bearer `rfz_mcp_*` token or `X-MCP-Token`; auth-failure rate limiting; secret redaction; session ownership checks.
- 23 tools across read/retrieve, context packs, proposal submission/management, and `referenzo_whoami`; 3 resource templates (manifest, directive, node).
- Observatory REST endpoints and SSE stream (`Last-Event-ID` replay, heartbeats), stale-connection reaper with configurable thresholds/retention.

### 4.8 Web Application

- Hand-rolled client routing: site routes, `/app`, `/app/canvas`, auth routes, desktop consent route, not-found.
- Dashboard areas observed in features/pages: overview, workspaces, context spaces, canvas (React Flow), directives, assets, proposals, verification, MCP agents, observatory, usage telemetry, profile, sessions, settings/appearance, billing (static placeholder), site pages.
- Appearance preferences persisted in `localStorage` (theme, seed color, translucency, reduced motion).
- SSE observatory stream and inspector logs store.

### 4.9 Desktop Application

- Wails v3 shell serving `apps/frontend/dist` with injected `/desktop-bridge.js` exposing `window.__referenzoDesktop` (`GetAppInfo` + auth methods).
- Go auth binding with `GetStatus`, `RestoreSession`, `StartLogin`, `CancelLogin`, `RefreshSession`, `Logout`.
- **Not implemented:** embedded backend, SQLite/Goose persistence, token forwarding to WebView HTTP requests.

## 5. Non-Functional Requirements (Observable)

| Area | Evidence |
|---|---|
| Database | PostgreSQL only (`DATABASE_URL` required). Explicit production validation of JWT secret, secure cookies, non-wildcard CORS, SMTP host/from. |
| Security | Argon2id, JWT bound to DB sessions, refresh rotation/reuse detection, CSRF for cookie state changes, httpOnly cookies, strict CORS defaults, rate limits on auth/desktop auth/MCP auth, deny-wins scoped grants (partial enforcement), secret redaction in MCP observability. |
| Architecture enforcement | Frontend `arch:check` script checks module graph (247 modules, 699 imports, 0 unresolved, 0 cycles). Backend uses constructor-style DI container with bean registration. |
| Observability | Structured `log/slog`, MCP request/connection events, observatory REST + SSE, retrieval decisions, auth events. |
| Accessibility/UI | Radix UI primitives, M3 Expressive token naming (`--md-sys-*`), reduced motion setting, Storybook addon-a11y. |
| Testing | Backend Go tests (some DB suites blocked by shared test DB), frontend Vitest suite, desktop Go tests. |

## 6. Explicit Non-Goals / Missing Capabilities (Current State)

- **No SQLite / embedded backend** despite README claims (`DOC-01`).
- **No Goose migration framework**.
- **No binary asset storage/upload/download** — metadata only.
- **No billing/Stripe/subscription enforcement** — static pricing page with disabled checkouts (`FE-02`).
- **No feature-flag/plan gating enforcement** — `feature-control` registry and `useFeature`/`FeatureUnavailable` exist but are unwired (`FE-01`).
- **No email delivery integration verified** — SMTP config exists; runtime delivery unverified.
- **No external identity providers used at runtime** — `external_identities` table exists, but only desktop PKCE is a real flow.
- **No real-time collaborative editing** observed.
- **No workspace update/archive HTTP routes** despite capability definitions.

## 7. Product Intent Drift Summary

| Documented/Intended | Actual |
|---|---|
| Go backend with pure-Go SQLite + Goose versioned SQL migrations + GORM | PostgreSQL-only (`gorm.io/driver/postgres`), GORM AutoMigrate + raw PostgreSQL DDL steps |
| Wails desktop embeds Go Fiber backend | Desktop shell calls external API base URL; only auth service runs in-process |
| Desktop native login provides authenticated desktop experience | Native tokens stay in Go/OS credential store; WebView UI uses cookie auth and is not bridged |
| React Router dependency | Hand-rolled history routing; dependency unused |
| Shared API contract package | Unused starter contract; frontend has its own Zod types and `lib/api.ts` |
| Plan/pricing feature gating | Static placeholder billing page |
| Context access grants as tenant boundary | Enforced in retrieval/packs/queue/observatory/proposal approval only; not CRUD |

These drifts are tracked in `11-bugs-and-findings.md` (`DOC-01`, `DESKTOP-01`, `FE-01`, `FE-02`, `FE-03`, `AUTHZ-01`).
