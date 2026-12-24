package logger

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	gormlogger "gorm.io/gorm/logger"
)

const defaultSlowThreshold = 200 * time.Millisecond

// GormAdapter routes GORM logs through the application's *slog.Logger so SQL
// errors, slow queries, and debug traces share the exact same color/table format.
type GormAdapter struct {
	log           *slog.Logger
	level         gormlogger.LogLevel
	slowThreshold time.Duration
}

func NewGormAdapter(log *slog.Logger, level gormlogger.LogLevel) gormlogger.Interface {
	if log == nil {
		log = slog.Default()
	}
	return &GormAdapter{
		log:           log,
		level:         level,
		slowThreshold: defaultSlowThreshold,
	}
}

func (g *GormAdapter) LogMode(level gormlogger.LogLevel) gormlogger.Interface {
	clone := *g
	clone.level = level
	return &clone
}

func (g *GormAdapter) Info(ctx context.Context, msg string, data ...any) {
	if g.level >= gormlogger.Info {
		g.log.InfoContext(ctx, fmt.Sprintf(msg, data...), "component", "gorm")
	}
}

func (g *GormAdapter) Warn(ctx context.Context, msg string, data ...any) {
	if g.level >= gormlogger.Warn {
		g.log.WarnContext(ctx, fmt.Sprintf(msg, data...), "component", "gorm")
	}
}

func (g *GormAdapter) Error(ctx context.Context, msg string, data ...any) {
	if g.level >= gormlogger.Error {
		g.log.ErrorContext(ctx, fmt.Sprintf(msg, data...), "component", "gorm")
	}
}

func (g *GormAdapter) Trace(ctx context.Context, begin time.Time, fc func() (sql string, rowsAffected int64), err error) {
	if g.level <= gormlogger.Silent {
		return
	}

	elapsed := time.Since(begin)
	sql, rows := fc()

	switch {
	case err != nil && g.level >= gormlogger.Error && !errors.Is(err, gormlogger.ErrRecordNotFound):
		g.log.ErrorContext(ctx, "sql error",
			"component", "gorm",
			"duration", elapsed.Round(time.Microsecond).String(),
			"rows", rows,
			"sql", sql,
			"error", err,
		)
	case elapsed > g.slowThreshold && g.level >= gormlogger.Warn:
		g.log.WarnContext(ctx, "slow sql query",
			"component", "gorm",
			"duration", elapsed.Round(time.Microsecond).String(),
			"rows", rows,
			"sql", sql,
		)
	case g.level >= gormlogger.Info:
		g.log.DebugContext(ctx, "sql query",
			"component", "gorm",
			"duration", elapsed.Round(time.Microsecond).String(),
			"rows", rows,
			"sql", sql,
		)
	}
}
