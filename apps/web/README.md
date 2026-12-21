# Web Target

The standalone browser build reuses `apps/frontend` directly via Vite+ (`vp build`).
Desktop-specific capabilities stay isolated behind `apps/frontend/src/lib/platform.ts`.

Build the standalone web bundle from the repo root:

```powershell
pnpm --dir apps/frontend run build
```

Output is emitted to `apps/frontend/dist/`.
