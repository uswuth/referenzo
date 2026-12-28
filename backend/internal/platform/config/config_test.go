package config

import (
	"testing"
	"time"
)

func TestConfigValidate_AbsoluteSessionTTL(t *testing.T) {
	base := func() Config {
		return Config{
			Env:                "development",
			JWTSecret:          "test-secret-key-at-least-32-chars-long!",
			SessionTTL:         7 * 24 * time.Hour,
			AbsoluteSessionTTL: 90 * 24 * time.Hour,
		}
	}

	if err := base().Validate(); err != nil {
		t.Fatalf("expected valid config, got %v", err)
	}

	zero := base()
	zero.AbsoluteSessionTTL = 0
	if err := zero.Validate(); err == nil {
		t.Fatalf("expected error when AbsoluteSessionTTL is zero")
	}

	shorter := base()
	shorter.AbsoluteSessionTTL = 6 * 24 * time.Hour
	if err := shorter.Validate(); err == nil {
		t.Fatalf("expected error when AbsoluteSessionTTL < SessionTTL")
	}

	equal := base()
	equal.AbsoluteSessionTTL = equal.SessionTTL
	if err := equal.Validate(); err != nil {
		t.Fatalf("expected valid config when AbsoluteSessionTTL == SessionTTL, got %v", err)
	}
}

func TestConfigLoad_AbsoluteSessionTTLRejectsInvalidEnvValue(t *testing.T) {
	t.Setenv("APP_ENV", "development")
	t.Setenv("JWT_SECRET", "test-secret-key-at-least-32-chars-long!")

	for _, bad := range []string{"abc", "0", "-24", "12.5"} {
		t.Run(bad, func(t *testing.T) {
			t.Setenv("ABSOLUTE_SESSION_TTL_HOURS", bad)
			cfg := Load()
			if err := cfg.Validate(); err == nil {
				t.Fatalf("expected Validate() error for ABSOLUTE_SESSION_TTL_HOURS=%q, got nil", bad)
			}
		})
	}

	t.Run("valid", func(t *testing.T) {
		t.Setenv("ABSOLUTE_SESSION_TTL_HOURS", "720")
		cfg := Load()
		if err := cfg.Validate(); err != nil {
			t.Fatalf("expected valid config for ABSOLUTE_SESSION_TTL_HOURS=720, got %v", err)
		}
		if cfg.AbsoluteSessionTTL != 720*time.Hour {
			t.Fatalf("expected 720h, got %v", cfg.AbsoluteSessionTTL)
		}
	})
}
