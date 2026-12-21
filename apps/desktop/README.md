# Referenzo Desktop (Wails v3)

This desktop shell wraps the shared React frontend (`apps/frontend/dist`) and embeds the Go Fiber v3 modular monolith (`backend/`) via constructor-based dependency injection.

## Windows Prerequisites

- Go 1.26+
- WebView2 Runtime (pre-installed on Windows 11 and modern Windows 10)
- Wails v3 CLI: `go install github.com/wailsapp/wails/v3/cmd/wails3@latest`

## Commands

Build frontend first:
```powershell
pnpm --dir apps/frontend run build
```

Build desktop binary:
```powershell
cd apps/desktop
go build -o bin/referenzo-desktop.exe .
```

Or use Wails v3 CLI:
```powershell
cd apps/desktop
wails3 build
```
