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

func (r *failingRotateRepo) RotateRefreshToken(ctx context.Context, oldID uuid.UUID, next *RefreshToken, session *Session, newSessHash string, now time.Time) error {
	if r.rotateErr != nil {
		return r.rotateErr
	}
	return r.SessionRepositoryInterface.RotateRefreshToken(ctx, oldID, next, session, newSessHash, now)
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
		SessionTTL:      24 * time.Hour,
		RefreshTokenTTL: 72 * time.Hour,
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
	if err := repo.RotateRefreshToken(ctx, tok.ID, dummyNext, issued.Session, "dummy-sess", time.Now().UTC()); !errors.Is(err, ErrRefreshTokenExpired) {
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
	if err := repo.RotateRefreshToken(ctx, tok.ID, dummyNext, issued.Session, "dummy-sess", time.Now().UTC()); !errors.Is(err, ErrRefreshTokenRevoked) {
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
	if err := repo.RotateRefreshToken(ctx, missingID, dummyNext, issued.Session, "dummy-sess", time.Now().UTC()); !errors.Is(err, ErrRefreshTokenNotFound) {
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
