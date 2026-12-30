package app

import (
	"fmt"
	"testing"
	"time"

	"gorm.io/gorm"

	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/database"
	"referenzo/backend/internal/platform/testdb"
)

// NewTestAppWithPostgres opens the isolated local referenzo_test PostgreSQL
// database specified by TEST_DATABASE_URL, verifies target identity/version,
// ensures the schema is migrated, and boots an Application using that DB.
// It never falls back to DATABASE_URL or SQLite, and never wipes data on open
// so restart-persistence tests can safely reopen the same database.
func NewTestAppWithPostgres(t *testing.T, cfg config.Config) (*Application, error) {
	t.Helper()

	dsn, err := testdb.LoadTestDatabaseURL()
	if err != nil {
		return nil, err
	}

	maxOpen := cfg.DBMaxOpenConns
	if maxOpen <= 0 {
		maxOpen = 8
	}
	maxIdle := cfg.DBMaxIdleConns
	if maxIdle <= 0 {
		maxIdle = 4
	}
	connMaxLife := cfg.DBConnMaxLife
	if connMaxLife <= 0 {
		connMaxLife = 5 * time.Minute
	}

	db, err := database.New(database.Options{
		URL:             dsn,
		MaxOpenConns:    maxOpen,
		MaxIdleConns:    maxIdle,
		ConnMaxLifetime: connMaxLife,
		LogLevel:        "silent",
	})
	if err != nil {
		return nil, fmt.Errorf("open test postgres: %w", err)
	}

	if err := testdb.VerifyConnectedTarget(db); err != nil {
		_ = database.Close(db)
		return nil, fmt.Errorf("verify test postgres target: %w", err)
	}

	if err := database.Migrate(db, AllModels()...); err != nil {
		_ = database.Close(db)
		return nil, fmt.Errorf("migrate test postgres schema: %w", err)
	}

	containerMu.Lock()
	defer containerMu.Unlock()
	application, err := initializeContainer(cfg, db)
	if err != nil {
		_ = database.Close(db)
		return nil, err
	}
	return application, nil
}

// testCleanupTables lists all application tables in FK-safe deletion order
// (children before parents: context_nodes -> context_graphs -> context_spaces -> workspaces).
var testCleanupTables = []string{
	"context_retrieval_items",
	"context_retrieval_decisions",
	"context_change_proposals",
	"context_access_grants",
	"context_verification_records",
	"context_provenance_records",
	"context_asset_references",
	"context_assets",
	"context_node_revisions",
	"context_relationships",
	"context_nodes",
	"context_directives",
	"context_graphs",
	"context_spaces",
	"workspace_invitations",
	"workspace_members",
	"workspaces",
	"mcp_request_events",
	"mcp_agent_connections",
	"mcp_connection_events",
	"mcp_permissions",
	"mcp_credentials",
	"mcp_agent_profiles",
	"mcp_agents",
	"mcp_agent_catalog",
	"authentication_events",
	"refresh_tokens",
	"session_devices",
	"sessions",
	"desktop_auth_transactions",
	"email_verifications",
	"password_reset_tokens",
	"external_identities",
	"user_credentials",
	"user_addresses",
	"user_emails",
	"user_profiles",
	"users",
	"postal_codes",
	"cities",
	"counties",
	"states",
	"country_calling_codes",
	"country_timezones",
	"countries",
	"timezones",
	"geo_imports",
}

// CleanupTestData removes all rows from referenzo_test tables in FK-safe order
// using DELETE (never TRUNCATE or DROP SCHEMA). Always verifies the active
// connection is strictly local referenzo_test before deleting anything.
// If the passed handle is already closed (e.g., after a test explicitly calls
// application.Shutdown), it opens a short-lived connection to referenzo_test
// so test data is still cleaned up deterministically.
func CleanupTestData(t testing.TB, db *gorm.DB) {
	t.Helper()
	target := db
	closeTarget := false
	if target == nil {
		dsn, err := testdb.LoadTestDatabaseURL()
		if err != nil {
			t.Fatalf("cleanup test data load url: %v", err)
		}
		opened, err := database.New(database.Options{URL: dsn, MaxOpenConns: 2, MaxIdleConns: 1, LogLevel: "silent"})
		if err != nil {
			t.Fatalf("cleanup test data open: %v", err)
		}
		target = opened
		closeTarget = true
	} else if sqlDB, err := target.DB(); err != nil || sqlDB.Ping() != nil {
		dsn, err := testdb.LoadTestDatabaseURL()
		if err != nil {
			t.Fatalf("cleanup test data load url: %v", err)
		}
		opened, err := database.New(database.Options{URL: dsn, MaxOpenConns: 2, MaxIdleConns: 1, LogLevel: "silent"})
		if err != nil {
			t.Fatalf("cleanup test data reopen: %v", err)
		}
		target = opened
		closeTarget = true
	}
	if closeTarget {
		defer func() { _ = database.Close(target) }()
	}
	if err := testdb.VerifyConnectedTarget(target); err != nil {
		t.Fatalf("refusing to clean non-test database: %v", err)
	}
	err := target.Transaction(func(tx *gorm.DB) error {
		if tx.Migrator().HasTable("context_spaces") && tx.Migrator().HasColumn("context_spaces", "global_context_node_id") {
			if err := tx.Exec("UPDATE context_spaces SET global_context_node_id = NULL WHERE global_context_node_id IS NOT NULL").Error; err != nil {
				return err
			}
		}
		// Delete child tables before context_nodes/context_directives.
		preNodeTables := []string{
			"context_retrieval_items",
			"context_retrieval_decisions",
			"context_change_proposals",
			"context_access_grants",
			"context_verification_records",
			"context_provenance_records",
			"context_asset_references",
			"context_assets",
			"context_node_revisions",
			"context_relationships",
		}
		for _, table := range preNodeTables {
			if !tx.Migrator().HasTable(table) {
				continue
			}
			if err := tx.Exec("DELETE FROM " + table).Error; err != nil {
				return fmt.Errorf("cleanup test table %s: %w", table, err)
			}
		}
		if tx.Migrator().HasTable("context_nodes") && tx.Migrator().HasTable("context_directives") {
			// Delete leaf/child nodes first to satisfy ON DELETE RESTRICT parent FK.
			for i := 0; i < 64; i++ {
				res := tx.Exec("DELETE FROM context_nodes WHERE id NOT IN (SELECT parent_id FROM context_nodes WHERE parent_id IS NOT NULL) AND is_master_node = false")
				if res.Error != nil {
					return res.Error
				}
				if res.RowsAffected == 0 {
					break
				}
			}
			// Delete directives before master nodes inside one transaction (deferred FK).
			if err := tx.Exec("DELETE FROM context_directives").Error; err != nil {
				return err
			}
		}
		for _, table := range testCleanupTables {
			if !tx.Migrator().HasTable(table) {
				continue
			}
			if err := tx.Exec("DELETE FROM " + table).Error; err != nil {
				return fmt.Errorf("cleanup test table %s: %w", table, err)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("%v", err)
	}
}
