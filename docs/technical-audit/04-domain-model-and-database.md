# 04 — Domain Model and Database

## 1. Database Platform and Migration Pipeline

- **Engine:** PostgreSQL only. `backend/internal/platform/database/database.go` (`ResolveAdapter`) returns `PostgresAdapter{}` or an error (`DATABASE_URL is required (PostgreSQL is the only supported database)`). No SQLite dialector exists in the runtime path.
- **ORM:** GORM (`gorm.io/gorm`) with `SkipDefaultTransaction: true`, `PrepareStmt: true`, configured pool.
- **Migration entry point:** `database.Migrate(db, models...)` in `database.go`:
  1. `db.AutoMigrate(models...)` for base GORM models registered in `container.go`.
  2. `ApplyP0Schema(db)` — idempotent PostgreSQL constraints, triggers, and backfill (`p0_schema.go`).
  3. `ApplyObservatoryContextSpaceSchema(db)` — observatory/context-space additions (`observatory_schema.go`).
  4. `ApplyP7Schema(db)` — P7 additions (`p7_schema.go`).
  5. `ApplyContextPacksSchema(db)` — context pack tables/constraints (`context_packs_schema.go`).
- **Execution policy:** `Migrate` is only called from `cmd/migrate` or test setup, never on server startup (per comment in `database.go`).
- **OpenAPI/docs drift:** README states Goose + SQLite; OverviewPanel states "GORM pure-Go driver with Goose migrations". Neither is correct (`DOC-01`). Taskfile's "GORM AutoMigrate" description is accurate for base models but does not mention the raw DDL steps.

### P0 Validation / Test Blocker

`p0_schema.go` contains a post-backfill validation step (around lines 767–783) that verifies baseline consistency (e.g., every context node has baseline revision). On the shared `referenzo_test` database this currently fails with:

```
p0 schema step post_backfill_validation failed: ERROR: post-backfill validation failed: context_nodes=468 but baseline revisions=447
```

This blocks DB-backed test suites (`TEST-01`) and indicates the shared test database contains dirty/unbackfilled or externally mutated data. The audit did not reset or mutate it.

## 2. Tables (Observed Model `TableName` Implementations and Raw DDL)

### 2.1 Identity, Account, Auth, Sessions

| Table | Purpose / Notes |
|---|---|
| `users` | Primary user record, status (active/suspended/deleted), primary email linkage, credential version |
| `user_credentials` | Argon2id password hash and credential metadata |
| `user_emails` | Email addresses, verification state, primary flag |
| `email_verifications` | Verification tokens/state |
| `password_reset_tokens` | Password reset tokens (1h expiry, revokes sessions on reset) |
| `external_identities` | External identity links (table exists; no external IdP flow observed) |
| `authentication_events` | Auth event audit trail |
| `sessions` | Server-side session records bound to JWT access tokens; absolute TTL, credential version, client context |
| `refresh_tokens` | Rotating refresh tokens, family/reuse metadata, web/desktop isolation |
| `session_devices` | Device metadata for sessions |
| `desktop_auth_transactions` | OAuth PKCE transaction records for desktop login (state, challenge, binding, code, status/expiry) |
| `user_profiles` | Profile data |
| `user_addresses` | Address data |

### 2.2 Geography Reference Data

`countries`, `states`, `cities`, `counties`, `postal_codes`, `timezones`, `country_timezones`, `country_calling_codes`, `geo_imports`.

Seed/import paths exist under `backend/cmd/geo-import` and `cmd/seed`; not executed during audit.

### 2.3 Workspaces and Membership

| Table | Purpose |
|---|---|
| `workspaces` | Workspace record |
| `workspace_members` | Membership with `is_owner`, `role`, `status` used by `ActorFromWorkspaceMembership` |
| `workspace_invitations` | Email invitations, acceptance requires verified matching email |

### 2.4 Context Spaces

| Table | Purpose |
|---|---|
| `context_spaces` | Space lifecycle/status, global context content |
| `context_graphs` | Graph per directive (master-node semantics) |
| `context_nodes` | Hierarchical nodes: content, position, lifecycle status, verification state, base version/revision |
| `context_node_revisions` | Revision history (baseline revisions validated by P0) |
| `context_directives` | Directives and status |
| `context_relationships` | Typed edges between nodes (cycle/self-loop validation in service) |
| `context_assets` | Metadata-only assets (`storage_key`, filename, MIME, size, SHA256, status) |
| `context_asset_references` | References from content to assets; blocks hard delete when referenced |
| `context_provenance_records` | Provenance entries tied to node revisions |
| `context_verification_records` | Verification history (proposed/verified/rejected) |
| `context_access_grants` | Scoped allow/deny grants (principal, resource scope, effect) |
| `context_retrieval_decisions` | Retrieval audit records |
| `context_retrieval_items` | Items returned in a retrieval decision |
| `context_change_proposals` | Approval-gated proposals with target, payload, base version, status, expiry |

### 2.5 Context Packs

| Table | Purpose |
|---|---|
| `context_packs` | Pack configuration per context space |
| `context_pack_versions` | Immutable snapshots with canonical digest/staleness metadata |
| `context_pack_node_refs` | Node references in a pack version |
| `context_pack_relationship_refs` | Relationship references |
| `context_pack_asset_refs` | Asset references |
| `context_pack_directive_refs` | Directive references |

### 2.6 MCP Agents and Observatory

| Table | Purpose |
|---|---|
| `mcp_agent_catalog` | Catalog of agent types/icons |
| `mcp_agents` | Registered workspace agents, status, metadata |
| `mcp_agent_profiles` | Agent profile/config |
| `mcp_credentials` | Hashed MCP credentials, rotation/revocation |
| `mcp_permissions` | Agent permission scopes |
| `mcp_connection_events` | Connection lifecycle events |
| `mcp_agent_connections` | Active/past MCP sessions/connections |
| `mcp_request_events` | Tool/resource request telemetry for observatory |

## 3. Entity-Relationship Overview

```mermaid
erDiagram
    USERS ||--o{ USER_EMAILS : has
    USERS ||--|| USER_CREDENTIALS : has
    USERS ||--|| USER_PROFILES : has
    USERS ||--o{ USER_ADDRESSES : has
    USERS ||--o{ SESSIONS : authenticates
    SESSIONS ||--o{ REFRESH_TOKENS : rotates
    SESSIONS ||--o| SESSION_DEVICES : records
    USERS ||--o{ DESKTOP_AUTH_TRANSACTIONS : initiates

    USERS ||--o{ WORKSPACE_MEMBERS : joins
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
    WORKSPACES ||--o{ WORKSPACE_INVITATIONS : invites
    WORKSPACES ||--o{ MCP_AGENTS : registers
    MCP_AGENTS ||--o{ MCP_PERMISSIONS : granted
    MCP_AGENTS ||--o{ MCP_CREDENTIALS : authenticates
    MCP_AGENTS ||--o{ MCP_AGENT_CONNECTIONS : connects
    MCP_AGENT_CONNECTIONS ||--o{ MCP_REQUEST_EVENTS : logs

    WORKSPACES ||--o{ CONTEXT_SPACES : owns
    CONTEXT_SPACES ||--o{ CONTEXT_DIRECTIVES : contains
    CONTEXT_DIRECTIVES ||--o{ CONTEXT_GRAPHS : structures
    CONTEXT_GRAPHS ||--o{ CONTEXT_NODES : contains
    CONTEXT_NODES ||--o{ CONTEXT_NODE_REVISIONS : versions
    CONTEXT_NODES ||--o{ CONTEXT_PROVENANCE_RECORDS : provenanced_by
    CONTEXT_NODES ||--o{ CONTEXT_VERIFICATION_RECORDS : verified_by
    CONTEXT_GRAPHS ||--o{ CONTEXT_RELATIONSHIPS : links
    CONTEXT_SPACES ||--o{ CONTEXT_ASSETS : stores_metadata
    CONTEXT_ASSETS ||--o{ CONTEXT_ASSET_REFERENCES : referenced_by
    CONTEXT_SPACES ||--o{ CONTEXT_ACCESS_GRANTS : grants
    CONTEXT_SPACES ||--o{ CONTEXT_CHANGE_PROPOSALS : proposes
    CONTEXT_SPACES ||--o{ CONTEXT_RETRIEVAL_DECISIONS : retrieves
    CONTEXT_RETRIEVAL_DECISIONS ||--o{ CONTEXT_RETRIEVAL_ITEMS : includes
    CONTEXT_SPACES ||--o{ CONTEXT_PACKS : publishes
    CONTEXT_PACKS ||--o{ CONTEXT_PACK_VERSIONS : snapshots
    CONTEXT_PACK_VERSIONS ||--o{ CONTEXT_PACK_NODE_REFS : contains
    CONTEXT_PACK_VERSIONS ||--o{ CONTEXT_PACK_RELATIONSHIP_REFS : contains
    CONTEXT_PACK_VERSIONS ||--o{ CONTEXT_PACK_ASSET_REFS : contains
    CONTEXT_PACK_VERSIONS ||--o{ CONTEXT_PACK_DIRECTIVE_REFS : contains
```

## 4. Data Integrity and Domain Constraints

Evidence from schema files/services:

- **P0 schema** adds PostgreSQL constraints, triggers, and backfill for context nodes/revisions/directives/graphs/etc. Includes post-backfill validation that fails on inconsistent shared test data.
- **Nodes:** revisions tracked in `context_node_revisions`; lifecycle transitions enforce master-node lifecycle locks, archived parent/child rules, directive/space archive guards; restore capability bug (`RBAC-02`).
- **Relationships:** service validates self-loops and cycles; relationship endpoints are graph-scoped; authorization currently global-only (`AUTHZ-01`).
- **Assets:** metadata-only; hard delete blocked if referenced in `context_asset_references`; archive/restore supported. No binary storage service or upload/download endpoint found.
- **Provenance:** node revision foreign key validated before record creation.
- **Verification:** history/propose/decide/queue; human-only decision enforced in service; agent actor rejected for decide; queue is filtered by scoped access grants.
- **Proposals:** proposal creation idempotent; approval runs in transaction with graph lock and re-checks base version, expiry, archive state, and scoped permissions before applying mutations; writes revisions/provenance. Reject/cancel flows exist.
- **Retrieval:** read-only `RepeatableRead` authorization snapshot; audit rows written separately in short RW transaction.
- **Context packs:** snapshots immutable; snapshot creation uses advisory lock + `RepeatableRead`; canonical digest and staleness computed; delivery/list resolve scoped grants with deny-wins, cross-field redaction, and filtered/empty suppression.
- **Access grants:** `context_access_grants` supports scoped principal/resource/effect with deny-wins evaluation in consumer paths, but CRUD services bypass scoped checks (`AUTHZ-01`).

## 5. Authorization Data Model (Capabilities)

Core capability constants (`model_capability.go`):

- Workspace: `workspace.read`, `workspace.create`, `workspace.update`, `workspace.archive`.
- Administrative: `permissions.manage`, `agents.read`, `agents.manage`, `credentials.manage`.
- Context space/domain: `context_space.read`, `context_space.create`, `context_space.update`, `context_space.archive`, `context_space.restore`, `directive.read`, `directive.archive`, `directive.restore`, `canvas.node.hard_delete`, `verification.decide`.
- Additional domain capabilities registered/used across services: `directive.create`, `directive.update`, `canvas.read`, `canvas.edit`, `canvas.node.create`, `canvas.node.update`, `canvas.node.delete`, `canvas.node.archive`, `canvas.node.restore`, `canvas.node.move`, `relationship.read/create/update/delete`, `asset.read/create/update`, `canvas.asset.add/remove`, `provenance.read/record`, `verification.read/propose/decide`, `context.retrieve`, `retrieval.explain.read`, `proposal.create/read/cancel`, pack capabilities (`CapPackWrite` aliased to `canvas.node.update`).

Administrative capabilities (denied to collaborators and not mapped from MCP scopes): `workspace.create`, `workspace.update`, `workspace.archive`, `permissions.manage`, `agents.manage`, `credentials.manage`, `canvas.node.hard_delete`, `context_space.archive`, `context_space.restore`, `directive.archive`, `directive.restore`. **`verification.decide` is not administrative.**

Default capability sets:

- Viewer: read-only workspace/agents read, context space/directive/canvas/relationship/asset/provenance/verification read, `context.retrieve`, `retrieval.explain.read`? (viewer list observed: workspace.read, agents.read, context_space.read, directive.read, canvas.read, relationship.read, asset.read, provenance.read, verification.read, context.retrieve).
- Collaborator: viewer set plus write/update/create/delete/archive/restore/move capabilities for content, provenance record, verification propose **and decide**, proposal create/read/cancel, `retrieval.explain.read`; excludes all administrative capabilities.
- Workspace admin: bypasses capability checks in `Authz.Authorize` (`AUTHZ-02` info).
- MCP agent: `CapabilitiesFromMcpScopes(scopes)`; never grants administrative capabilities or `verification.decide`.

## 6. Data Access Patterns and Risks

| Area | Observation |
|---|---|
| Transactions | Proposals and retrieval/pack snapshot paths use explicit transactions/locks; other CRUD uses repository queries |
| Global statements | Database queries are generally workspace/space/graph scoped in WHERE clauses; idempotency/digest logic in packs |
| Test hygiene | Shared `referenzo_test` database mutated across suites without reset/isolation (`TEST-01`) |
| Migration safety | `database.Migrate` runs AutoMigrate + idempotent DDL; no migration version table or down migrations; relies on idempotency and validation steps |
| Data classification | Passwords hashed (Argon2id), MCP credentials hashed, refresh tokens stored with rotation/reuse metadata; SMTP secrets env-only |
