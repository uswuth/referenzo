# Git Branch Naming Rules

Mandatory rules for creating Git branches in Referenzo.

## Format

```text
<type>/<short-slug>
```

Allowed types: `feat`, `fix`, `refactor`, `chore`, `docs`, `test`, `ci`, `perf`.

## Rules

1. **Keep it short and professional:** Use lowercase `kebab-case`, **2–4 words max** after the prefix (aim for ≤ 30 characters total).
2. **Do not expose sensitive or verbose details:** Never put full task descriptions, security/audit finding details, vulnerability names, internal secrets, or long explanations in branch names.
3. **Prefer neutral, optimal scopes:** Name the area or high-level intent, not the implementation steps or bug specifics. Anyone viewing the branch list should see clean organization without sensitive context leaking.
4. **No redundant words:** Avoid filler like `update-`, `implement-`, `for-the-`, `and-`, `new-`, `wip-`, or dates.

## Examples

| Avoid (verbose / exposes details) | Use instead |
| --- | --- |
| `fix/auth-token-bypass-in-middleware-and-nil-workspace-check` | `fix/auth-checks` |
| `feat/add-dynamic-mcp-agent-avatar-with-dashboard-icons` | `feat/agent-avatars` |
| `refactor/move-actor-type-out-of-context-spaces-into-security` | `refactor/security-layer` |
| `ci/cache-staticcheck-and-govulncheck-binaries-in-github-actions` | `ci/workflow-cache` |
| `docs/create-frontend-component-standards-and-agent-rules` | `docs/component-standards` |

## Commit Messages

Apply the same clean, professional standard to every commit: short, neutral title and structured details in the body.

```bash
git commit -m "<type>(<scope>): <short neutral title>" -m "<details, bullet list, and refs>"
```

### Rules

1. **Title (`-m` #1):**
   - Use Conventional Commits: `<type>(<scope>): <short summary>` (or `<type>: <short summary>` when no narrow scope applies).
   - Keep it concise (**≤ 50–72 characters**), imperative mood, lowercase, no trailing period.
   - Same privacy/clarity standard as branches: do not cram implementation specifics, audit findings, or sensitive details into the title.
2. **Description (`-m` #2):**
   - Put the context, change listing (bullet points), verification notes, and issue/PR references here.
   - Use clear bullet points (`- ...`) so history is scannable without bloating the subject line.
   - Never include secrets, tokens, or credentials.

### Example

```bash
git commit \
  -m "ci(backend): cache pinned analysis tools" \
  -m "- Enable explicit Go module/build caching in setup-go
- Cache staticcheck and govulncheck binaries in ~/go/bin
- Pin tool versions in job env to keep cache keys in sync

Refs: backend-ci, backend-postgres-ci"
```
