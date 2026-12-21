package main

import (
	"context"
	"log/slog"
	"os"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"referenzo/backend/pkg/server"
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

	wailsApp := application.New(application.Options{
		Name:        "Referenzo",
		Description: "Referenzo Desktop Development Shell",
		Services: []application.Service{
			application.NewService(desktopService),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(os.DirFS("../frontend/dist")),
		},
		OnShutdown: func() {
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
