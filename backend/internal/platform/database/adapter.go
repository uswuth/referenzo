package database

import (
	"database/sql"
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
}

type Adapter interface {
	Name() string
	Dialector(opts Options) (gorm.Dialector, error)
	ConfigurePool(sqlDB *sql.DB, opts Options)
}
