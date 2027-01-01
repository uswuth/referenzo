# 08 — MCP Reference

## 1. Overview

Referenzo exposes a **Model Context Protocol** server over **Streamable HTTP** at `/mcp` (outside `/api/v1`). It is implemented in `backend/internal/modules/mcp_agents` and `backend/internal/modules/contextspaces/mcptools`.

Key properties verified in source:

- Per-session isolated MCP server instances using `github.com/modelcontextprotocol/go-sdk/mcp` (`mcp.Server`).
- Session ownership checks using `Mcp-Session-Id`.
- Agent credentials (`rfz_mcp_*`) or `X-MCP-Token`, hashed at rest, default TTL 90 days, rotate/revoke endpoints.
- Auth-failure rate limiting; secret redaction in observability.
- Tools/resources are registered per session bound to `SessionActor` (workspace, agent, space holder, scopes).
- Observatory REST + SSE telemetry and stale-connection reaper.

## 2. Transport and Session Lifecycle

### 2.1 Endpoint and Authentication

- Endpoint: `ALL /mcp` (`container.go:279` mounts `fiberApp.All("/mcp", mcpServer.FiberHandler())`).
- Token extraction (`server_mcp_agents.go:205-209`): `Authorization: Bearer <token>` or `X-MCP-Token: <token>`.
- Token lookup validates hashed credential, agent active status, workspace, and loads agent permission scopes.
- `Mcp-Protocol-Version`, `Mcp-Session-Id`, `X-Request-ID`, and `Last-Event-ID` headers handled.
- `isStreamingMCPPost` distinguishes streaming POSTs.
- Auth failures are rate-limited and recorded.

### 2.2 Sessions

```mermaid
sequenceDiagram
    autonumber
    participant C as MCP Client
    participant P as /mcp handler
    participant A as Agent auth
    participant S as Per-session MCP server
    participant D as Domain services
    participant DB as PostgreSQL

    C->>P: Initialize request + rfz_mcp_* token
    P->>A: Hash token lookup, agent active?, workspace/scope load
    A-->>P: AuthenticatedAgent + scopes
    P->>S: Create/bind session (SessionActor)
    P->>DB: Record connection/request events
    S-->>C: Initialize result + Mcp-Session-Id
    C->>P: tools/call or resources/read + Mcp-Session-Id
    P->>P: Verify session ownership
    P->>S: Dispatch to registered handler
    S->>D: Call service with actor from CapabilitiesFromMcpScopes
    D->>D: Authz.Authorize (capability; scoped grants where supported)
    D->>DB: Transaction / query
    D-->>S: DTO/error
    S-->>C: MCP result/error
    P->>DB: Record request event (redacted)
```

- Sessions bind actor, workspace, and verified context space; `spaceHolder` validates space access in context-space routes/tools.
- Stale connection reaper (`StaleConnectionReaper`): stale threshold default 30m, interval 60s, activity retention 30d (config vars `MCP_STALE_THRESHOLD_MINUTES`, `MCP_REAPER_INTERVAL_SECONDS`, `MCP_REAPER_ENABLED`, `MCP_ACTIVITY_RETENTION_DAYS`).

## 3. Scope Model

### 3.1 Accepted Scopes (`allowedMcpScopes`, `service_mcp_agents.go:72-93`)

- **Bundles:** `context:read`, `context:write`, `nodes:inspect`, `nodes:write`, `assets:read`.
- **Fine-grained:** `context_space.read`, `directive.read`, `context.retrieve`, `canvas.read`, `relationship.read`, `asset.read`, `provenance.read`, `verification.read`, `retrieval.explain.read`, `proposal.create`, `proposal.read`, `proposal.cancel`.
- **Transport invocation:** `mcp:invoke`.

Any other scope string is rejected by `validateAndBuildPermissions` ("Unsupported MCP scope").

### 3.2 Scope → Capability Mapping (`CapabilitiesFromMcpScopes`, `policy_authorization.go:75-137`)

| Scope | Mapped capabilities |
|---|---|
| `context:read` | `workspace.read`, `context_space.read`, `directive.read`, `canvas.read`, `relationship.read`, `asset.read`, `provenance.read`, `verification.read`, `context.retrieve`, `retrieval.explain.read`, `proposal.read` |
| `context:write` | `context_space.create`, `context_space.update`, `canvas.edit`, `proposal.create` |
| `nodes:inspect` | `canvas.read`, `relationship.read`, `provenance.read`, `verification.read` |
| `nodes:write` | `canvas.node.create/update/delete/archive/move`, `relationship.create/update/delete`, `provenance.record`, `verification.propose`, `proposal.create`, `proposal.cancel` |
| `assets:read` | `canvas.read`, `asset.read` |
| Fine-grained recognized | `workspace.read`, `context_space.read/create/update`, `directive.read`, `canvas.read/edit`, `canvas.node.create/update/delete/archive/move`, `relationship.read/create/update/delete`, `asset.read`, `provenance.read/record`, `verification.read/propose`, `context.retrieve`, `retrieval.explain.read`, `proposal.create/read/cancel`, `canvas.asset.add`, `canvas.asset.remove` |

**Invariant enforced by mapping:** MCP scopes never grant administrative capabilities (`agents.manage`, `credentials.manage`, `permissions.manage`, `workspace.update`, `workspace.archive`, `context_space.archive`, `context_space.restore`, `canvas.node.hard_delete`, `verification.decide`, `directive.archive/restore` absent). Agents cannot approve/reject proposals or decide verification.

### 3.3 Scope Contract Inconsistencies (`MCP-01`, Low/Info)

1. `allowedMcpScopes` rejects fine-grained write capabilities that `CapabilitiesFromMcpScopes` maps (`canvas.node.create/update/delete/archive/move`, `relationship.create/update/delete`, `provenance.record`, `verification.propose`, `canvas.asset.add/remove`) and rejects `workspace.read`, `canvas.edit`, `profile` etc. These capabilities are reachable only through bundles (`nodes:write`, `context:write`). API allows only the restricted list; mapping supports more.
2. `mcp:invoke` is accepted by `allowedMcpScopes` but `CapabilitiesFromMcpScopes` has no case for it and grants no capability for it.
3. Tool-level scope enforcement: only `referenzo_whoami` directly checks `auth.hasScope("context:read")` (`server_mcp_agents.go:474-480`). All other tools delegate to services that call `Authz.Authorize` with actor capabilities derived from scopes. There is no centralized per-tool scope check or test matrix asserting each tool's required scopes; a tool with read-only service paths may be callable by an agent whose scopes map to the needed capability via a different bundle, and error semantics depend on service authorization.
4. `validateAndBuildPermissions` accepts `mcp:invoke` alone, resulting in a credential with no effective content capabilities (probably intended as transport-only), but this is undocumented in code/tests.

## 4. Tools

Count: **23 tools** registered per isolated session.

### 4.1 Read / Retrieval Tools (10) — `tools_read_mcptools.go`

| Tool | Purpose |
|---|---|
| `referenzo_list_spaces` | List context spaces accessible to agent |
| `referenzo_list_directives` | List directives in a context space |
| `referenzo_retrieve_context` | Authorization-first retrieval (scoped grants applied) |
| `referenzo_get_node` | Get node details |
| `referenzo_list_nodes` | List nodes in graph/space |
| `referenzo_list_relationships` | List relationships |
| `referenzo_get_asset` | Get asset metadata |
| `referenzo_get_provenance` | Get provenance records |
| `referenzo_get_verification` | Get verification history |
| `referenzo_explain_retrieval` | Retrieve explanation for a retrieval decision |

### 4.2 Context Pack Tools (2) — `tools_contextpacks_mcptools.go`

| Tool | Purpose |
|---|---|
| `referenzo_list_context_packs` | List authorized packs (deny-wins filtering) |
| `referenzo_get_context_pack` | Get pack content/delivery (scoped grant filtering/redaction) |

### 4.3 Proposal Tools (10) — `tools_proposals_mcptools.go`

Submission tools (approval-gated; no direct mutations):

| Tool | Target action |
|---|---|
| `referenzo_propose_create_node` | Create node proposal (`node.create`) |
| `referenzo_propose_update_node` | Update node proposal (requires `base_version`; cannot restore archived nodes) |
| `referenzo_propose_move_node` | Move node proposal (rejects master nodes, cycles, cross-directive moves) |
| `referenzo_propose_archive_node` | Archive node proposal |
| `referenzo_propose_create_relationship` | Create relationship proposal |
| `referenzo_propose_delete_relationship` | Delete relationship proposal |
| `referenzo_propose_verification` | Submit verification proposal |

Management tools:

| Tool | Purpose |
|---|---|
| `referenzo_list_proposals` | List proposals visible to agent |
| `referenzo_get_proposal` | Get proposal detail (own only for agents) |
| `referenzo_cancel_proposal` | Cancel own proposal (agent cannot approve/reject) |

### 4.4 Identity Tool (1) — `server_mcp_agents.go:474`

| Tool | Purpose |
|---|---|
| `referenzo_whoami` | Returns authenticated agent identity; **only tool with explicit direct `hasScope("context:read")` check** |

## 5. Resources

Three resource templates (`resources_mcptools.go`):

| Name | Purpose |
|---|---|
| `Context Space Manifest` | Resource representation of a context space manifest |
| `Context Directive` | Resource representation of a directive |
| `Context Node` | Resource representation of a node |

Resource reads use the same service authorization and scoped grant filtering where applicable; space holder validates context space access.

## 6. MCP Agent Management API (REST)

See `07-api-reference.md` §2.16. High-level behaviors:

- Register agent: chooses catalog type/slug, creates `McpAgent`, credential (hashed token returned once), default permissions.
- Permissions update validated against `allowedMcpScopes`.
- Rotate credential issues new token and invalidates prior; revoke disables agent and credentials.
- Connections/activity/summary endpoints use observatory event storage per agent/workspace.
- `GET /agent-catalog/:slug/icon` serves catalog icons.

## 7. Observatory and Telemetry

- Events recorded: connection events and request events (tool/resource calls, outcomes, durations, correlation IDs, redacted secrets).
- REST: `/workspaces/:workspaceId/observatory/activity`, `/summary`, `/events`.
- SSE stream: supports `Last-Event-ID` replay (`observatory_controller.go:184`), heartbeats, event publication; space filtering uses scoped access grants.
- Reaper marks stale connections and prunes activity per retention settings.
- Frontend consumes observatory REST + SSE (`ObservatoryPage`, `useObservatoryStream`, `UsagePage`).

## 8. Error Handling and Security

- Dedicated MCP error helpers (`errors_mcptools.go`) map domain errors to MCP tool errors without leaking internals.
- Secret redaction applies to observability events for credentials/tokens.
- Auth failures rate-limited; session ownership checked via `Mcp-Session-Id`.
- Agents cannot approve/reject proposals or decide verification; node mutations by agents require human approval via proposals (approval sets `needs_review`).
- Context pack writes are human-only (`requireHuman`), though MCP tools only list/get packs.

## 9. Verification Status and Findings

| Item | Status |
|---|---|
| MCP agent package tests | Blocked by shared `referenzo_test` P0 validation (`TEST-01`); source-reviewed only |
| Protocol/tool runtime | Not executed against an MCP client during audit |
| `MCP-01` | Scope allowlist/mapping/tool-check inconsistency (Low/Info) |
| `AUTHZ-01` | MCP tool calls that hit CRUD services inherit global-authz-only behavior; retrieval/pack tools use scoped grants |
| `AUTHZ-02` | Workspace admins bypass capabilities; agent authz remains capability-restricted |

## 10. Recommended MCP Follow-Ups

1. Define one canonical scope registry and derive `allowedMcpScopes` and `CapabilitiesFromMcpScopes` from it; decide whether `mcp:invoke` is required in addition to content scopes.
2. Add per-tool required-scope metadata and tests asserting denied/allowed matrix.
3. Add MCP integration tests with an isolated database and real client handshake, session ownership, SSE replay, and rate limiting.
4. Document resource templates and auth flows in an MCP-specific reference.
