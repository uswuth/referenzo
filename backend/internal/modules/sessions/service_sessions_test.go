package sessions

import (
	"context"
	"errors"
	"net/http"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

type stubIdentityRepo struct {
	identity.IdentityRepositoryInterface
	user *identity.User
}

func (s *stubIdentityRepo) FindUserByID(_ context.Context, _ uuid.UUID) (*identity.User, error) {
	return s.user, nil
}

type failingRevokeRepo struct {
	SessionRepositoryInterface
	revokeErr error
	events    []*AuthenticationEvent
	mu        sync.Mutex
}

func (r *failingRevokeRepo) RevokeFamily(_ context.Context, _, _ uuid.UUID, _ time.Time) error {
	return r.revokeErr
}

func (r *failingRevokeRepo) RecordAuthEvent(_ context.Context, evt *AuthenticationEvent) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.events = append(r.events, evt)
	return nil
}

type failingRotateRepo struct {
	SessionRepositoryInterface
	findErr   error
	rotateErr error
	revoked   bool
}

func (r *failingRotateRepo) FindRefreshTokenByHash(ctx context.Context, tokenHash string) (*RefreshToken, error) {
	if r.findErr != nil {
		return nil, r.findErr
	}
	return r.SessionRepositoryInterface.FindRefreshTokenByHash(ctx, tokenHash)
}

func (r *failingRotateRepo) RotateRefreshToken(ctx context.Context, oldID uuid.UUID, next *RefreshToken, session *Session, newSessHash string, now time.Time, enforceAbsoluteExpiry bool) error {
	if r.rotateErr != nil {
		return r.rotateErr
	}
	return r.SessionRepositoryInterface.RotateRefreshToken(ctx, oldID, next, session, newSessHash, now, enforceAbsoluteExpiry)
}

func (r *failingRotateRepo) RevokeFamily(ctx context.Context, familyID, sessionID uuid.UUID, now time.Time) error {
	r.revoked = true
	return r.SessionRepositoryInterface.RevokeFamily(ctx, familyID, sessionID, now)
}

func newTestSessionService(t *testing.T) (*SessionService, *SessionRepository, *gorm.DB, *identity.User) {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "sessions_test.db")
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		t.Fatalf("open sqlite db: %v", err)
	}
	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql db: %v", err)
	}
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = sqlDB.Close() })

	if err := db.AutoMigrate(&Session{}, &RefreshToken{}, &SessionDevice{}, &AuthenticationEvent{}); err != nil {
		t.Fatalf("automigrate: %v", err)
	}

	user := &identity.User{
		ID:                 uuid.New(),
		Status:             identity.StatusActive,
		CredentialsVersion: 1,
	}
	cfg := &config.Config{
		SessionTTL:         24 * time.Hour,
		AbsoluteSessionTTL: 90 * 24 * time.Hour,
		RefreshTokenTTL:    72 * time.Hour,
	}
	repo := &SessionRepository{DB: db}
	svc := &SessionService{
		Repository: repo,
		Identity:   &stubIdentityRepo{user: user},
		Config:     cfg,
		JWT:        shared.NewJWTManager("test-secret-key-at-least-32-chars-long!", "referenzo-test", "referenzo-api", 15*time.Minute),
	}
	return svc, repo, db, user
}

func assertAppErrorStatus(t *testing.T, err error, wantStatus int) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected error with status %d, got nil", wantStatus)
	}
	var appErr *shared.AppError
	if !errors.As(err, &appErr) {
		t.Fatalf("expected *shared.AppError, got %T: %v", err, err)
	}
	if appErr.HTTPStatus != wantStatus {
		t.Fatalf("expected status %d, got %d (%s)", wantStatus, appErr.HTTPStatus, appErr.Message)
	}
}

func TestRotateRefreshToken_Normal(t *testing.T) {
	svc, _, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}

	rotated, err := svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("rotate failed: %v", err)
	}
	if rotated.RawRefresh == "" || rotated.RawRefresh == issued.RawRefresh {
		t.Fatalf("expected a new refresh token")
	}
	if rotated.RawSession == "" || rotated.RawSession == issued.RawSession {
		t.Fatalf("expected a new session token")
	}

	var count int64
	if err := db.Model(&RefreshToken{}).Where("family_id = (SELECT family_id FROM refresh_tokens WHERE token_hash = ?)", shared.HashToken(issued.RawRefresh)).Count(&count).Error; err != nil {
		t.Fatalf("count refresh tokens: %v", err)
	}
	if count != 2 {
		t.Fatalf("expected 2 tokens in family (1 used + 1 active), got %d", count)
	}
}

func TestRotateRefreshToken_Expired(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}
	if err := db.Model(&RefreshToken{}).
		Where("token_hash = ?", shared.HashToken(issued.RawRefresh)).
		Update("expires_at", time.Now().UTC().Add(-time.Minute)).Error; err != nil {
		t.Fatalf("expire refresh token: %v", err)
	}

	_, err = svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	// Verify repository-level classification after conditional UPDATE matches 0 rows.
	tok, err := repo.FindRefreshTokenByHash(ctx, shared.HashToken(issued.RawRefresh))
	if err != nil {
		t.Fatalf("find token: %v", err)
	}
	dummyNext := &RefreshToken{ID: uuid.New(), SessionID: issued.Session.ID, UserID: user.ID, FamilyID: tok.FamilyID, TokenHash: "dummy", ExpiresAt: time.Now().UTC().Add(time.Hour), CreatedAt: time.Now().UTC()}
	if err := repo.RotateRefreshToken(ctx, tok.ID, dummyNext, issued.Session, "dummy-sess", time.Now().UTC(), true); !errors.Is(err, ErrRefreshTokenExpired) {
		t.Fatalf("expected ErrRefreshTokenExpired from repository, got %v", err)
	}

	// Expired token must NOT trigger family reuse revocation or create a descendant.
	var total int64
	if err := db.Model(&RefreshToken{}).Where("session_id = ?", issued.Session.ID.String()).Count(&total).Error; err != nil {
		t.Fatalf("count refresh tokens: %v", err)
	}
	if total != 1 {
		t.Fatalf("expected no descendant created for expired token, got %d", total)
	}
	var activeSess int64
	if err := db.Model(&Session{}).Where("id = ? AND revoked_at IS NULL", issued.Session.ID.String()).Count(&activeSess).Error; err != nil {
		t.Fatalf("count active sessions: %v", err)
	}
	if activeSess != 1 {
		t.Fatalf("expected session NOT revoked for expired token, got %d active", activeSess)
	}
	var reuseEvents int64
	if err := db.Model(&AuthenticationEvent{}).Where("session_id = ? AND event_type = ?", issued.Session.ID.String(), "token_reuse_detected").Count(&reuseEvents).Error; err != nil {
		t.Fatalf("count reuse events: %v", err)
	}
	if reuseEvents != 0 {
		t.Fatalf("expected 0 token_reuse_detected events for expired token, got %d", reuseEvents)
	}
}

func TestRotateRefreshToken_AlreadyUsedRevokesFamily(t *testing.T) {
	svc, _, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}
	rotated, err := svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("first rotate failed: %v", err)
	}

	// Reusing old refresh token must fail and revoke the whole family + session.
	_, err = svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	// Descendant must now be rejected too.
	_, err = svc.Rotate(ctx, rotated.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	var activeSess int64
	if err := db.Model(&Session{}).Where("id = ? AND revoked_at IS NULL", issued.Session.ID.String()).Count(&activeSess).Error; err != nil {
		t.Fatalf("count active sessions: %v", err)
	}
	if activeSess != 0 {
		t.Fatalf("expected session revoked after reuse detection, got %d active", activeSess)
	}
}

func TestRotateRefreshToken_RevokedDoesNotRevokeFamily(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}
	if err := db.Model(&RefreshToken{}).
		Where("token_hash = ?", shared.HashToken(issued.RawRefresh)).
		Update("revoked_at", time.Now().UTC()).Error; err != nil {
		t.Fatalf("revoke refresh token: %v", err)
	}

	// Add an active sibling in the same family to verify it is NOT revoked.
	tok, err := repo.FindRefreshTokenByHash(ctx, shared.HashToken(issued.RawRefresh))
	if err != nil {
		t.Fatalf("find token: %v", err)
	}
	sibling := &RefreshToken{
		ID:        uuid.New(),
		SessionID: issued.Session.ID,
		UserID:    user.ID,
		FamilyID:  tok.FamilyID,
		TokenHash: shared.HashToken("sibling-active-token"),
		ExpiresAt: time.Now().UTC().Add(time.Hour),
		CreatedAt: time.Now().UTC(),
	}
	if err := db.Create(sibling).Error; err != nil {
		t.Fatalf("create sibling token: %v", err)
	}

	_, err = svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	// Verify repository-level classification after conditional UPDATE matches 0 rows.
	dummyNext := &RefreshToken{ID: uuid.New(), SessionID: issued.Session.ID, UserID: user.ID, FamilyID: tok.FamilyID, TokenHash: "dummy", ExpiresAt: time.Now().UTC().Add(time.Hour), CreatedAt: time.Now().UTC()}
	if err := repo.RotateRefreshToken(ctx, tok.ID, dummyNext, issued.Session, "dummy-sess", time.Now().UTC(), true); !errors.Is(err, ErrRefreshTokenRevoked) {
		t.Fatalf("expected ErrRefreshTokenRevoked from repository, got %v", err)
	}

	var activeSess int64
	if err := db.Model(&Session{}).Where("id = ? AND revoked_at IS NULL", issued.Session.ID.String()).Count(&activeSess).Error; err != nil {
		t.Fatalf("count active sessions: %v", err)
	}
	if activeSess != 1 {
		t.Fatalf("expected session NOT revoked for revoked-only token, got %d active", activeSess)
	}
	var activeSiblings int64
	if err := db.Model(&RefreshToken{}).Where("id = ? AND revoked_at IS NULL", sibling.ID.String()).Count(&activeSiblings).Error; err != nil {
		t.Fatalf("count active siblings: %v", err)
	}
	if activeSiblings != 1 {
		t.Fatalf("expected sibling token NOT revoked, got %d active", activeSiblings)
	}
	var reuseEvents int64
	if err := db.Model(&AuthenticationEvent{}).Where("session_id = ? AND event_type = ?", issued.Session.ID.String(), "token_reuse_detected").Count(&reuseEvents).Error; err != nil {
		t.Fatalf("count reuse events: %v", err)
	}
	if reuseEvents != 0 {
		t.Fatalf("expected 0 token_reuse_detected events for revoked token, got %d", reuseEvents)
	}
}

func TestRotateRefreshToken_MissingDoesNotRevokeFamily(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}

	_, err = svc.Rotate(ctx, "nonexistent-refresh-token", "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	// Verify repository-level classification after conditional UPDATE matches 0 rows.
	missingID := uuid.New()
	dummyNext := &RefreshToken{ID: uuid.New(), SessionID: issued.Session.ID, UserID: user.ID, FamilyID: uuid.New(), TokenHash: "dummy", ExpiresAt: time.Now().UTC().Add(time.Hour), CreatedAt: time.Now().UTC()}
	if err := repo.RotateRefreshToken(ctx, missingID, dummyNext, issued.Session, "dummy-sess", time.Now().UTC(), true); !errors.Is(err, ErrRefreshTokenNotFound) {
		t.Fatalf("expected ErrRefreshTokenNotFound from repository, got %v", err)
	}

	var activeSess int64
	if err := db.Model(&Session{}).Where("id = ? AND revoked_at IS NULL", issued.Session.ID.String()).Count(&activeSess).Error; err != nil {
		t.Fatalf("count active sessions: %v", err)
	}
	if activeSess != 1 {
		t.Fatalf("expected existing session untouched, got %d active", activeSess)
	}
	var reuseEvents int64
	if err := db.Model(&AuthenticationEvent{}).Where("event_type = ?", "token_reuse_detected").Count(&reuseEvents).Error; err != nil {
		t.Fatalf("count reuse events: %v", err)
	}
	if reuseEvents != 0 {
		t.Fatalf("expected 0 token_reuse_detected events for missing token, got %d", reuseEvents)
	}
}

func TestRotateRefreshToken_ClassificationDBErrorPropagates(t *testing.T) {
	svc, repo, _, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}

	// 1. DB error during FindRefreshTokenByHash must return 500, not 401.
	findFailRepo := &failingRotateRepo{
		SessionRepositoryInterface: repo,
		findErr:                    errors.New("db connection lost"),
	}
	svc.Repository = findFailRepo
	_, err = svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusInternalServerError)
	if findFailRepo.revoked {
		t.Fatalf("expected no family revocation on lookup DB error")
	}

	// 2. DB error during RotateRefreshToken / classification must return 500 and not revoke family.
	rotFailRepo := &failingRotateRepo{
		SessionRepositoryInterface: repo,
		rotateErr:                  errors.New("classification query failed"),
	}
	svc.Repository = rotFailRepo
	_, err = svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusInternalServerError)
	if rotFailRepo.revoked {
		t.Fatalf("expected no family revocation on rotate DB error")
	}
}

func TestRotateRefreshToken_ConcurrentReuseAtMostOneWinnerAndFamilyRevoked(t *testing.T) {
	svc, _, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}

	start := make(chan struct{})
	type result struct {
		issued *IssuedSession
		err    error
	}
	results := make([]result, 2)
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			<-start
			res, rotErr := svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
			results[idx] = result{issued: res, err: rotErr}
		}(i)
	}
	close(start)
	wg.Wait()

	successes := 0
	failures := 0
	var winner *IssuedSession
	for _, r := range results {
		if r.err == nil {
			successes++
			winner = r.issued
		} else {
			failures++
			assertAppErrorStatus(t, r.err, http.StatusUnauthorized)
		}
	}
	if successes > 1 || failures == 0 {
		t.Fatalf("expected at most 1 success and at least 1 failure, got successes=%d failures=%d", successes, failures)
	}

	// Because reuse was detected concurrently, no active refresh token or session may remain.
	var activeTokens int64
	if err := db.Model(&RefreshToken{}).
		Where("session_id = ? AND used_at IS NULL AND revoked_at IS NULL", issued.Session.ID.String()).
		Count(&activeTokens).Error; err != nil {
		t.Fatalf("count active tokens: %v", err)
	}
	if activeTokens != 0 {
		t.Fatalf("expected 0 active refresh tokens after concurrent reuse, got %d", activeTokens)
	}
	if winner != nil {
		if _, err := svc.Rotate(ctx, winner.RawRefresh, "127.0.0.1", "test-agent"); err == nil {
			t.Fatalf("expected winner token to be unusable after concurrent reuse revocation")
		}
	}
}

func TestRotateRefreshToken_RevokeFamilyDBFailurePropagates(t *testing.T) {
	svc, repo, _, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}
	// Mark token as already used to trigger reuse detection path.
	if _, err := svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent"); err != nil {
		t.Fatalf("first rotate failed: %v", err)
	}

	failRepo := &failingRevokeRepo{
		SessionRepositoryInterface: repo,
		revokeErr:                  errors.New("db unavailable"),
	}
	svc.Repository = failRepo

	_, err = svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusInternalServerError)

	foundAudit := false
	for _, evt := range failRepo.events {
		if evt.EventType == "token_reuse_revocation_failed" && evt.Outcome == "failure" {
			foundAudit = true
		}
	}
	if !foundAudit {
		t.Fatalf("expected token_reuse_revocation_failed audit event, got %+v", failRepo.events)
	}
}

func TestAbsoluteSessionLifetime_CapsSlidingExpiryAndRejectsWithoutReuseRevocation(t *testing.T) {
	svc, _, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}

	// Cap sliding expiration when absolute_expires_at is sooner than now + SessionTTL.
	nearCap := time.Now().UTC().Add(2 * time.Hour).Truncate(time.Second)
	if err := db.Model(&Session{}).
		Where("id = ?", issued.Session.ID.String()).
		Update("absolute_expires_at", nearCap).Error; err != nil {
		t.Fatalf("set near absolute cap: %v", err)
	}

	rotated, err := svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("rotate within cap failed: %v", err)
	}
	if rotated.Session.ExpiresAt.After(nearCap) {
		t.Fatalf("expected sliding expires_at (%v) capped at absolute_expires_at (%v)", rotated.Session.ExpiresAt, nearCap)
	}

	// Expire absolute lifetime; Rotate must return 401 and NOT trigger reuse detection.
	pastCap := time.Now().UTC().Add(-time.Second)
	if err := db.Model(&Session{}).
		Where("id = ?", issued.Session.ID.String()).
		Update("absolute_expires_at", pastCap).Error; err != nil {
		t.Fatalf("expire absolute cap: %v", err)
	}

	_, err = svc.Rotate(ctx, rotated.RawRefresh, "127.0.0.1", "test-agent")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	var reuseEvents int64
	if err := db.Model(&AuthenticationEvent{}).
		Where("session_id = ? AND event_type = ?", issued.Session.ID.String(), "token_reuse_detected").
		Count(&reuseEvents).Error; err != nil {
		t.Fatalf("count reuse events: %v", err)
	}
	if reuseEvents != 0 {
		t.Fatalf("expected 0 reuse events on absolute expiry, got %d", reuseEvents)
	}
}

func TestAbsoluteSessionLifetime_NullAllowedWhenUnenforcedAndFailsClosedWhenEnforced(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}
	if err := db.Model(&Session{}).
		Where("id = ?", issued.Session.ID.String()).
		Update("absolute_expires_at", nil).Error; err != nil {
		t.Fatalf("clear absolute_expires_at: %v", err)
	}

	// Stage 3 (enforce=false, default): existing NULL rows remain usable during rollout.
	svc.Config.AbsoluteSessionTTLEnforce = false
	if _, err := svc.ValidateSessionByID(ctx, issued.Session.ID); err != nil {
		t.Fatalf("expected ValidateSessionByID to allow NULL when enforce=false, got %v", err)
	}
	if _, _, _, err := svc.ValidateSessionByToken(ctx, issued.RawSession); err != nil {
		t.Fatalf("expected ValidateSessionByToken to allow NULL when enforce=false, got %v", err)
	}
	list, err := svc.ListActive(ctx, user.ID, issued.Session.ID)
	if err != nil || len(list) != 1 {
		t.Fatalf("expected ListActive to include NULL row when enforce=false, got len=%d err=%v", len(list), err)
	}
	rotated, err := svc.Rotate(ctx, issued.RawRefresh, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("expected Rotate to allow NULL when enforce=false, got %v", err)
	}

	// Stage 4 (enforce=true): NULL absolute_expires_at fails closed across all paths.
	svc.Config.AbsoluteSessionTTLEnforce = true
	if _, err := svc.ValidateSessionByID(ctx, rotated.Session.ID); err == nil {
		t.Fatalf("expected ValidateSessionByID to reject NULL absolute_expires_at")
	} else {
		assertAppErrorStatus(t, err, http.StatusUnauthorized)
	}
	if _, _, _, err := svc.ValidateSessionByToken(ctx, rotated.RawSession); err == nil {
		t.Fatalf("expected ValidateSessionByToken to reject NULL absolute_expires_at")
	} else {
		assertAppErrorStatus(t, err, http.StatusUnauthorized)
	}
	enforcedList, err := svc.ListActive(ctx, user.ID, rotated.Session.ID)
	if err != nil || len(enforcedList) != 0 {
		t.Fatalf("expected ListActive to exclude NULL row when enforce=true, got len=%d err=%v", len(enforcedList), err)
	}
	if _, err := svc.Rotate(ctx, rotated.RawRefresh, "127.0.0.1", "test-agent"); err == nil {
		t.Fatalf("expected Rotate to reject NULL absolute_expires_at")
	} else {
		assertAppErrorStatus(t, err, http.StatusUnauthorized)
	}
	// Repository conditional UPDATE must also reject NULL absolute_expires_at when enforce=true.
	tok, err := repo.FindRefreshTokenByHash(ctx, shared.HashToken(rotated.RawRefresh))
	if err != nil {
		t.Fatalf("find refresh token: %v", err)
	}
	dummyNext := &RefreshToken{ID: uuid.New(), SessionID: rotated.Session.ID, UserID: user.ID, FamilyID: tok.FamilyID, TokenHash: "dummy", ExpiresAt: time.Now().UTC().Add(time.Hour), CreatedAt: time.Now().UTC()}
	if err := repo.RotateRefreshToken(ctx, tok.ID, dummyNext, rotated.Session, "dummy-sess", time.Now().UTC(), true); !errors.Is(err, ErrSessionNotFound) {
		t.Fatalf("expected ErrSessionNotFound for NULL absolute_expires_at, got %v", err)
	}
}

func TestBackfillAbsoluteExpiresAt_IdempotentAndNoGracePeriod(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	issued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "test-agent")
	if err != nil {
		t.Fatalf("issue failed: %v", err)
	}
	created := time.Date(2026, 1, 1, 12, 0, 0, 0, time.UTC)
	if err := db.Model(&Session{}).
		Where("id = ?", issued.Session.ID.String()).
		Updates(map[string]any{"created_at": created, "absolute_expires_at": nil}).Error; err != nil {
		t.Fatalf("prepare null row: %v", err)
	}

	ttl := 90 * 24 * time.Hour
	updated, err := repo.BackfillAbsoluteExpiresAt(ctx, ttl, 10)
	if err != nil {
		t.Fatalf("backfill failed: %v", err)
	}
	if updated != 1 {
		t.Fatalf("expected 1 row backfilled, got %d", updated)
	}

	var sess Session
	if err := db.Take(&sess, "id = ?", issued.Session.ID.String()).Error; err != nil {
		t.Fatalf("reload session: %v", err)
	}
	want := created.Add(ttl)
	if sess.AbsoluteExpiresAt == nil || !sess.AbsoluteExpiresAt.UTC().Equal(want) {
		t.Fatalf("expected absolute_expires_at=%v, got %v", want, sess.AbsoluteExpiresAt)
	}

	// Second run is a no-op (idempotent).
	updatedAgain, err := repo.BackfillAbsoluteExpiresAt(ctx, ttl, 10)
	if err != nil {
		t.Fatalf("second backfill failed: %v", err)
	}
	if updatedAgain != 0 {
		t.Fatalf("expected 0 rows on second backfill, got %d", updatedAgain)
	}
}

func TestListActive_IncludesClientType(t *testing.T) {
	svc, repo, _, user := newTestSessionService(t)
	ctx := context.Background()

	prepared, err := svc.PrepareSession(ctx, user.ID, ClientTypeDesktop, ClientIDDesktop, "127.0.0.1", "Referenzo Desktop")
	if err != nil {
		t.Fatalf("prepare session failed: %v", err)
	}
	if err := repo.CreateSession(ctx, prepared.Session, prepared.Refresh, prepared.Device); err != nil {
		t.Fatalf("create session failed: %v", err)
	}

	list, err := svc.ListActive(ctx, user.ID, prepared.Session.ID)
	if err != nil {
		t.Fatalf("list active failed: %v", err)
	}
	if len(list) != 1 || list[0].ClientType != ClientTypeDesktop {
		t.Fatalf("expected 1 desktop session, got %+v", list)
	}
}

func TestCreateSessionTx_RollbackLeavesZeroPartialRecords(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	// Seed an existing session whose device ID we will intentionally collide with
	// to force CreateSessionTx to fail after inserting sessions and refresh_tokens.
	existing, err := svc.PrepareSession(ctx, user.ID, ClientTypeWeb, ClientIDWeb, "127.0.0.1", "existing-agent")
	if err != nil {
		t.Fatalf("prepare existing session: %v", err)
	}
	if err := repo.CreateSession(ctx, existing.Session, existing.Refresh, existing.Device); err != nil {
		t.Fatalf("create existing session: %v", err)
	}

	// Case 1: RefreshToken unique constraint failure rolls back Session.
	dupRefresh, err := svc.PrepareSession(ctx, user.ID, ClientTypeDesktop, ClientIDDesktop, "127.0.0.1", "desktop-1")
	if err != nil {
		t.Fatalf("prepare dupRefresh session: %v", err)
	}
	dupRefresh.Refresh.TokenHash = existing.Refresh.TokenHash
	if err := repo.CreateSession(ctx, dupRefresh.Session, dupRefresh.Refresh, dupRefresh.Device); err == nil {
		t.Fatal("expected CreateSession to fail on duplicate refresh token hash")
	}
	assertSessionAbsent(t, db, dupRefresh.Session.ID)

	// Case 2: SessionDevice primary key failure rolls back both Session and RefreshToken.
	dupDevice, err := svc.PrepareSession(ctx, user.ID, ClientTypeDesktop, ClientIDDesktop, "127.0.0.1", "desktop-2")
	if err != nil {
		t.Fatalf("prepare dupDevice session: %v", err)
	}
	dupDevice.Device.ID = existing.Device.ID
	if err := repo.CreateSession(ctx, dupDevice.Session, dupDevice.Refresh, dupDevice.Device); err == nil {
		t.Fatal("expected CreateSession to fail on duplicate session device ID")
	}
	assertSessionAbsent(t, db, dupDevice.Session.ID)
}

func assertSessionAbsent(t *testing.T, db *gorm.DB, sessionID uuid.UUID) {
	t.Helper()
	var sessCount, refreshCount, deviceCount int64
	if err := db.Model(&Session{}).Where("id = ?", sessionID.String()).Count(&sessCount).Error; err != nil {
		t.Fatalf("count sessions: %v", err)
	}
	if err := db.Model(&RefreshToken{}).Where("session_id = ?", sessionID.String()).Count(&refreshCount).Error; err != nil {
		t.Fatalf("count refresh tokens: %v", err)
	}
	if err := db.Model(&SessionDevice{}).Where("session_id = ?", sessionID.String()).Count(&deviceCount).Error; err != nil {
		t.Fatalf("count session devices: %v", err)
	}
	if sessCount != 0 || refreshCount != 0 || deviceCount != 0 {
		t.Fatalf("expected zero partial records after rollback, got sessions=%d refresh_tokens=%d session_devices=%d",
			sessCount, refreshCount, deviceCount)
	}
}

func TestRotateForClient_CrossClientRejectedWithoutMutation(t *testing.T) {
	svc, repo, db, user := newTestSessionService(t)
	ctx := context.Background()

	// Issue a web session.
	webIssued, err := svc.Issue(ctx, user.ID, "127.0.0.1", "web-browser")
	if err != nil {
		t.Fatalf("issue web session: %v", err)
	}
	// Issue a desktop session.
	desktopPrep, err := svc.PrepareSession(ctx, user.ID, ClientTypeDesktop, ClientIDDesktop, "127.0.0.1", "desktop-app")
	if err != nil {
		t.Fatalf("prepare desktop session: %v", err)
	}
	if err := repo.CreateSession(ctx, desktopPrep.Session, desktopPrep.Refresh, desktopPrep.Device); err != nil {
		t.Fatalf("create desktop session: %v", err)
	}
	desktopIssued := desktopPrep.Issued

	// 1. Desktop refresh token rejected on web rotation.
	_, err = svc.RotateForClient(ctx, desktopIssued.RawRefresh, ClientTypeWeb, "127.0.0.1", "web-browser")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	// 2. Web refresh token rejected on desktop rotation.
	_, err = svc.RotateForClient(ctx, webIssued.RawRefresh, ClientTypeDesktop, "127.0.0.1", "desktop-app")
	assertAppErrorStatus(t, err, http.StatusUnauthorized)

	// Verify neither token was consumed, revoked, nor triggered reuse detection.
	for _, tc := range []struct {
		name  string
		token string
		sid   uuid.UUID
	}{
		{"web", webIssued.RawRefresh, webIssued.Session.ID},
		{"desktop", desktopIssued.RawRefresh, desktopIssued.Session.ID},
	} {
		tok, findErr := repo.FindRefreshTokenByHash(ctx, shared.HashToken(tc.token))
		if findErr != nil {
			t.Fatalf("%s find token: %v", tc.name, findErr)
		}
		if tok.UsedAt != nil || tok.RevokedAt != nil {
			t.Fatalf("%s token was mutated on cross-client rejection: used_at=%v revoked_at=%v", tc.name, tok.UsedAt, tok.RevokedAt)
		}
		var reuseEvents int64
		if countErr := db.Model(&AuthenticationEvent{}).
			Where("session_id = ? AND event_type = ?", tc.sid.String(), "token_reuse_detected").
			Count(&reuseEvents).Error; countErr != nil {
			t.Fatalf("%s count reuse events: %v", tc.name, countErr)
		}
		if reuseEvents != 0 {
			t.Fatalf("%s expected 0 reuse events, got %d", tc.name, reuseEvents)
		}
	}

	// Both tokens must still rotate cleanly on their own client type and return RefreshExpiry.
	webRot, err := svc.RotateForClient(ctx, webIssued.RawRefresh, ClientTypeWeb, "127.0.0.1", "web-browser")
	if err != nil {
		t.Fatalf("web rotate should still succeed: %v", err)
	}
	if webRot.RefreshExpiry.IsZero() {
		t.Fatalf("expected non-zero RefreshExpiry for web rotation")
	}

	desktopRot, err := svc.RotateForClient(ctx, desktopIssued.RawRefresh, ClientTypeDesktop, "127.0.0.1", "desktop-app")
	if err != nil {
		t.Fatalf("desktop rotate should still succeed: %v", err)
	}
	if desktopRot.RefreshExpiry.IsZero() {
		t.Fatalf("expected non-zero RefreshExpiry for desktop rotation")
	}
}
