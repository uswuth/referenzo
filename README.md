# Referenzo

Initial development environment and architecture baseline for **Referenzo**. This phase validates the frontend, Go backend, database, migrations, API contracts, background tasks, web build, and Wails v3 desktop integration without implementing product features yet.

## Stack

- **Frontend**: React 19, TypeScript 7, **Vite+** (`vp`), pnpm, Tailwind CSS v4, shadcn/ui conventions, Lucide icons, TanStack Query, Zustand, Zod
- **Backend**: Go 1.26, Fiber v3, GORM, pure-Go SQLite (`glebarez/sqlite` / `modernc.org/sqlite`), Goose v3 versioned SQL migrations, UUIDs, standard `log/slog`, `go-playground/validator/v10`, OpenAPI 3.1
- **Desktop**: Wails v3 (`github.com/wailsapp/wails/v3`) wrapping the shared React frontend and embedded Go backend
- **Web**: Standalone browser build from `apps/frontend` using Vite+
