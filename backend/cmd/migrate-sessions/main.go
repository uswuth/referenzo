package main

import (
	"context"
	"flag"
	"fmt"
	"log/slog"
	"os"
	"time"

	"gorm.io/gorm"

	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
)

// Constant advisory lock key for serializing concurrent PostgreSQL backfill runs.
const postgresBackfillLockID int64 = 7_421_009_182_341

func main() {
	batchSize := flag.Int("batch-size", 500, "number of sessions to update per batch")
	flag.Parse()

	cfg := config.Load()
	if err := cfg.Validate(); err != nil {
		slog.Error("invalid configuration", "error", err)
		os.Exit(1)
	}

	db, err := database.New(database.Options{
		Driver:          cfg.DBDriver,
		URL:             cfg.DatabaseURL,
		Path:            cfg.DatabasePath,
		MaxOpenConns:    cfg.DBMaxOpenConns,
		MaxIdleConns:    cfg.DBMaxIdleConns,
		ConnMaxLifetime: cfg.DBConnMaxLife,
		LogLevel:        cfg.LogLevel,
	})
	if err != nil {
		slog.Error("failed to open database", "error", err)
		os.Exit(1)
	}
	defer func() { _ = database.Close(db) }()

	// Ensure the additive absolute_expires_at column exists before backfilling.
	if err := database.Migrate(db, &sessions.Session{}); err != nil {
		slog.Error("failed to migrate sessions schema", "error", err)
		os.Exit(1)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
	defer cancel()

	var (
		updated   int64
		remaining int64
	)

	runOnDB := func(target *gorm.DB) error {
		if cfg.DBDriver == "postgres" {
			var locked bool
			if err := target.WithContext(ctx).Raw("SELECT pg_try_advisory_lock(?)", postgresBackfillLockID).Scan(&locked).Error; err != nil {
				return fmt.Errorf("acquire postgres advisory lock: %w", err)
			}
			if !locked {
				return fmt.Errorf("another sessions backfill job already holds advisory lock %d", postgresBackfillLockID)
			}
			defer func() {
				unlockCtx, unlockCancel := context.WithTimeout(context.Background(), 5*time.Second)
				defer unlockCancel()
				var unlocked bool
				if err := target.WithContext(unlockCtx).Raw("SELECT pg_advisory_unlock(?)", postgresBackfillLockID).Scan(&unlocked).Error; err != nil {
					slog.Error("failed to release postgres advisory lock", "lock_id", postgresBackfillLockID, "error", err)
				} else if !unlocked {
					slog.Warn("postgres advisory lock was not held on unlock", "lock_id", postgresBackfillLockID)
				}
			}()
		}

		repo := &sessions.SessionRepository{DB: target}
		var backfillErr error
		updated, backfillErr = repo.BackfillAbsoluteExpiresAt(ctx, cfg.AbsoluteSessionTTL, *batchSize)
		if backfillErr != nil {
			return fmt.Errorf("sessions absolute_expires_at backfill failed (updated=%d): %w", updated, backfillErr)
		}

		if err := target.WithContext(ctx).Model(&sessions.Session{}).Where("absolute_expires_at IS NULL").Count(&remaining).Error; err != nil {
			return fmt.Errorf("verify remaining NULL absolute_expires_at rows: %w", err)
		}
		return nil
	}

	if cfg.DBDriver == "postgres" {
		// Pin a single *sql.Conn so session-level pg_try_advisory_lock, all backfill
		// transactions, verification COUNT, and pg_advisory_unlock share one connection.
		err = db.WithContext(ctx).Connection(runOnDB)
	} else {
		err = runOnDB(db)
	}
	if err != nil {
		slog.Error("sessions migration failed", "error", err)
		os.Exit(1)
	}

	fmt.Printf("backfill complete: updated=%d remaining_null=%d ttl=%s\n", updated, remaining, cfg.AbsoluteSessionTTL)
	if remaining > 0 {
		slog.Error("backfill verification failed: NULL absolute_expires_at rows remain", "remaining", remaining)
		os.Exit(1)
	}
}
