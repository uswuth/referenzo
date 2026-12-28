# Product Vocabulary & UI Naming Rules

Mandatory rules for **user-facing UI text, labels, navigation, badges, and microcopy** in Referenzo.

## Scope

- Applies **strictly to visual, user-facing language** (navigation labels, headings, buttons, badges, tooltips, empty states, status pills, consent screens, window titles).
- **Does not** require renaming files, folders, routes, TypeScript types, API contracts, database tables, or backend symbols.
- Do not silently rename published MCP tool names or API contracts.

## Core Principles

1. **One canonical word per concept:** Reuse the registry below instead of mixing synonyms (e.g., never alternate between `Agent`, `Bot`, `Client`, and `Integration` for the same entity).
2. **Concise & domain-aligned:** Prefer one meaningful word (`Spaces`, `Agents`, `Observatory`) over generic CRUD phrasing or verbose technical descriptions.
3. **Plain user language:** Do not expose internal implementation details (e.g., `Argon2id`, `HttpOnly Cookie + CSRF`, `OAuth PKCE`) in user-facing UI badges or subtitles.
4. **Honesty over speculation:** Never introduce UI labels for concepts that lack backing domain models (e.g., do not surface `Directive` or `Asset` in navigation or empty states until those models exist).
5. **Preserve clarity:** Distinctive vocabulary comes from semantic precision, not obscure jargon or artificial spellings.

## Canonical UI Vocabulary Registry

| Term | Definition | Domain | UI Usage | Restrictions | Related terms |
|---|---|---|---|---|---|
| **Workspace** | Top-level boundary owning members, spaces, and agents. | Core | Workspace switcher, breadcrumb, settings | Do not use for a project folder or a single Space. | Space, Member, Agent |
| **Space** | Independent knowledge domain inside a workspace with its own graph. | Context | Sidebar nav (`Spaces`), pickers *(may say `Context Spaces` in onboarding/empty states)* | Never call it a "folder," "repo," or "project." | Graph, Node |
| **Graph** | The 1:1 structural map of nodes inside a single Space. | Context | Canvas title, version badge | Do not use interchangeably with `Space`. | Space, Node |
| **Node** | Single hierarchical knowledge item inside a Graph (`requirement`, `documentation`, `design`, `rule`, `reference`, `feature`). | Context | Canvas items, inspector panel, search results | Avoid generic "item" or "card" for stored knowledge. | Graph, Rule, Reference |
| **Agent** | Registered external AI client identity allowed to connect to a workspace via MCP. | MCP | `Agents` nav, registration dialog, detail header | Do not call it a "Bot," "Client," or "Integration." | Connection, Credential, Scope |
| **Connection** | Active or historical live MCP session opened by an Agent. | MCP | Status pills, Observatory table, disconnect actions | Distinct from `Agent` (one Agent can have many Connections). | Agent, Trace |
| **Key** *(concept: **Credential**)* | The `rfz_mcp_*` secret authenticating an Agent. | Security | Action buttons (`Rotate key`, `Revoke key`), copy modal, expiry badge | Never call it an "API Password" or "Token." | Agent, Scope |
| **Access** *(concept: **Scope**)* | Capability boundary granted to an Agent (read spaces, inspect nodes, search). | Security | Permission toggles, consent summary | Never imply scopes grant admin or billing rights. | Agent, Key |
| **Observatory** | Real-time operational view of Agent connections, requests, latency, and errors. | Observability | Primary nav item (`Observatory`), page title | Do not use for static account audit logs or general dashboard charts. | Trace, Connection, Agent |
| **Trace** *(or **Activity**)* | Single recorded MCP request lifecycle event (method, tool, outcome, duration). | Observability | Observatory feed, row drawer | Avoid calling structured, correlated events "Logs." | Observatory, Connection |
| **Desktop Session** | Native desktop app's OAuth-backed sign-in state. | Auth | Desktop sign-in card, consent screen | Do not reuse `Connection` here; reserve it for MCP agents. | Authorize, Sign in |

## Status Vocabulary

Use one consistent word per state across all UI surfaces:

- **Agent states:** `Idle` · `Connected` · `Disconnected` · `Revoked`
- **Connection states:** `Connecting` · `Connected` · `Closed` · `Timed out`
- **Trace / Request outcomes:** `Succeeded` · `Rejected` · `Failed` · `Cancelled`

## UI Copy Guardrails

- Window title: use `Referenzo` (never dev labels like `Dev Validation Console`).
- Auth screens: describe user intent (`Sign in to continue to your workspace`), not crypto or cookie mechanics.
- Desktop auth copy: `Desktop Session` + `Credentials stay in your system keychain.` (avoid `OAuth PKCE` / `native desktop runtime`).
- Consent badges: use `Awaiting approval` over `Pending approval`.

## Governance

Before introducing a new UI term:

1. Check this registry for an existing canonical term.
2. Verify it does not collide with another concept in the table.
3. Add the new term here with all six columns before using it across UI surfaces.
