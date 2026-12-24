package database

import (
	"context"
	"fmt"
	"strings"

	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"

	applogger "referenzo/backend/internal/platform/logger"
)

func ResolveAdapter(opts Options) (Adapter, error) {
	driver := strings.ToLower(strings.TrimSpace(opts.Driver))
	if driver == "" {
		if strings.TrimSpace(opts.URL) != "" {
			driver = "postgres"
		} else {
			driver = "sqlite"
		}
	}

	switch driver {
	case "sqlite":
		return SQLiteAdapter{}, nil
	case "postgres", "postgresql":
		return PostgresAdapter{}, nil
	default:
		return nil, fmt.Errorf("unsupported database driver %q", driver)
	}
}

func New(opts Options) (*gorm.DB, error) {
	adapter, err := ResolveAdapter(opts)
	if err != nil {
		return nil, err
	}

	dialector, err := adapter.Dialector(opts)
	if err != nil {
		return nil, err
	}

	gormLogLevel := parseGormLogLevel(opts.LogLevel)
	var gormLog gormlogger.Interface
	if opts.Logger != nil {
		gormLog = applogger.NewGormAdapter(opts.Logger, gormLogLevel)
	} else {
		gormLog = gormlogger.Default.LogMode(gormLogLevel)
	}

	db, err := gorm.Open(dialector, &gorm.Config{
		Logger:                 gormLog,
		SkipDefaultTransaction: true,
		PrepareStmt:            true,
	})
	if err != nil {
		return nil, fmt.Errorf("open %s database: %w", adapter.Name(), err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("unwrap sql.DB: %w", err)
	}

	adapter.ConfigurePool(sqlDB, opts)

	if err := sqlDB.Ping(); err != nil {
		_ = sqlDB.Close()
		return nil, fmt.Errorf("ping %s database: %w", adapter.Name(), err)
	}

	return db, nil
}

func Ping(ctx context.Context, db *gorm.DB) error {
	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	return sqlDB.PingContext(ctx)
}

func Close(db *gorm.DB) error {
	if db == nil {
		return nil
	}
	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

func Migrate(db *gorm.DB, models ...any) error {
	return db.AutoMigrate(models...)
}

func parseGormLogLevel(level string) gormlogger.LogLevel {
	switch strings.ToLower(strings.TrimSpace(level)) {
	case "debug":
		return gormlogger.Info
	case "info":
		return gormlogger.Warn
	case "warn", "warning":
		return gormlogger.Warn
	case "error":
		return gormlogger.Error
	case "silent":
		return gormlogger.Silent
	default:
		return gormlogger.Warn
	}
}
