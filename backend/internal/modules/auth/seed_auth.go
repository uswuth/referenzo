package auth

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

const (
	defaultDevEmail    = "admin@referenzo.dev"
	defaultDevPassword = "ReferenzoDev#2026"
	defaultDevName     = "Referenzo Admin"
)

// DevAccountSeeder idempotently creates and pre-verifies a local development account.
// It is strictly a no-op outside ENV=development.
type DevAccountSeeder struct {
	Config   *config.Config                       `di.inject:"platform.config"`
	Auth     AuthServiceInterface                 `di.inject:"auth.service"`
	Identity identity.IdentityRepositoryInterface `di.inject:"identity.repository"`
	Logger   *slog.Logger                         `di.inject:"platform.logger"`
}

func (s *DevAccountSeeder) Name() string {
	return "dev_account"
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func (s *DevAccountSeeder) Seed(ctx context.Context) (shared.SeedResult, error) {
	if s.Config == nil || s.Config.Env != "development" {
		return shared.SeedResult{
			Module:  s.Name(),
			Skipped: true,
			Summary: "skipped outside development environment",
		}, nil
	}

	email := strings.ToLower(envOrDefault("DEV_ADMIN_EMAIL", defaultDevEmail))
	password := envOrDefault("DEV_ADMIN_PASSWORD", defaultDevPassword)
	fullName := envOrDefault("DEV_ADMIN_NAME", defaultDevName)
	now := time.Now().UTC()

	existingUser, existingEmail, err := s.Identity.FindUserByEmail(ctx, email)
	if err == nil && existingUser != nil {
		// Ensure existing dev account stays verified & active for local bypass.
		if existingEmail == nil || !existingEmail.Verified || existingUser.Status != identity.StatusActive {
			if err := s.Identity.MarkEmailVerified(ctx, uuid.Nil, existingUser.ID, email, now); err != nil {
				return shared.SeedResult{}, err
			}
			s.Logger.Info("dev account verified for local development", "email", email)
			return shared.SeedResult{
				Module:  s.Name(),
				Summary: fmt.Sprintf("verified existing dev account %s", email),
			}, nil
		}
		return shared.SeedResult{
			Module:  s.Name(),
			Skipped: true,
			Summary: fmt.Sprintf("dev account %s already present and verified", email),
		}, nil
	}

	userID, err := s.Auth.Register(ctx, RegisterRequest{
		FullName:    fullName,
		DisplayName: "Admin",
		Email:       email,
		Password:    password,
	}, "127.0.0.1", "dev-seeder")
	if err != nil {
		return shared.SeedResult{}, fmt.Errorf("register dev account: %w", err)
	}

	if err := s.Identity.MarkEmailVerified(ctx, uuid.Nil, userID, email, now); err != nil {
		return shared.SeedResult{}, fmt.Errorf("verify dev account email: %w", err)
	}

	s.Logger.Info("seeded verified dev account", "email", email)
	return shared.SeedResult{
		Module:  s.Name(),
		Summary: fmt.Sprintf("seeded verified dev account %s", email),
	}, nil
}
