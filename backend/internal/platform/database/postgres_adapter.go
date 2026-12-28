package database

import (
	"database/sql"
	"fmt"
	"strings"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type PostgresAdapter struct{}

func (PostgresAdapter) Name() string { return "postgres" }

func (PostgresAdapter) Dialector(opts Options) (gorm.Dialector, error) {
	if strings.TrimSpace(opts.URL) == "" {
		return nil, fmt.Errorf("DATABASE_URL is required (PostgreSQL is the only supported database)")
	}
	return postgres.Open(opts.URL), nil
}

func (PostgresAdapter) ConfigurePool(sqlDB *sql.DB, opts Options) {
	maxOpen := opts.MaxOpenConns
	if maxOpen <= 0 {
		maxOpen = 25
	}
	maxIdle := opts.MaxIdleConns
	if maxIdle <= 0 {
		maxIdle = 5
	}
	sqlDB.SetMaxOpenConns(maxOpen)
	sqlDB.SetMaxIdleConns(maxIdle)
	if opts.ConnMaxLifetime > 0 {
		sqlDB.SetConnMaxLifetime(opts.ConnMaxLifetime)
	}
}
