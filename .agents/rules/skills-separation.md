# Local Skills Separation & Privacy Rules

Mandatory rules for custom AI skills in Referenzo.

## Privacy (Open-Source Repo)

1. **Never commit or push skills:** `.agents/skills/` and `skills-lock.json` are local-only and listed in `.gitignore`.
2. **Keep skills local at `.agents/skills/<skill-name>/`** so agent discovery continues working without publishing them to any remote branch (`main`, `feat/backend`, `feat/frontend`, or sub-branches).
3. **Do not disclose private skill definitions** in PRs, issues, commit messages, or documentation.

## Domain Skill Separation

Use only the skill group matching the active branch and task:

### Backend (`feat/backend`)

- **Go core & architecture:** `go-code-review`, `go-concurrency`, `go-context`, `go-control-flow`, `go-data-structures`, `go-declarations`, `go-defensive`, `go-documentation`, `go-error-handling`, `go-functional-options`, `go-functions`, `go-generics`, `go-interfaces`, `go-linting`, `go-logging`, `go-naming`, `go-packages`, `go-performance`, `go-style-core`, `go-testing`
- **Data & platform:** `postgres-best-practices`, `supabase`, `supabase-postgres-best-practices`, `stripe-best-practices`, `security-and-hardening`

### Frontend (`feat/frontend`)

- **Core stack:** `react`, `react-flow`, `react-hook-form`, `tanstack-query`, `tailwind`, `typescript`, `zod`, `feature-arch`
- **Design system & motion:** `referenzo-m3-expressive`, `material-3`, `emil-design-eng`, `choreograph`, `improve-animations`
- **Composition & performance:** `vercel-composition-patterns`, `vercel-react-best-practices`
- **Testing & QA:** `vitest`, `playwright`, `ui-review`
- **Deprecated (Storybook removed from plan):** `storybook-setup`, `test-stories`, `write-stories` — do not use for new frontend work.

### Shared / MCP

- `create-mcp-app`, `convert-web-app`, `migrate-oai-app`
