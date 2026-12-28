package identity

import (
	"context"
	"errors"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

const (
	// Precomputed dummy Argon2id hash so unknown-email logins take comparable time (mitigates timing enumeration).
	dummyPasswordHash = "$argon2id$v=19$m=65536,t=3,p=2$dGhpcy1pcy1hLWR1bW15LXNhbHQ$dGhpcy1pcy1hLWR1bW15LWhhc2gtZm9yLXRpbWluZw"
)

type IdentityServiceInterface interface {
	Register(ctx context.Context, email, password string) (*User, string, error)
	Authenticate(ctx context.Context, email, password string) (*User, error)
	VerifyEmail(ctx context.Context, rawToken string) (uuid.UUID, error)
	ReissueVerification(ctx context.Context, email string) (uuid.UUID, string, error)
	IssueVerificationToken(ctx context.Context, userID uuid.UUID, email string) (string, error)
	IssuePasswordReset(ctx context.Context, email string) (uuid.UUID, string, error)
	ResetPassword(ctx context.Context, rawToken, newPassword string) (uuid.UUID, error)
	RequestEmailChange(ctx context.Context, userID uuid.UUID, newEmail string) (string, error)
	GetPrimaryEmail(ctx context.Context, userID uuid.UUID) (*UserEmail, error)
	SetAccountStatus(ctx context.Context, userID uuid.UUID, status AccountStatus) error
}

type unknownThrottleEntry struct {
	failures    int
	lockedUntil time.Time
}

const maxUnknownThrottleEntries = 4096

type IdentityService struct {
	Repository      IdentityRepositoryInterface `di.inject:"identity.repository"`
	Config          *config.Config              `di.inject:"platform.config"`
	throttleMu      sync.Mutex
	unknownThrottle map[string]unknownThrottleEntry
}

func (s *IdentityService) Register(ctx context.Context, email, password string) (*User, string, error) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	if existing, _, err := s.Repository.FindUserByEmail(ctx, normalized); err == nil && existing != nil {
		return nil, "", shared.NewConflictError("An account with this email already exists")
	} else if err != nil && !errors.Is(err, ErrEmailNotFound) && !errors.Is(err, ErrUserNotFound) {
		return nil, "", shared.NewInternalError(err)
	}

	hash, err := shared.HashPassword(password)
	if err != nil {
		return nil, "", shared.NewInternalError(err)
	}

	rawVerif, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return nil, "", shared.NewInternalError(err)
	}

	now := time.Now().UTC()
	userID := shared.NewID()
	user := &User{
		ID:                 userID,
		Status:             StatusPendingVerification,
		CredentialsVersion: 1,
		CreatedAt:          now,
		UpdatedAt:          now,
	}
	cred := &UserCredential{
		UserID:        userID,
		PasswordHash:  hash,
		PasswordSetAt: now,
		UpdatedAt:     now,
	}
	ue := &UserEmail{
		ID:        shared.NewID(),
		UserID:    userID,
		Email:     normalized,
		IsPrimary: true,
		Verified:  false,
		CreatedAt: now,
		UpdatedAt: now,
	}
	verif := &EmailVerification{
		ID:        shared.NewID(),
		UserID:    userID,
		Email:     normalized,
		TokenHash: shared.HashToken(rawVerif),
		ExpiresAt: now.Add(24 * time.Hour),
		CreatedAt: now,
	}

	if err := s.Repository.CreateAccount(ctx, user, cred, ue, verif); err != nil {
		if shared.IsUniqueViolation(err) {
			return nil, "", shared.NewConflictError("An account with this email already exists")
		}
		return nil, "", shared.NewInternalError(err)
	}
	return user, rawVerif, nil
}

func progressiveBackoffDuration(failures, maxFailed int, maxCap time.Duration) time.Duration {
	if maxFailed <= 0 {
		maxFailed = 5
	}
	if failures < maxFailed {
		return 0
	}
	if maxCap <= 0 || maxCap > 30*time.Second {
		maxCap = 30 * time.Second
	}
	shift := failures - maxFailed
	if shift > 6 {
		shift = 6
	}
	d := 2 * time.Second * time.Duration(1<<shift)
	if d > maxCap {
		return maxCap
	}
	return d
}

func (s *IdentityService) checkUnknownThrottle(key string, now time.Time) bool {
	s.throttleMu.Lock()
	defer s.throttleMu.Unlock()
	if s.unknownThrottle == nil {
		return false
	}
	entry, exists := s.unknownThrottle[key]
	if !exists {
		return false
	}
	return now.Before(entry.lockedUntil)
}

func (s *IdentityService) recordUnknownFailure(key string, now time.Time) {
	s.throttleMu.Lock()
	defer s.throttleMu.Unlock()
	if s.unknownThrottle == nil {
		s.unknownThrottle = make(map[string]unknownThrottleEntry)
	}
	if len(s.unknownThrottle) > maxUnknownThrottleEntries {
		for k, e := range s.unknownThrottle {
			if now.After(e.lockedUntil) {
				delete(s.unknownThrottle, k)
			}
		}
		if len(s.unknownThrottle) > maxUnknownThrottleEntries {
			for k := range s.unknownThrottle {
				delete(s.unknownThrottle, k)
				if len(s.unknownThrottle) <= maxUnknownThrottleEntries/2 {
					break
				}
			}
		}
	}
	entry := s.unknownThrottle[key]
	entry.failures++
	cooldown := progressiveBackoffDuration(entry.failures, s.Config.AuthMaxFailedAttempts, s.Config.AuthLockoutDuration)
	if cooldown > 0 {
		entry.lockedUntil = now.Add(cooldown)
	}
	s.unknownThrottle[key] = entry
}

func (s *IdentityService) Authenticate(ctx context.Context, email, password string) (*User, error) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	now := time.Now().UTC()
	user, ue, err := s.Repository.FindUserByEmail(ctx, normalized)
	if err != nil {
		if errors.Is(err, ErrEmailNotFound) || errors.Is(err, ErrUserNotFound) {
			throttleKey := shared.HashToken(normalized)
			if s.checkUnknownThrottle(throttleKey, now) {
				return nil, shared.NewTooManyRequestsError("Too many failed login attempts; please try again later")
			}
			_, _ = shared.VerifyPassword(password, dummyPasswordHash)
			s.recordUnknownFailure(throttleKey, now)
			return nil, shared.NewUnauthorizedError("Invalid email or password")
		}
		return nil, shared.NewInternalError(err)
	}

	cred, err := s.Repository.FindCredentialByUserID(ctx, user.ID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	if cred.LockedUntil != nil && now.Before(*cred.LockedUntil) {
		return nil, shared.NewTooManyRequestsError("Too many failed login attempts; please try again later")
	}

	ok, err := shared.VerifyPassword(password, cred.PasswordHash)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	if !ok {
		nextFailures := cred.FailedAttempts + 1
		cooldown := progressiveBackoffDuration(nextFailures, s.Config.AuthMaxFailedAttempts, s.Config.AuthLockoutDuration)
		lockUntil := now.Add(cooldown)
		if incErr := s.Repository.IncrementFailedAttempt(ctx, user.ID, s.Config.AuthMaxFailedAttempts, lockUntil, now); incErr != nil {
			return nil, shared.NewInternalError(incErr)
		}
		return nil, shared.NewUnauthorizedError("Invalid email or password")
	}

	if cred.FailedAttempts > 0 || cred.LockedUntil != nil {
		if resetErr := s.Repository.ResetFailedAttempts(ctx, user.ID, now); resetErr != nil {
			return nil, shared.NewInternalError(resetErr)
		}
	}

	if user.Status == StatusPendingVerification || !ue.Verified {
		return nil, shared.NewForbiddenError("Please verify your email address before signing in")
	}
	if user.Status != StatusActive {
		return nil, shared.NewForbiddenError("Account is not active")
	}

	return user, nil
}

func (s *IdentityService) VerifyEmail(ctx context.Context, rawToken string) (uuid.UUID, error) {
	verif, err := s.Repository.FindEmailVerificationByHash(ctx, shared.HashToken(rawToken))
	if err != nil {
		return uuid.Nil, shared.NewBadRequestError("Invalid verification token")
	}
	now := time.Now().UTC()
	if verif.UsedAt != nil || now.After(verif.ExpiresAt) {
		return uuid.Nil, shared.NewBadRequestError("Verification token has expired or already been used")
	}
	if err := s.Repository.MarkEmailVerified(ctx, verif.ID, verif.UserID, verif.Email, now); err != nil {
		return uuid.Nil, shared.NewInternalError(err)
	}
	return verif.UserID, nil
}

func (s *IdentityService) ReissueVerification(ctx context.Context, email string) (uuid.UUID, string, error) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	user, ue, err := s.Repository.FindUserByEmail(ctx, normalized)
	if err != nil {
		if errors.Is(err, ErrEmailNotFound) || errors.Is(err, ErrUserNotFound) {
			return uuid.Nil, "", nil
		}
		return uuid.Nil, "", shared.NewInternalError(err)
	}
	if user.Status != StatusPendingVerification || (ue != nil && ue.Verified) {
		return uuid.Nil, "", nil
	}
	raw, err := s.IssueVerificationToken(ctx, user.ID, normalized)
	if err != nil {
		return uuid.Nil, "", err
	}
	return user.ID, raw, nil
}

func (s *IdentityService) IssueVerificationToken(ctx context.Context, userID uuid.UUID, email string) (string, error) {
	raw, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return "", shared.NewInternalError(err)
	}
	now := time.Now().UTC()
	if err := s.Repository.CreateEmailVerification(ctx, &EmailVerification{
		ID:        shared.NewID(),
		UserID:    userID,
		Email:     strings.ToLower(strings.TrimSpace(email)),
		TokenHash: shared.HashToken(raw),
		ExpiresAt: now.Add(24 * time.Hour),
		CreatedAt: now,
	}); err != nil {
		return "", shared.NewInternalError(err)
	}
	return raw, nil
}

func (s *IdentityService) IssuePasswordReset(ctx context.Context, email string) (uuid.UUID, string, error) {
	normalized := strings.ToLower(strings.TrimSpace(email))
	user, ue, err := s.Repository.FindUserByEmail(ctx, normalized)
	if err != nil {
		if errors.Is(err, ErrEmailNotFound) || errors.Is(err, ErrUserNotFound) {
			return uuid.Nil, "", nil // Do not enumerate accounts
		}
		return uuid.Nil, "", shared.NewInternalError(err)
	}
	if user.Status != StatusActive || ue == nil || !ue.Verified {
		return uuid.Nil, "", nil // Only reset verified active accounts
	}

	raw, err := shared.GenerateOpaqueToken(32)
	if err != nil {
		return uuid.Nil, "", shared.NewInternalError(err)
	}
	now := time.Now().UTC()
	if err := s.Repository.CreatePasswordReset(ctx, &PasswordResetToken{
		ID:        shared.NewID(),
		UserID:    user.ID,
		TokenHash: shared.HashToken(raw),
		ExpiresAt: now.Add(1 * time.Hour),
		CreatedAt: now,
	}); err != nil {
		return uuid.Nil, "", shared.NewInternalError(err)
	}
	return user.ID, raw, nil
}

func (s *IdentityService) ResetPassword(ctx context.Context, rawToken, newPassword string) (uuid.UUID, error) {
	tok, err := s.Repository.FindPasswordResetByHash(ctx, shared.HashToken(rawToken))
	if err != nil {
		return uuid.Nil, shared.NewBadRequestError("Invalid password reset token")
	}
	now := time.Now().UTC()
	if tok.UsedAt != nil || now.After(tok.ExpiresAt) {
		return uuid.Nil, shared.NewBadRequestError("Password reset token has expired or already been used")
	}
	hash, err := shared.HashPassword(newPassword)
	if err != nil {
		return uuid.Nil, shared.NewInternalError(err)
	}
	if err := s.Repository.ConsumePasswordReset(ctx, tok.ID, tok.UserID, hash, now); err != nil {
		return uuid.Nil, shared.NewInternalError(err)
	}
	return tok.UserID, nil
}

func (s *IdentityService) RequestEmailChange(ctx context.Context, userID uuid.UUID, newEmail string) (string, error) {
	normalized := strings.ToLower(strings.TrimSpace(newEmail))
	if existing, _, err := s.Repository.FindUserByEmail(ctx, normalized); err == nil && existing != nil {
		return "", shared.NewConflictError("Email is already associated with an account")
	} else if err != nil && !errors.Is(err, ErrEmailNotFound) && !errors.Is(err, ErrUserNotFound) {
		return "", shared.NewInternalError(err)
	}
	return s.IssueVerificationToken(ctx, userID, normalized)
}

func (s *IdentityService) GetPrimaryEmail(ctx context.Context, userID uuid.UUID) (*UserEmail, error) {
	ue, err := s.Repository.FindPrimaryEmail(ctx, userID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrEmailNotFound, "Primary email not found")
	}
	return ue, nil
}

func (s *IdentityService) SetAccountStatus(ctx context.Context, userID uuid.UUID, status AccountStatus) error {
	var deletedAt *time.Time
	if status == StatusDeleted {
		now := time.Now().UTC()
		deletedAt = &now
	}
	if err := s.Repository.UpdateUserStatus(ctx, userID, status, deletedAt); err != nil {
		return shared.NewInternalError(err)
	}
	return nil
}
