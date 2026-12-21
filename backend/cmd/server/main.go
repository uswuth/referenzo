package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"referenzo/backend/internal/app"
	"referenzo/backend/internal/platform/config"
)

func main() {
	cfg := config.Load()

	application, err := app.New(cfg)
	if err != nil {
		slog.Error("failed to initialize application", "error", err)
		os.Exit(1)
	}

	serverErr := make(chan error, 1)
	go func() {
		serverErr <- application.Start()
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	select {
	case err := <-serverErr:
		if err != nil {
			application.Logger.Error("server exited with error", "error", err)
			os.Exit(1)
		}
	case sig := <-stop:
		application.Logger.Info("received shutdown signal", "signal", sig.String())
	}

	ctx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()

	if err := application.Shutdown(ctx); err != nil {
		application.Logger.Error("graceful shutdown encountered errors", "error", err)
		os.Exit(1)
	}
}
