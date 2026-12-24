package database

import (
	"database/sql"
	"log/slog"
	"time"

	"gorm.io/gorm"
)

type Options struct {
	Driver          string
	URL             string
	Path            string
	MaxOpenConns    int
	MaxIdleConns    int
	ConnMaxLifetime time.Duration
	LogLevel        string
	Logger          *slog.Logger
}

type Adapter interface {
	Name() string
	Dialector(opts Options) (gorm.Dialector, error)
	ConfigurePool(sqlDB *sql.DB, opts Options)
}
