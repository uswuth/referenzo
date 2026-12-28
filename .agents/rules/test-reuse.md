---
description: Reuse shared test helpers, config builders, and fixtures across test files instead of duplicating boilerplate setup blocks.
---

# Test Helper & Config Reuse Rules

Always reuse shared test setup, configuration blocks, fixtures, and helpers instead of rewriting identical boilerplate in every test file.

## Core Principles

1. **Inspect before writing:** Before creating or extending a test file, search the same package/feature (and nearby shared test utilities) for existing helpers, config structs, fake doubles, and server builders.
2. **Reuse config blocks:** Do not copy-paste large config literals (e.g., `server.Config`, `auth.Config`, `QueryClient` setup, or Vitest/mock configs) across test files. Extract or reuse a builder function with sensible defaults and override support (options struct or mutator callback).
3. **Reuse setup & transport helpers:** Centralize repeated test harness code:
   - App/server bootstrap and health-wait helpers
   - HTTP/JSON request helpers and cookie/header helpers
   - Database/SQLite/temp-dir initialization and cleanup
   - Shared fakes, mock stores, browser openers, and fixture factories
   - Custom assertion helpers
4. **Scope helpers appropriately:**
   - **Go (same package):** Put shared helpers in `test_helpers_test.go` (or `<domain>_test_helpers_test.go` when large).
   - **Go (cross-package / cross-module):** Reuse exported builders where boundaries allow, or keep a minimal local helper that delegates to the shared factory rather than duplicating full config structs.
   - **Frontend (Vitest / React):** Put shared render wrappers (e.g., `QueryClientProvider`), mock bindings, and fixture factories in a shared test helper module rather than redefining them in each `*.test.ts(x)` file.
5. **Preserve test isolation:** Reusing builders must not introduce shared mutable state. Every test still gets its own isolated temp directory, database, ephemeral port, mock instance, and automatic cleanup (`t.Cleanup` / `afterEach`).
6. **Stay pragmatic:** Extract genuinely repeated setup/config blocks (2+ uses or large config literals). Do not build heavy generic test frameworks for trivial one-line assertions.
