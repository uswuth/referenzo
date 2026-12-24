package app

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/gofiber/fiber/v3"
	"github.com/goioc/di"
	"gorm.io/gorm"

	mcpagents "referenzo/backend/internal/modules/mcp_agents"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/platform/logger"
)

type Application struct {
	Config       config.Config
	Logger       *slog.Logger
	DB           *gorm.DB
	Fiber        *fiber.App
	Reaper       *mcpagents.StaleConnectionReaper
	reaperStop   context.CancelFunc
	reaperDone   chan struct{}
	shutdownStop context.CancelFunc
}

func New(cfg config.Config) (*Application, error) {
	containerMu.Lock()
	defer containerMu.Unlock()

	return initializeContainer(cfg)
}

func (a *Application) Start() error {
	format := logger.ResolveFormat(a.Config.LogFormat, a.Config.Env)
	if format == "pretty" {
		useColor := !a.Config.LogNoColor && strings.TrimSpace(os.Getenv("NO_COLOR")) == ""
		mode := "minimal"
		if a.Config.LogVerbose || logger.ParseLevel(a.Config.LogLevel) <= slog.LevelDebug {
			mode = "verbose"
		}
		table := logger.FormatStartupTable(
			fmt.Sprintf("%s v%s", a.Config.AppName, a.Config.AppVersion),
			[][2]string{
				{"Server", "http://" + a.Config.Address()},
				{"MCP", "http://" + a.Config.Address() + "/mcp"},
				{"Env", a.Config.Env},
				{"Database", a.Config.DBDriver},
				{"Log", fmt.Sprintf("%s (%s / %s)", a.Config.LogLevel, format, mode)},
			},
			useColor,
		)
		fmt.Print(table)
	} else {
		a.Logger.Info("starting server",
			"address", a.Config.Address(),
			"env", a.Config.Env,
			"version", a.Config.AppVersion,
			"driver", a.Config.DBDriver,
		)
	}
	a.StartReaper()
	return a.Fiber.Listen(a.Config.Address(), fiber.ListenConfig{
		DisableStartupMessage: format == "pretty",
	})
}

// StartReaper launches the stale connection reaper loop when enabled and not
// already running. Shutdown waits for the loop to exit before closing the DB.
func (a *Application) StartReaper() {
	if a.Reaper == nil || !a.Config.MCPReaperEnabled || a.reaperDone != nil {
		return
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	a.reaperStop = cancel
	a.reaperDone = done
	go func() {
		defer close(done)
		a.Reaper.Start(ctx)
	}()
}

func (a *Application) Shutdown(ctx context.Context) error {
	containerMu.Lock()
	defer containerMu.Unlock()

	a.Logger.Info("shutting down application")
	if a.shutdownStop != nil {
		a.shutdownStop()
		a.shutdownStop = nil
	}
	if a.reaperStop != nil {
		a.reaperStop()
		a.reaperStop = nil
	}

	var firstErr error
	if err := a.Fiber.ShutdownWithContext(ctx); err != nil && firstErr == nil {
		firstErr = fmt.Errorf("shutdown fiber: %w", err)
	}
	if a.reaperDone != nil {
		select {
		case <-a.reaperDone:
			a.reaperDone = nil
		case <-ctx.Done():
			if firstErr == nil {
				firstErr = fmt.Errorf("wait for stale connection reaper shutdown: %w", ctx.Err())
			}
			// Keep DB and DI alive while the reaper goroutine is still unwinding.
			return firstErr
		}
	}
	if err := database.Close(a.DB); err != nil && firstErr == nil {
		firstErr = fmt.Errorf("close database: %w", err)
	}

	di.Close()
	return firstErr
}
