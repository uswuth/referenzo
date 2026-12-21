package app

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/gofiber/fiber/v3"
	"github.com/goioc/di"
	"gorm.io/gorm"

	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
)

type Application struct {
	Config config.Config
	Logger *slog.Logger
	DB     *gorm.DB
	Fiber  *fiber.App
}

func New(cfg config.Config) (*Application, error) {
	containerMu.Lock()
	defer containerMu.Unlock()

	return initializeContainer(cfg)
}

func (a *Application) Start() error {
	a.Logger.Info("starting server",
		"address", a.Config.Address(),
		"env", a.Config.Env,
		"version", a.Config.AppVersion,
		"driver", a.Config.DBDriver,
	)
	return a.Fiber.Listen(a.Config.Address())
}

func (a *Application) Shutdown(ctx context.Context) error {
	containerMu.Lock()
	defer containerMu.Unlock()

	a.Logger.Info("shutting down application")

	var firstErr error
	if err := a.Fiber.ShutdownWithContext(ctx); err != nil && firstErr == nil {
		firstErr = fmt.Errorf("shutdown fiber: %w", err)
	}
	if err := database.Close(a.DB); err != nil && firstErr == nil {
		firstErr = fmt.Errorf("close database: %w", err)
	}

	di.Close()
	return firstErr
}
