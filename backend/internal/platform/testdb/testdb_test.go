package testdb

import (
	"strings"
	"testing"
)

func TestValidateTestDatabaseURL(t *testing.T) {
	tests := []struct {
		name    string
		raw     string
		wantErr bool
	}{
		{
			name:    "valid localhost referenzo_test",
			raw:     "postgres://referenzo:secret@localhost:5432/referenzo_test?sslmode=disable",
			wantErr: false,
		},
		{
			name:    "valid loopback ipv4 referenzo_test",
			raw:     "postgresql://referenzo:secret@127.0.0.1:5432/referenzo_test?sslmode=disable",
			wantErr: false,
		},
		{
			name:    "valid loopback ipv6 referenzo_test",
			raw:     "postgres://referenzo:secret@[::1]:5432/referenzo_test?sslmode=disable",
			wantErr: false,
		},
		{
			name:    "empty url",
			raw:     "",
			wantErr: true,
		},
		{
			name:    "invalid url",
			raw:     "://bad-url",
			wantErr: true,
		},
		{
			name:    "non-postgres scheme sqlite",
			raw:     "sqlite://localhost:5432/referenzo_test",
			wantErr: true,
		},
		{
			name:    "non-postgres scheme mysql",
			raw:     "mysql://referenzo:secret@localhost:5432/referenzo_test",
			wantErr: true,
		},
		{
			name:    "remote supabase host rejected",
			raw:     "postgres://postgres:secret@aws-0-us-east-1.pooler.supabase.com:5432/referenzo_test?sslmode=require",
			wantErr: true,
		},
		{
			name:    "remote arbitrary host rejected",
			raw:     "postgres://referenzo:secret@db.example.com:5432/referenzo_test?sslmode=require",
			wantErr: true,
		},
		{
			name:    "wrong port rejected",
			raw:     "postgres://referenzo:secret@localhost:6543/referenzo_test?sslmode=disable",
			wantErr: true,
		},
		{
			name:    "missing port rejected",
			raw:     "postgres://referenzo:secret@localhost/referenzo_test?sslmode=disable",
			wantErr: true,
		},
		{
			name:    "referenzo_dev rejected",
			raw:     "postgres://referenzo:secret@localhost:5432/referenzo_dev?sslmode=disable",
			wantErr: true,
		},
		{
			name:    "postgres default db rejected",
			raw:     "postgres://referenzo:secret@localhost:5432/postgres?sslmode=disable",
			wantErr: true,
		},
		{
			name:    "other db name rejected",
			raw:     "postgres://referenzo:secret@localhost:5432/referenzo_test_extra?sslmode=disable",
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := ValidateTestDatabaseURL(tc.raw)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error for %s, got nil (result=%q)", tc.name, got)
				}
				if strings.Contains(err.Error(), "secret") {
					t.Fatalf("error leaked password: %v", err)
				}
				return
			}
			if err != nil {
				t.Fatalf("expected valid URL for %s, got error: %v", tc.name, err)
			}
			if got != tc.raw {
				t.Fatalf("expected %q, got %q", tc.raw, got)
			}
		})
	}
}

func TestLoadTestDatabaseURL_MissingDoesNotFallbackToDatabaseURL(t *testing.T) {
	t.Setenv(EnvTestDatabaseURL, "")
	t.Setenv("DATABASE_URL", "postgres://referenzo:secret@localhost:5432/referenzo_dev?sslmode=disable")

	if _, err := LoadTestDatabaseURL(); err == nil {
		t.Fatal("expected error when TEST_DATABASE_URL is empty even if DATABASE_URL is set")
	}
}
