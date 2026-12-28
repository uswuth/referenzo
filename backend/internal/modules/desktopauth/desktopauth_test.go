package desktopauth

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/platform/testdb"
	"referenzo/backend/internal/shared"
)

func newTestDesktopAuthEnv(t *testing.T) (*DesktopAuthService, *DesktopAuthRepository, *gorm.DB, *identity.User, func(uuid.UUID)) {
	t.Helper()
	db := testdb.Open(t,
		&identity.User{},
		&sessions.Session{},
		&sessions.RefreshToken{},
		&sessions.SessionDevice{},
		&sessions.AuthenticationEvent{},
		&DesktopAuthTransaction{},
	)

	user := &identity.User{
		ID:                 uuid.New(),
		Status:             identity.StatusActive,
		CredentialsVersion: 1,
		CreatedAt:          time.Now().UTC(),
		UpdatedAt:          time.Now().UTC(),
	}
	if err := db.Create(user).Error; err != nil {
		t.Fatalf("create user: %v", err)
	}
	var txMu sync.Mutex
	var txIDs []uuid.UUID
	trackTx := func(id uuid.UUID) {
		if id == uuid.Nil {
			return
		}
		txMu.Lock()
		txIDs = append(txIDs, id)
		txMu.Unlock()
	}
	t.Cleanup(func() {
		db.Where("user_id = ?", user.ID).Delete(&sessions.AuthenticationEvent{})
		db.Where("user_id = ?", user.ID).Delete(&sessions.RefreshToken{})
		db.Where("session_id IN (?)", db.Model(&sessions.Session{}).Select("id").Where("user_id = ?", user.ID)).Delete(&sessions.SessionDevice{})
		db.Where("user_id = ?", user.ID).Delete(&sessions.Session{})
		txMu.Lock()
		ids := append([]uuid.UUID(nil), txIDs...)
		txMu.Unlock()
		if len(ids) > 0 {
			db.Where("id IN ?", ids).Delete(&DesktopAuthTransaction{})
		}
		db.Where("id = ?", user.ID).Delete(&identity.User{})
	})

	cfg := &config.Config{
		AccessTokenTTL:            15 * time.Minute,
		SessionTTL:                7 * 24 * time.Hour,
		AbsoluteSessionTTL:        90 * 24 * time.Hour,
		AbsoluteSessionTTLEnforce: true,
		RefreshTokenTTL:           30 * 24 * time.Hour,
	}
	idRepo := &identity.IdentityRepository{DB: db}
	sessRepo := &sessions.SessionRepository{DB: db}
	sessSvc := &sessions.SessionService{
		Repository: sessRepo,
		Identity:   idRepo,
		Config:     cfg,
		JWT:        shared.NewJWTManager("test-secret-key-must-be-at-least-32-bytes-long", "referenzo", "referenzo-api", cfg.AccessTokenTTL),
	}
	repo := &DesktopAuthRepository{DB: db}
	svc := &DesktopAuthService{
		Repository:        repo,
		SessionRepository: sessRepo,
		SessionService:    sessSvc,
	}
	return svc, repo, db, user, trackTx
}

func makePKCEPair(verifier string) (string, string) {
	sum := sha256.Sum256([]byte(verifier))
	return verifier, base64.RawURLEncoding.EncodeToString(sum[:])
}

func assertHTTPStatus(t *testing.T, err error, want int) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected HTTP %d error, got nil", want)
	}
	appErr, ok := err.(*shared.AppError)
	if !ok {
		t.Fatalf("expected *shared.AppError (HTTP %d), got %T: %v", want, err, err)
	}
	if appErr.HTTPStatus != want {
		t.Fatalf("expected HTTP %d, got %d (%s)", want, appErr.HTTPStatus, appErr.Message)
	}
}

func TestValidateLoopbackRedirectURI(t *testing.T) {
	valid := []string{
		"http://127.0.0.1:8080/oauth/callback",
		"http://127.0.0.1:1/oauth/callback",
		"http://127.0.0.1:65535/oauth/callback",
	}
	for _, u := range valid {
		if err := validateLoopbackRedirectURI(u); err != nil {
			t.Fatalf("expected %q to be valid, got %v", u, err)
		}
	}

	invalid := []string{
		"",
		"https://127.0.0.1:8080/oauth/callback",
		"http://localhost:8080/oauth/callback",
		"http://[::1]:8080/oauth/callback",
		"http://127.0.0.1:0/oauth/callback",
		"http://127.0.0.1:65536/oauth/callback",
		"http://127.0.0.1:08080/oauth/callback",
		"http://127.0.0.1/oauth/callback",
		"http://user:pass@127.0.0.1:8080/oauth/callback",
		"http://127.0.0.1:8080/oauth/callback?x=1",
		"http://127.0.0.1:8080/oauth/callback#frag",
		"http://127.0.0.1:8080/oauth/callback/",
		"http://127.0.0.1:8080/oauth/%63allback",
		"http://127.0.0.1:8080/other",
		"urn:ietf:wg:oauth:2.0:oob",
		"https://evil.example/oauth/callback",
	}
	for _, u := range invalid {
		if err := validateLoopbackRedirectURI(u); err == nil {
			t.Fatalf("expected %q to be rejected, got nil", u)
		}
	}
}

func TestAuthorizeValidation(t *testing.T) {
	svc, _, _, _, _ := newTestDesktopAuthEnv(t)
	ctx := context.Background()
	_, challenge := makePKCEPair(strings.Repeat("a", 43))
	state := strings.Repeat("s", 32)

	// Unsupported client_id
	_, err := svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            "unknown-client",
		RedirectURI:         "http://127.0.0.1:49152/oauth/callback",
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               state,
	})
	assertHTTPStatus(t, err, http.StatusBadRequest)

	// Non-S256 method
	_, err = svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         "http://127.0.0.1:49152/oauth/callback",
		CodeChallenge:       challenge,
		CodeChallengeMethod: "plain",
		State:               state,
	})
	assertHTTPStatus(t, err, http.StatusBadRequest)

	// Short state
	_, err = svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         "http://127.0.0.1:49152/oauth/callback",
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               "short",
	})
	assertHTTPStatus(t, err, http.StatusBadRequest)
}

func TestApproveExchangeRefreshAndReplay(t *testing.T) {
	svc, _, db, user, trackTx := newTestDesktopAuthEnv(t)
	ctx := context.Background()
	verifier, challenge := makePKCEPair("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
	state := "state-1234567890-abcdefghijklmnopqrstuvwxyz"
	redirectURI := "http://127.0.0.1:51234/oauth/callback"

	authRes, err := svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         redirectURI,
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               state,
	})
	if err != nil {
		t.Fatalf("authorize: %v", err)
	}
	txID := uuid.MustParse(authRes.TransactionID)
	trackTx(txID)

	// Metadata must expose status/client_id/expires_at only.
	meta, err := svc.GetTransaction(ctx, txID)
	if err != nil {
		t.Fatalf("get tx: %v", err)
	}
	if meta.Status != StatusPending {
		t.Fatalf("expected pending, got %s", meta.Status)
	}

	// Approve transitions pending -> approved and clears state.
	approveRes, err := svc.Approve(ctx, txID, user.ID, "127.0.0.1", "browser")
	if err != nil {
		t.Fatalf("approve: %v", err)
	}
	parsedCB, err := url.Parse(approveRes.RedirectURL)
	if err != nil {
		t.Fatalf("parse callback url: %v", err)
	}
	code := parsedCB.Query().Get("code")
	if code == "" || parsedCB.Query().Get("state") != state {
		t.Fatalf("callback missing code or mismatched state: %s", approveRes.RedirectURL)
	}

	var stored DesktopAuthTransaction
	if err := db.Take(&stored, "id = ?", txID.String()).Error; err != nil {
		t.Fatalf("load tx: %v", err)
	}
	if stored.Status != StatusApproved || stored.State != nil || stored.CodeHash == nil {
		t.Fatalf("expected approved with NULL state and non-NULL code_hash, got status=%s state=%v code_hash=%v",
			stored.Status, stored.State, stored.CodeHash)
	}

	// Second approve fails with 409 Conflict.
	_, err = svc.Approve(ctx, txID, user.ID, "127.0.0.1", "browser")
	assertHTTPStatus(t, err, http.StatusConflict)

	// Wrong code must NOT burn the legitimate approved transaction.
	_, err = svc.Exchange(ctx, ExchangeRequest{
		Code:         "wrong-code-value",
		CodeVerifier: verifier,
		ClientID:     sessions.ClientIDDesktop,
		RedirectURI:  redirectURI,
	}, "127.0.0.1", "desktop")
	assertHTTPStatus(t, err, http.StatusUnauthorized)

	if err := db.Take(&stored, "id = ?", txID.String()).Error; err != nil {
		t.Fatalf("reload tx after wrong code: %v", err)
	}
	if stored.Status != StatusApproved {
		t.Fatalf("wrong code must not invalidate approved tx, got status=%s", stored.Status)
	}

	// Legitimate exchange succeeds and creates exactly one desktop session.
	tokens, err := svc.Exchange(ctx, ExchangeRequest{
		Code:         code,
		CodeVerifier: verifier,
		ClientID:     sessions.ClientIDDesktop,
		RedirectURI:  redirectURI,
	}, "127.0.0.1", "desktop")
	if err != nil {
		t.Fatalf("exchange: %v", err)
	}
	if tokens.AccessToken == "" || tokens.RefreshToken == "" || tokens.ClientType != sessions.ClientTypeDesktop {
		t.Fatalf("unexpected token response: %+v", tokens)
	}

	// Replay fails with 401.
	_, err = svc.Exchange(ctx, ExchangeRequest{
		Code:         code,
		CodeVerifier: verifier,
		ClientID:     sessions.ClientIDDesktop,
		RedirectURI:  redirectURI,
	}, "127.0.0.1", "desktop")
	assertHTTPStatus(t, err, http.StatusUnauthorized)

	// Desktop refresh reuses existing SessionService.RotateForClient and returns real expiry.
	rotated, err := svc.Refresh(ctx, DesktopRefreshRequest{RefreshToken: tokens.RefreshToken}, "127.0.0.1", "desktop")
	if err != nil {
		t.Fatalf("desktop refresh: %v", err)
	}
	if rotated.AccessToken == "" || rotated.RefreshToken == "" || rotated.RefreshToken == tokens.RefreshToken {
		t.Fatalf("expected rotated refresh token")
	}
	if rotated.RefreshExpiresAt.IsZero() || !rotated.RefreshExpiresAt.After(time.Now().UTC()) {
		t.Fatalf("expected future non-zero RefreshExpiresAt, got %v", rotated.RefreshExpiresAt)
	}

	var sessCount int64
	if err := db.Model(&sessions.Session{}).Where("user_id = ? AND client_type = ?", user.ID.String(), sessions.ClientTypeDesktop).Count(&sessCount).Error; err != nil {
		t.Fatalf("count desktop sessions: %v", err)
	}
	if sessCount != 1 {
		t.Fatalf("expected exactly 1 desktop session, got %d", sessCount)
	}

	var successEvents int64
	if err := db.Model(&sessions.AuthenticationEvent{}).Where("event_type = ? AND outcome = ?", "desktop_auth_exchange", "success").Count(&successEvents).Error; err != nil {
		t.Fatalf("count success events: %v", err)
	}
	if successEvents != 1 {
		t.Fatalf("expected 1 desktop_auth_exchange success event, got %d", successEvents)
	}
}

func TestWrongPKCEVerifierBurnsValidCode(t *testing.T) {
	svc, _, db, user, trackTx := newTestDesktopAuthEnv(t)
	ctx := context.Background()
	verifier, challenge := makePKCEPair("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
	state := strings.Repeat("q", 32)
	redirectURI := "http://127.0.0.1:51235/oauth/callback"

	authRes, err := svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         redirectURI,
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               state,
	})
	if err != nil {
		t.Fatalf("authorize: %v", err)
	}
	txID := uuid.MustParse(authRes.TransactionID)
	trackTx(txID)
	approveRes, err := svc.Approve(ctx, txID, user.ID, "127.0.0.1", "browser")
	if err != nil {
		t.Fatalf("approve: %v", err)
	}
	parsedCB, _ := url.Parse(approveRes.RedirectURL)
	code := parsedCB.Query().Get("code")

	// Valid code + wrong PKCE verifier must burn the code and create 0 sessions.
	_, err = svc.Exchange(ctx, ExchangeRequest{
		Code:         code,
		CodeVerifier: strings.Repeat("x", 43),
		ClientID:     sessions.ClientIDDesktop,
		RedirectURI:  redirectURI,
	}, "127.0.0.1", "desktop")
	assertHTTPStatus(t, err, http.StatusUnauthorized)

	var stored DesktopAuthTransaction
	if err := db.Take(&stored, "id = ?", txID.String()).Error; err != nil {
		t.Fatalf("load tx: %v", err)
	}
	if stored.Status != StatusConsumed {
		t.Fatalf("expected valid code burned (consumed) on wrong PKCE, got %s", stored.Status)
	}

	// Legitimate verifier must now fail because the code was burned.
	_, err = svc.Exchange(ctx, ExchangeRequest{
		Code:         code,
		CodeVerifier: verifier,
		ClientID:     sessions.ClientIDDesktop,
		RedirectURI:  redirectURI,
	}, "127.0.0.1", "desktop")
	assertHTTPStatus(t, err, http.StatusUnauthorized)

	var sessCount int64
	if err := db.Model(&sessions.Session{}).Where("user_id = ?", user.ID).Count(&sessCount).Error; err != nil {
		t.Fatalf("count sessions: %v", err)
	}
	if sessCount != 0 {
		t.Fatalf("expected 0 sessions created, got %d", sessCount)
	}

	var failEvents int64
	if err := db.Model(&sessions.AuthenticationEvent{}).Where("user_id = ? AND event_type = ? AND outcome = ?", user.ID.String(), "desktop_auth_exchange_failed", "failure").Count(&failEvents).Error; err != nil {
		t.Fatalf("count failure events: %v", err)
	}
	if failEvents != 1 {
		t.Fatalf("expected 1 desktop_auth_exchange_failed event, got %d", failEvents)
	}
}

func TestDenyClearsStateAndReturnsAccessDenied(t *testing.T) {
	svc, _, db, user, trackTx := newTestDesktopAuthEnv(t)
	ctx := context.Background()
	_, challenge := makePKCEPair(strings.Repeat("v", 43))
	state := strings.Repeat("d", 32)
	redirectURI := "http://127.0.0.1:51236/oauth/callback"

	authRes, err := svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         redirectURI,
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               state,
	})
	if err != nil {
		t.Fatalf("authorize: %v", err)
	}
	txID := uuid.MustParse(authRes.TransactionID)
	trackTx(txID)

	denyRes, err := svc.Deny(ctx, txID, user.ID, "127.0.0.1", "browser")
	if err != nil {
		t.Fatalf("deny: %v", err)
	}
	parsedCB, _ := url.Parse(denyRes.RedirectURL)
	if parsedCB.Query().Get("error") != "access_denied" || parsedCB.Query().Get("state") != state {
		t.Fatalf("unexpected deny callback: %s", denyRes.RedirectURL)
	}

	var stored DesktopAuthTransaction
	if err := db.Take(&stored, "id = ?", txID.String()).Error; err != nil {
		t.Fatalf("load tx: %v", err)
	}
	if stored.Status != StatusDenied || stored.State != nil {
		t.Fatalf("expected denied with NULL state, got status=%s state=%v", stored.Status, stored.State)
	}
}

func TestConcurrentExchangeAllowsSingleSession(t *testing.T) {
	svc, _, db, user, trackTx := newTestDesktopAuthEnv(t)
	ctx := context.Background()
	verifier, challenge := makePKCEPair("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")
	state := strings.Repeat("c", 32)
	redirectURI := "http://127.0.0.1:51237/oauth/callback"

	authRes, err := svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         redirectURI,
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               state,
	})
	if err != nil {
		t.Fatalf("authorize: %v", err)
	}
	txID := uuid.MustParse(authRes.TransactionID)
	trackTx(txID)
	approveRes, err := svc.Approve(ctx, txID, user.ID, "127.0.0.1", "browser")
	if err != nil {
		t.Fatalf("approve: %v", err)
	}
	parsedCB, _ := url.Parse(approveRes.RedirectURL)
	code := parsedCB.Query().Get("code")

	start := make(chan struct{})
	errs := make([]error, 2)
	var wg sync.WaitGroup
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			<-start
			_, errs[idx] = svc.Exchange(ctx, ExchangeRequest{
				Code:         code,
				CodeVerifier: verifier,
				ClientID:     sessions.ClientIDDesktop,
				RedirectURI:  redirectURI,
			}, "127.0.0.1", "desktop")
		}(i)
	}
	close(start)
	wg.Wait()

	successes := 0
	failures := 0
	for _, e := range errs {
		if e == nil {
			successes++
		} else {
			failures++
			assertHTTPStatus(t, e, http.StatusUnauthorized)
		}
	}
	if successes != 1 || failures != 1 {
		t.Fatalf("expected 1 success and 1 failure, got successes=%d failures=%d", successes, failures)
	}

	var sessCount int64
	if err := db.Model(&sessions.Session{}).Where("user_id = ?", user.ID).Count(&sessCount).Error; err != nil {
		t.Fatalf("count sessions: %v", err)
	}
	if sessCount != 1 {
		t.Fatalf("expected exactly 1 desktop session, got %d", sessCount)
	}
}

func TestExpiredTransactionEnforcedAndClearsState(t *testing.T) {
	svc, _, db, user, trackTx := newTestDesktopAuthEnv(t)
	ctx := context.Background()
	_, challenge := makePKCEPair(strings.Repeat("e", 43))
	state := strings.Repeat("t", 32)
	redirectURI := "http://127.0.0.1:51238/oauth/callback"

	authRes, err := svc.Authorize(ctx, AuthorizeRequest{
		ClientID:            sessions.ClientIDDesktop,
		RedirectURI:         redirectURI,
		CodeChallenge:       challenge,
		CodeChallengeMethod: PKCEMethodS256,
		State:               state,
	})
	if err != nil {
		t.Fatalf("authorize: %v", err)
	}
	txID := uuid.MustParse(authRes.TransactionID)
	trackTx(txID)
	past := time.Now().UTC().Add(-time.Second)
	if err := db.Model(&DesktopAuthTransaction{}).Where("id = ?", txID.String()).Update("expires_at", past).Error; err != nil {
		t.Fatalf("expire tx: %v", err)
	}

	meta, err := svc.GetTransaction(ctx, txID)
	if err != nil {
		t.Fatalf("get expired tx: %v", err)
	}
	if meta.Status != StatusExpired {
		t.Fatalf("expected expired status, got %s", meta.Status)
	}

	var stored DesktopAuthTransaction
	if err := db.Take(&stored, "id = ?", txID.String()).Error; err != nil {
		t.Fatalf("reload expired tx: %v", err)
	}
	if stored.State != nil {
		t.Fatalf("expected state cleared to NULL on expiry")
	}

	_, err = svc.Approve(ctx, txID, user.ID, "127.0.0.1", "browser")
	assertHTTPStatus(t, err, http.StatusConflict)
}
