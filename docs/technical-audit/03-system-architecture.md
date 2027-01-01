# 03 — System Architecture

## 1. Current Architecture (Implemented)

Referenzo currently consists of three deployable/runnable surfaces that share one backend:

- A standalone Go Fiber v3 API server (`backend/cmd/server`) backed by PostgreSQL.
- A React SPA (`apps/frontend`) served independently in web development or embedded as static assets in the Wails v3 desktop shell.
- A Wails v3 desktop shell (`apps/desktop`) that serves the SPA and runs an in-process Go desktop OAuth/auth service that talks to the API. It does **not** embed the backend.

### 1.1 Runtime Component Diagram

```mermaid
flowchart LR
    subgraph Web["Web Browser"]
        SPA["React SPA<br/>apps/frontend"]
        CookieAuth["httpClient<br/>cookies + CSRF<br/>/api/v1"]
        SPA --> CookieAuth
    end

    subgraph Desktop["Wails v3 Desktop Shell (apps/desktop)"]
        WebView["WebView serving apps/frontend/dist"]
        Bridge["desktop-bridge.js<br/>window.__referenzoDesktop"]
        AuthSvc["Go DesktopAuthService<br/>OAuth PKCE + session manager"]
        OSStore["OS Credential Store<br/>(refresh token)"]
        WebView --> Bridge
        Bridge -->|GetStatus / StartLogin / etc.| AuthSvc
        AuthSvc --> OSStore
    end

    subgraph Backend["Go Fiber v3 API (backend/)"]
        Router["router /api/v1 + /mcp"]
        MW["Auth / CSRF / CORS / Rate-limit middleware"]
        Modules["Modular monolith services<br/>auth, sessions, desktopauth, workspaces,<br/>profiles, geography, health,<br/>mcp_agents, contextspaces/*"]
        Authz["Authorization service<br/>workspace capabilities + scoped grants(partial)"]
        Router --> MW --> Modules
        Modules --> Authz
    end

    PG[("PostgreSQL<br/>GORM + raw DDL schema")]
    MCPClient["External MCP Client"]
    ObservUI["Observatory / Usage UI<br/>REST + SSE"]

    CookieAuth -->|HTTP JSON /api/v1| Router
    WebView -->|cookie-auth fetch /api/v1| Router
    AuthSvc -->|OAuth authorize / approve / exchange / refresh| Router
    MCPClient -->|Streamable HTTP /mcp<br/>Bearer rfz_mcp_* or X-MCP-Token| Router
    Modules --> PG
    WebView -.->|SSE observatory| Router
    ObservUI -.->|SSE| Router
```

### 1.2 Key Architectural Characteristics

| Concern | Current implementation |
|---|---|
| Backend style | Modular monolith with constructor-based DI (`container.go` bean registration and resolution) |
| Persistence | PostgreSQL only (`gorm.io/driver/postgres`). `database.ResolveAdapter` errors if `DATABASE_URL` empty. |
| Migration | `database.Migrate` = GORM AutoMigrate(models) → `ApplyP0Schema` → `ApplyObservatoryContextSpaceSchema` → `ApplyP7Schema` → `ApplyContextPacksSchema`; invoked explicitly by `cmd/migrate` or test setup, never on server startup |
| Web auth | JWT access token in httpOnly cookie `rfz_session`, refresh token cookie `rfz_refresh` scoped to `/api/v1/auth`, non-httpOnly CSRF cookie `rfz_csrf`; CSRF header required for state-changing cookie requests; bearer JWT supported and validated against DB session |
| API prefix | `/api/v1`; public `/openapi.json`; health; `/mcp` outside `/api/v1` |
| Context-space request context | `SpaceController.ActorMiddleware` resolves human actor from workspace membership for `/workspaces/:workspaceId/context-spaces/**` |
| MCP transport | Streamable HTTP `All("/mcp")`, isolated per-session MCP server, bearer or `X-MCP-Token`, session ownership checks |
| Background work | MCP stale-connection reaper (`MCPStaleThreshold`, `MCPReaperInterval`, `MCPActivityRetention`) |
| Realtime | Observatory SSE with replay via `Last-Event-ID`, heartbeats |
| Frontend serving | Vite dev server (web) or Wails asset handler with injected bridge (desktop) |

### 1.3 Request and Data Flow (REST)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (SPA/desktop/tool)
    participant F as Fiber API
    participant M as Middleware (auth/CSRF/security)
    participant S as Domain Service
    participant A as Authz Service
    participant DB as PostgreSQL

    C->>F: HTTP /api/v1/...
    F->>M: route handlers
    M->>M: Validate JWT/cookie/bearer, session in DB, CSRF if cookie mutating
    M->>S: request + actor
    S->>A: Authorize(actor, ResourceScope{WorkspaceID, SpaceID?}, Capability)
    A-->>S: allow/deny (workspace admin bypass; scoped grants mostly not evaluated here)
    S->>DB: transactional queries/locks
    DB-->>S: rows
    S-->>C: JSON DTO / errors
```

### 1.4 Authorization Architecture (Current)

Two authorization layers exist, and they are **not uniformly applied**:

1. **Workspace capability layer (`security/authorization`)**:
   - Actors: `admin` (workspace owner/admin/admin flag), `collaborator` (member or viewer with capability sets), `agent` (MCP scopes → capabilities).
   - `Authz.Authorize(actor, ResourceScope, capability)` checks actor type/credential validity, workspace match, administrative capability restrictions, and capability membership; workspace admins bypass capability checks (`AUTHZ-02`).
   - Used by nearly all services.
2. **Scoped context access grant layer (`contextspaces/access`, `context_access_grants`)**:
   - Grants scoped to workspace/space/directive/graph/node (and principals), allow/deny with deny-wins semantics.
   - Currently evaluated in: retrieval, context-pack list/resolve/delivery, verification queue, observatory space filtering, and proposal approval re-check.
   - **Not** enforced by node, relationship, directive, asset, or space CRUD services (`AUTHZ-01`, High).

```mermaid
flowchart TB
    Req["Authenticated request"] --> Cap{"Global capability check<br/>Authz.Authorize"}
    Cap -->|fail| Deny403["403 Forbidden"]
    Cap -->|pass / admin bypass| Classify{"Endpoint class"}
    Classify -->|Retrieval / Context Packs /<br/>Verification Queue / Observatory /<br/>Proposal Approval re-check| Grants["Scoped deny-wins grants<br/>context_access_grants"]
    Classify -->|Nodes / Relationships /<br/>Directives / Assets /<br/>Spaces CRUD| NoGrants["No scoped grant check<br/>(finding AUTHZ-01)"]
    Grants -->|deny wins| Filtered["Filtered/allowed result"]
    Grants -->|allow/default| Execute["Execute operation"]
    NoGrants --> Execute
    Execute --> DB[("PostgreSQL")]
    Filtered --> DB
```

### 1.5 Desktop Architecture (Current)

```mermaid
flowchart TB
    subgraph DesktopApp["Wails v3 Desktop Process"]
        W["WebView<br/>React SPA bundle"]
        B["/desktop-bridge.js<br/>window.__referenzoDesktop"]
        GA["Go DesktopAuthService"]
        SM["Session Manager<br/>access token in memory,<br/>refresh in OS store"]
        W --> B --> GA --> SM
        W -->|axios cookies+CSRF| API["External Go API<br/>/api/v1"]
        GA -->|OAuth PKCE + refresh| API
    end
    API --> PG[("PostgreSQL")]
    SM -.->|NO token proxy| W
```

**Gap (`DESKTOP-01`)**: `DesktopAuthControl` only displays native status; `App.tsx` gates the dashboard on the cookie-authenticated `["me"]` query; the Wails bridge exposes no bearer-token request proxy. Therefore native desktop login success does not make WebView API requests authenticated. The Go OAuth flow is testable in isolation (Go binding tests), but the desktop UI/API path is disconnected.

### 1.6 MCP Architecture (Current)

```mermaid
flowchart LR
    Client["MCP Client"] -->|POST/GET/DELETE /mcp<br/>Authorization: Bearer rfz_mcp_*<br/>or X-MCP-Token| HTTP["McpProtocolServer<br/>Fiber handler"]
    HTTP --> Auth["Authenticate credential hash<br/>agent active? workspace? scope load"]
    Auth -->|failure| 401["401 + auth-failure rate limit"]
    Auth -->|success| Session["Per-session isolated MCP server<br/>session ID ownership enforcement"]
    Session --> Tools["Tools: read/retrieve (10), context packs (2),<br/>proposals (10), whoami (1)"]
    Session --> Resources["3 resource templates:<br/>manifest, directive, node"]
    Tools --> Services["Contextspace services<br/>(Retrieval, ContextPacks, Proposals, ...)"]
    Services --> Authz["Authz: CapabilitiesFromMcpScopes"]
    Services --> DB[("PostgreSQL")]
    Tools --> Obs["McpRequestEvent / ConnectionEvent"]
    Obs --> Reaper["StaleConnectionReaper"]
```

Important MCP properties verified in code:

- Per-session server isolation with actor/workspace/space holder bound to the session.
- Only `referenzo_whoami` performs a direct `auth.hasScope("context:read")` check; other tools rely on service-level `Authz` using `CapabilitiesFromMcpScopes`.
- Agents cannot approve/reject proposals or decide verification; proposal tools only submit/inspect/cancel own proposals and go through approval-gated proposal creation.
- Scope mapping inconsistencies are tracked as `MCP-01`.

### 1.7 Context Space Invariants (Verified in Source)

- Retrieval authorization snapshot uses read-only `RepeatableRead` transaction; audit decision rows written in separate short RW transaction.
- Proposal approval is transactional with graph lock; rechecks base version, expiry, archive state, and scope permissions before applying node/relationship/verification mutations; writes revisions/provenance.
- Context pack snapshots are immutable versions with canonical digest/staleness checks; snapshot creation uses advisory lock + `RepeatableRead`.
- Agent-initiated node modifications go through proposals and are approval-gated; proposal approval of a node change sets review state (`needs_review`) rather than marking verified; verification approval marks verified.
- Deny-wins scoped grants apply in retrieval and pack delivery/filtering; direct CRUD bypass is `AUTHZ-01`.

### 1.8 Deployment Topology (Current)

```mermaid
flowchart LR
    Browser["Browser"] -->|HTTPS| API["Go API server<br/>:8080"]
    Desktop["Desktop app"] -->|HTTPS/loopback| API
    ExternalMCP["Remote MCP client"] -->|HTTPS /mcp| API
    API --> PG[("PostgreSQL")]
    SubgraphStatic["Static assets"] -->|served by frontend host or Wails| Browser
    SubgraphStatic --> Desktop
```

- Backend config production validation requires: `JWT_SECRET` ≥32 chars and non-placeholder, `COOKIE_SECURE=true`, non-empty non-wildcard `CORS_ORIGINS`, `DATABASE_URL`, `SMTP_HOST` and `SMTP_FROM` outside development/test.
- `backend/.env` exists locally with `DATABASE_URL`/`TEST_DATABASE_URL`; local PostgreSQL 17 service was observed running.
- No container/orchestration manifests were part of this audit scope.

## 2. Intended / Documented Architecture vs Current

Existing docs and UI copy describe an architecture that is **not implemented** (`DOC-01`):

| Aspect | Intended / documented | Current actual |
|---|---|---|
| Database | Pure-Go SQLite (`glebarez/sqlite`, `modernc.org/sqlite`) per README | PostgreSQL only; `database.go` refuses empty URL and returns `PostgresAdapter{}` |
| Migrations | Goose v3 versioned SQL migrations (README, OverviewPanel) | GORM AutoMigrate + idempotent raw PostgreSQL DDL functions (`p0`, `p7`, `observatory`, `context_packs`) |
| Desktop backend | Wails desktop embeds Go Fiber v3 modular monolith (`apps/desktop/README.md`) | Desktop shell has no backend; it calls external API at `REFERENZO_API_BASE_URL` (default `http://127.0.0.1:8080/api/v1`) |
| Desktop auth | Native desktop auth yields signed-in app | Native tokens stay in Go/OS store; no WebView request proxy; WebView still requires cookie session |
| Frontend routing | React Router dependency present | Hand-rolled `pushState`/`popstate` router |
| Shared contracts | `shared/api-contracts/api.ts` | Generic starter contract unused by frontend |
| Authorization grants | Context-scoped deny-wins access boundary | Applied to retrieval/delivery/queue/observatory/proposal-approval only |
| Billing/entitlements | Pricing page + feature-control registry | Static disabled UI, no backend billing or entitlement enforcement |

### 2.1 Intended Architecture (Conceptual / Documentation-Derived)

```mermaid
flowchart TB
    subgraph DesktopIntended["Intended Desktop (not implemented)"]
        DWeb["React SPA in WebView"]
        DBridge["Native bridge / token proxy"]
        DBackend["Embedded Go Fiber backend"]
        SQLite[("Embedded SQLite DB")]
        DWeb --> DBridge --> DBackend --> SQLite
    end
    subgraph WebIntended["Intended Web Deployment"]
        WSPA["React SPA"] -->|HTTP| WAPI["Go Fiber backend"]
        WAPI --> DB[("Database")]
    end
    subgraph DocDrift["Documented but absent"]
        Goose["Goose versioned migrations"]
        Billing["Billing/entitlements"]
        FeatureFlags["Feature registry gating"]
    end
```

The intended architecture is shown for contrast only; it is **not** proof of implementation. Current code is authoritative.

## 3. Cross-Cutting Concerns

### 3.1 Configuration

`backend/internal/platform/config/config.go` parses environment variables with defaults, validates production constraints. Development defaults include port `8080`, CORS origins `http://localhost:5173,http://127.0.0.1:5173`, ephemeral JWT secret if unset in dev/test, `COOKIE_SECURE` false only in dev/test. MCP reaper defaults: stale threshold 30m, interval 60s, enabled true, retention 30d.

### 3.2 Error Handling and Logging

- Shared error helpers (`shared.MapRepoError`, `NewNotFoundError`, `NewBadRequestError`, `NewConflictError`, `NewInternalError`) map repository errors to HTTP statuses.
- Structured logging via `log/slog`; GORM logs adapted through `platform/logger`.
- MCP errors have dedicated helpers (`errors_mcptools.go`).

### 3.3 Security Controls (Summary; details in 09)

- Auth rate limits on register/login/refresh/verify/reset/desktop endpoints.
- CSRF validation for cookie-based state-changing requests.
- Strict desktop OAuth client allowlist, loopback callback, PKCE S256, state validation.
- Production config validations for secret/cookies/CORS/SMTP.
- MCP secret redaction, auth-failure rate limiting, session ownership checks.
- Weak spots: `AUTHZ-01`, `RBAC-02`, `RBAC-03`, `MCP-01`, `DESKTOP-01`.

### 3.4 Architectural Risks

1. **Authorization inconsistency** between global capabilities and scoped grants (`AUTHZ-01`).
2. **Desktop dual-auth** without bridge (`DESKTOP-01`).
3. **Contract drift**: OpenAPI missing context packs (`OPENAPI-01`); shared contract stale (`FE-03`); MCP scope list drift (`MCP-01`).
4. **Non-hermetic tests** masking regressions (`TEST-01`).
5. **Documentation/UI copy inaccuracies and encoding corruption** (`DOC-01`, `MOJIBAKE-01`).
