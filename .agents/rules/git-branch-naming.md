# Git Branch & Workflow Rules

Keep branching simple. Reuse the two domain branches instead of creating new unique branches for every task.

## Branches

```text
main
 ├── feat/backend    (all backend work — reused continuously)
 └── feat/frontend   (all frontend work — reused continuously)
```

1. **Backend tasks** (Go, DB, migrations, API, middleware, auth): work on `feat/backend`.
2. **Frontend tasks** (React, TypeScript, UI, routing, state, tests): work on `feat/frontend`.
3. **Never leave dead task branches** — reuse `feat/backend` and `feat/frontend`.
4. **Never mix** unrelated backend and frontend changes on the same branch.

## Issue-First Workflow

- Create a GitHub Issue for every feature, implementation task, or bug fix.
- Reference it in commit messages and PRs (`Refs: #<number>` or `Closes: #<number>`).

## Backend + Frontend Tasks

When a task needs changes in **both** backend and frontend, do **one domain at a time**:

1. **Plan first:** Write one implementation plan covering both backend and frontend scope, API contracts, and the GitHub Issue(s).
2. **Backend first (`feat/backend`):**
   - Switch to `feat/backend` and pull latest.
   - Implement, run tests/vet/build, then **commit and push** to `origin`.
3. **Switch & sync to Frontend (`feat/frontend`):**
   - Never switch with uncommitted changes.
   - Switch to `feat/frontend`, pull latest, and pull/merge `feat/backend` so API contracts match.
   - Read the GitHub Issue before coding.
4. **Frontend next (`feat/frontend`):**
   - Implement, run typecheck/lint/tests/build, then **commit and push** to `origin`.
5. **Same cycle every time:** `Issue → Plan → Branch → Implement → Verify → Commit & Push → Review/Merge`.
6. **Merge to `main`:** Only merge into `main` once **both** `feat/backend` and `feat/frontend` pass all checks (tests, lint, typecheck, build, CI).

## Commit Messages

```bash
git commit -m "<type>(<scope>): <short neutral title>" -m "<details, bullet list, and Refs: #issue>"
```

- Keep the title concise (≤ 72 chars), imperative, lowercase, no trailing period.
- Put bullet points, verification notes, and issue references in the body.
- Never include secrets, tokens, or credentials.
