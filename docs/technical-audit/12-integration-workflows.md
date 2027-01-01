# 12 — Integration Workflows

Each workflow below is reconstructed from source code and marks verification status. No live browser/desktop/DB end-to-end execution was performed.

## 1. Web Registration, Verification, Login, and Session Refresh

**Components:** `AuthPage` / `lib/api.ts` → Fiber auth controller → `auth`/`identity`/`sessions` services → PostgreSQL; cookies/CSRF.

```mermaid
sequenceDiagram
    autonumber
    participant U as Browser (SPA)
    participant API as Auth API /auth
    participant S as AuthService / Identity / Sessions
    participant DB as PostgreSQL
    participant Mail as SMTP (config)

    U->>API: POST /auth/register {email,password}
    API->>S: Register (validate, hash Argon2id, create user/email unverified)
    S->>DB: persist user, credential, email, verification token
    S->>Mail: send verification email (runtime unverified)
    API-->>U: {user_id, email_verification_required}
    U->>API: POST /auth/verify-email {token}
    API->>S: verify email token
    S->>DB: mark email verified
    U->>API: POST /auth/login {email,password}
    API->>S: verify hash, status, verified email; create session + refresh token
    S->>DB: insert session, refresh token, auth event
    API-->>U: Set-Cookie rfz_session (httpOnly), rfz_refresh, rfz_csrf + {user_id, session_id}
    U->>API: GET /auth/... protected with cookies + X-CSRF-Token
    Note over U,API: On 401 for non-auth path, httpClient calls POST /auth/refresh once, then retries GET (or opted-in request)
    U->>API: POST /auth/refresh (cookies)
    API->>S: validate refresh token, rotate; reuse detection revokes family
    S->>DB: replace refresh token, update session
    API-->>U: rotated cookies
```

**Status:** Implemented-partially-verified (source coherent; backend DB suites blocked by `TEST-01`; SMTP delivery unverified).

## 2. Workspace Creation and Invitation

```mermaid
sequenceDiagram
    autonumber
    participant U as User (web)
    participant API as Workspaces API
    participant S as WorkspaceService
    participant DB as PostgreSQL

    U->>API: POST /workspaces
    API->>S: require verified primary email; create workspace + owner membership
    S->>DB: insert workspaces, workspace_members(is_owner=true)
    U->>API: POST /workspaces/:id/invitations {email}
    API->>S: require permissions.manage (owner/admin)
    S->>DB: create workspace_invitations
    Invitee->>API: POST /workspaces/invitations/accept
    API->>S: authenticated; verified email matches invitation
    S->>DB: create active membership; mark invitation accepted
    U->>API: GET /workspaces/:id/members
```

**Status:** Implemented-partially-verified. Invitation email delivery via SMTP not runtime-verified. No workspace update/archive route implemented.

## 3. Web Request Authorization (Current Model)

```mermaid
sequenceDiagram
    autonumber
    participant C as SPA
    participant M as Auth middleware
    participant A as ActorMiddleware (context spaces)
    participant S as Domain service
    participant Z as Authz service
    participant G as Scoped grants (only some services)
    participant DB as PostgreSQL

    C->>M: Request with rfz_session cookie or Bearer JWT + CSRF if cookie mutation
    M->>DB: Validate JWT/session record active/credential version
    M->>A: authenticated actor claims
    A->>A: Resolve workspace membership role/status → ActorAdmin/Collaborator
    A->>S: request + actor
    S->>Z: Authorize(actor, ResourceScope{workspace, space?}, capability)
    Z-->>S: allow (admin bypass; collaborator/viewer capability map)
    alt Retrieval / Packs / Verification queue / Observatory / Proposal approval
        S->>G: Evaluate scoped deny-wins grants
    else Direct CRUD (nodes/relationships/directives/assets/spaces)
        Note over S: No scoped grant check (AUTHZ-01)
    end
    S->>DB: transaction/query
    S-->>C: response
```

## 4. Context Authoring, Verification, and Proposal Flow

### 4.1 Human Authoring Flow

1. Select workspace and context space (`/app?space=...` or URL query) — workspace actor resolved.
2. Read/create directives (CRUD; archive/restore admin-only; UI ungated `RBAC-03`).
3. Open graph (`/app/canvas`), with React Flow canvas loading nodes/relationships.
4. Create/update/move/archive/restore nodes; edit relationships with cycle validation; upload asset metadata records (no binary storage).
5. Record provenance against node revisions.
6. Propose verification (`POST .../verification/propose`), then human decides (`.../decide`); queue is filtered by scoped grants.
7. Retrieval decisions and context packs available for delivery.

### 4.2 Agent Proposal Flow (Approval-Gated)

```mermaid
sequenceDiagram
    autonumber
    participant AG as MCP Agent
    participant MCP as /mcp server
    participant PS as Proposals service
    participant AS as Authz (agent capabilities)
    participant HU as Human reviewer (web)
    participant NS as Nodes/Relationships services
    participant DB as PostgreSQL

    AG->>MCP: tools/call referenzo_propose_update_node
    MCP->>PS: Create(proposal, actor from MCP scopes)
    PS->>AS: Authorize proposal.create (+ node update capability for action)
    PS->>DB: insert context_change_proposals (idempotent key)
    MCP-->>AG: proposal DTO (status pending)
    HU->>PS: POST /proposals/:id/approve
    PS->>DB: BEGIN; lock graph/proposal; recheck base_version, expiry, archive, scoped grants
    PS->>NS: apply node update/create/move/archive or relationship/verification change
    NS->>DB: write node + revision + provenance; node verification state = needs_review
    PS->>DB: mark proposal approved; COMMIT
    PS-->>HU: approved DTO
    Note over HU: Separate verification decision is required to mark node verified
```

**Status:** Implemented-partially-verified. `proposals` package tests blocked (`TEST-01`); source reviewed including transaction locks/rechecks. Agents cannot approve/reject or decide verification.

## 5. Desktop OAuth PKCE Login (Backend + Go Client)

```mermaid
sequenceDiagram
    autonumber
    participant DV as Desktop WebView UI
    participant DB as Desktop Go auth service
    participant Browser as System browser (WebView/consent)
    participant API as Backend /auth/desktop
    participant Store as OS Credential Manager

    DV->>DB: StartLogin (via window.__referenzoDesktop.auth)
    DB->>DB: Generate state, PKCE verifier/challenge, loopback listener
    DB->>Browser: Open /api/v1/auth/desktop/authorize?... (client_id=referenzo-desktop)
    Browser->>API: POST /auth/desktop/authorize + user session (consent page)
    API->>API: Validate allowlist, canonical loopback callback, PKCE/state; create UUIDv4 tx
    Browser->>API: POST /auth/desktop/transactions/:id/approve (or deny)
    API-->>Browser: callback redirect URL to 127.0.0.1:<port>/oauth/callback?code&state
    Browser->>DB: Loopback callback; validate state
    DB->>API: POST /auth/desktop/exchange {code, verifier, tx}
    API->>API: Verify binding + PKCE; burn code on failure; issue tokens
    API-->>DB: access/refresh tokens
    DB->>Store: Store refresh token; keep access token in memory
    DB-->>DV: AuthStatus signed_in (NO tokens)
    Note over DV,API: BREAK (DESKTOP-01): Frontend httpClient still uses cookies/CSRF, not this session
```

**Status:** Backend/Go client implemented-partially-verified; desktop WebView authenticated session **Broken** (`DESKTOP-01`). Cancellation concurrency uncertain (`DESKTOP-02`).

## 6. Retrieval Workflow

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (web or MCP tool)
    participant R as Retrieval service
    participant DB as PostgreSQL (RepeatableRead, read-only snapshot)
    participant A as Scoped grants
    participant W as PostgreSQL (short RW tx)

    C->>R: POST /context-spaces/:spaceId/retrieve (or MCP referenzo_retrieve_context)
    R->>DB: BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ
    R->>A: Evaluate deny-wins grants for actor/space/resources
    A-->>R: allowed/filtered resource sets
    R->>DB: Read authorized nodes/directives/etc. snapshot
    R-->>W: Close read snapshot
    W->>W: BEGIN; insert retrieval decision + items; COMMIT
    R-->>C: context payload + retrieval_id
```

**Status:** Implemented-partially-verified; scoped grants enforced here. `referenzo_explain_retrieval` retrieves explanation from decision records.

## 7. Context Pack Snapshot and Delivery

1. Human previews pack content (`POST .../context-packs/preview`).
2. Human creates/updates pack configuration (`POST/PATCH`; `requireHuman`, `CapPackWrite`→`canvas.node.update`).
3. Human creates snapshot (`POST /:packId/snapshots`): advisory lock + `RepeatableRead`, collects referenced nodes/relationships/assets/directives, computes canonical digest and staleness metadata, stores immutable `context_pack_versions` and ref tables.
4. Humans or MCP agents list/get packs (`GET /` or MCP `referenzo_list_context_packs` / `referenzo_get_context_pack`): authorization-filtered with deny-wins grants, cross-field redaction, filtered/empty suppression.
5. Human archives/restores pack (`POST /archive|/restore`).

**Status:** Implemented-and-verified (contextpacks backend package tests passed). **OpenAPI missing all routes (`OPENAPI-01`).**

## 8. MCP Agent Registration, Connection, and Tool Call

```mermaid
sequenceDiagram
    autonumber
    participant Admin as Workspace admin (web)
    participant REST as Agents REST API
    participant Svc as McpAgentService
    participant DB as PostgreSQL
    participant Client as External MCP client
    participant MCP as /mcp ProtocolServer
    participant Tool as Tool handler → Domain service

    Admin->>REST: POST /workspaces/:ws/agents {catalog, permissions}
    REST->>Svc: Create agent + validate scopes (allowedMcpScopes)
    Svc->>DB: insert agent, permissions, hashed credential
    REST-->>Admin: agent + plaintext rfz_mcp_* token (returned once)
    Client->>MCP: Streamable HTTP initialize + Authorization Bearer token
    MCP->>DB: hash lookup credential; validate agent active, workspace, scopes
    MCP->>DB: record connection + session binding (Mcp-Session-Id)
    MCP-->>Client: initialize result
    Client->>MCP: tools/call referenzo_* + Mcp-Session-Id
    MCP->>MCP: verify session ownership
    MCP->>Tool: dispatch with SessionActor
    Tool->>Svc: domain service call with actor = CapabilitiesFromMcpScopes
    Svc->>DB: authorize + query/tx
    Svc-->>Tool: result
    MCP->>DB: record redacted request event
    MCP-->>Client: MCP tool result
```

**Status:** Implemented-partially-verified (source inspected; `mcp_agents` tests blocked; no external MCP interoperability test). Scope inconsistencies `MCP-01`.

## 9. Observatory and SSE Workflow

1. MCP agent requests/tool calls emit `McpRequestEvent` and connection events (redacted).
2. Frontend `UsagePage`/`ObservatoryPage` calls REST `/workspaces/:ws/observatory/activity` and `/summary`.
3. `useObservatoryStream` opens SSE `/workspaces/:ws/observatory/events`; server supports `Last-Event-ID` replay, heartbeats, and scoped grant space filtering.
4. `StaleConnectionReaper` periodically marks stale connections (threshold) and prunes activity past retention.

**Status:** Implemented-partially-verified (backend observability tests blocked; frontend lint warnings in hook; no runtime SSE verification). Frontend lint has warnings around refs/effects in `useObservatoryStream`.

## 10. Asset Metadata Lifecycle

1. `POST /assets` creates metadata (`storage_key`, filename, MIME, size, SHA256); no binary content uploaded.
2. Content may reference asset; `context_asset_references` tracks usage.
3. `DELETE /assets/:assetId` archives or hard-deletes; hard delete blocked when referenced.
4. `POST /assets/:assetId/restore` restores archived asset.

**Status:** Metadata-only implemented-partially-verified; binary storage/upload/download **Planned**; scoped grants not applied (`AUTHZ-01`).

## 11. Workflow Verification Summary

| Workflow | Status | Main Blockers |
|---|---|---|
| Web auth lifecycle | Implemented-partially-verified | Backend DB suites blocked (`TEST-01`), SMTP runtime unverified |
| Workspace invite/accept | Implemented-partially-verified | DB suites blocked, email delivery unverified |
| Context authoring/verification | Implemented-partially-verified | Scoped grants bypass in CRUD (`AUTHZ-01`), RBAC defects (`RBAC-02`/`03`) |
| Human proposal approval apply | Implemented-partially-verified | `proposals` tests blocked (`TEST-01`) |
| Retrieval | Implemented-partially-verified | DB suites blocked; scoped grants applied |
| Context packs | Implemented-and-verified (backend pkg tests) | OpenAPI missing (`OPENAPI-01`) |
| Desktop OAuth backend/Go client | Implemented-partially-verified | `desktopauth` tests blocked; cancellation runtime unverified |
| Desktop authenticated UI/API | **Broken** | `DESKTOP-01` |
| MCP agent connection/tool call | Implemented-partially-verified | `mcp_agents` tests blocked; no external client test; `MCP-01` |
| Observatory/SSE | Implemented-partially-verified | Backend DB tests blocked; runtime unverified |
| Billing/checkout | **Mock-placeholder** | No backend (`FE-02`) |
