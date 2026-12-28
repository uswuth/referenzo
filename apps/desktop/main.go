package main

import (
	"context"
	"log/slog"
	"os"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"referenzo/backend/pkg/server"
	"referenzo/desktop/internal/auth"
)

func main() {
	cfg := server.LoadConfig()

	backend, err := server.New(cfg)
	if err != nil {
		slog.Error("failed to initialize embedded backend", "error", err)
		os.Exit(1)
	}

	go func() {
		if serveErr := backend.Start(); serveErr != nil {
			backend.LogError("embedded backend exited", serveErr)
		}
	}()

	desktopService := NewAppService(cfg)

	apiBaseURL := os.Getenv("REFERENZO_API_BASE_URL")
	if apiBaseURL == "" {
		apiBaseURL = "http://" + cfg.Address() + "/api/v1"
	}
	webBaseURL := os.Getenv("REFERENZO_WEB_BASE_URL")
	if webBaseURL == "" {
		webBaseURL = "http://127.0.0.1:5173"
	}
	allowLoopbackHTTP := os.Getenv("REFERENZO_DEV_LOOPBACK_HTTP") != "false" && cfg.Env == "development"

	authService, err := auth.NewDesktopAuthService(auth.Config{
		ClientID:                  auth.DefaultClientID,
		APIBaseURL:                apiBaseURL,
		WebBaseURL:                webBaseURL,
		AllowInsecureLoopbackHTTP: allowLoopbackHTTP,
	}, nil, nil, nil)
	if err != nil {
		slog.Error("failed to initialize desktop auth service", "error", err)
		os.Exit(1)
	}
	authBinding := NewDesktopAuthBinding(authService)

	wailsApp := application.New(application.Options{
		Name:        "Referenzo",
		Description: "Referenzo Desktop Development Shell",
		Services: []application.Service{
			application.NewService(desktopService),
			application.NewService(authBinding),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(os.DirFS("../frontend/dist")),
		},
		OnShutdown: func() {
			authService.CancelLogin()
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if shutdownErr := backend.Shutdown(ctx); shutdownErr != nil {
				backend.LogError("failed to shutdown embedded backend", shutdownErr)
			}
		},
	})

	wailsApp.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:  "Referenzo — Dev Validation Console",
		Width:  1280,
		Height: 800,
		URL:    "/",
	})

	if err := wailsApp.Run(); err != nil {
		slog.Error("wails application exited with error", "error", err)
		os.Exit(1)
	}
}
