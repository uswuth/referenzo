package auth

import (
	"context"
	"crypto/subtle"
	"errors"
	"fmt"
	"net/url"
	"sync"
)

const (
	StateSignedOut   = "signed_out"
	StateAuthorizing = "authorizing"
	StateSignedIn    = "signed_in"
	StateError       = "error"
)

// AuthStatus is the non-secret authentication state exposed to the React UI.
// Access tokens and refresh tokens are never included.
type AuthStatus struct {
	State     string `json:"state"`
	UserID    string `json:"user_id,omitempty"`
	SessionID string `json:"session_id,omitempty"`
	Error     string `json:"error,omitempty"`
}

// DesktopAuthService coordinates the RFC 8252 + PKCE desktop OAuth flow inside
// the Go runtime.
type DesktopAuthService struct {
	cfg      Config
	client   *AuthClient
	browser  BrowserOpener
	sessions *SessionManager

	mu        sync.Mutex
	status    AuthStatus
	cancelRun context.CancelFunc
}

func NewDesktopAuthService(cfg Config, client *AuthClient, browser BrowserOpener, store CredentialStore) (*DesktopAuthService, error) {
	norm := cfg.withDefaults()
	if err := norm.Validate(); err != nil {
		return nil, err
	}
	if client == nil {
		client = NewAuthClient(norm.APIBaseURL, nil)
	}
	if browser == nil {
		browser = OSBrowserOpener{AllowInsecureLoopbackHTTP: norm.AllowInsecureLoopbackHTTP}
	}
	if store == nil {
		store = NewOSCredentialStore(DefaultCredentialTarget)
	}
	return &DesktopAuthService{
		cfg:      norm,
		client:   client,
		browser:  browser,
		sessions: NewSessionManager(client, store),
		status:   AuthStatus{State: StateSignedOut},
	}, nil
}

// GetStatus returns the current non-secret authentication status.
func (s *DesktopAuthService) GetStatus() AuthStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.status
}

// RestoreSession attempts to restore a previously stored desktop session.
func (s *DesktopAuthService) RestoreSession() AuthStatus {
	ctx, cancel := context.WithTimeout(context.Background(), s.cfg.HTTPTimeout)
	defer cancel()

	snap, err := s.sessions.Restore(ctx)
	if err != nil {
		if errors.Is(err, ErrCredentialsNotFound) {
			return s.setStatus(AuthStatus{State: StateSignedOut})
		}
		return s.setStatus(AuthStatus{State: StateError, Error: err.Error()})
	}
	return s.setStatus(AuthStatus{
		State:     StateSignedIn,
		UserID:    snap.UserID,
		SessionID: snap.SessionID,
	})
}

// StartLogin runs the complete OAuth 2.0 + PKCE (S256) flow in the system
// browser and blocks until completion, cancellation, or timeout.
func (s *DesktopAuthService) StartLogin() AuthStatus {
	s.CancelLogin()

	ctx, cancel := context.WithTimeout(context.Background(), s.cfg.AuthTimeout)
	s.mu.Lock()
	s.cancelRun = cancel
	s.status = AuthStatus{State: StateAuthorizing}
	s.mu.Unlock()
	defer func() {
		cancel()
		s.mu.Lock()
		s.cancelRun = nil
		s.mu.Unlock()
	}()

	pkce, err := GeneratePKCE()
	if err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: err.Error()})
	}
	expectedState, err := GenerateState()
	if err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: err.Error()})
	}

	listener, err := StartLoopbackListener()
	if err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: err.Error()})
	}
	defer listener.Close()

	authResp, err := s.client.Authorize(ctx, AuthorizeRequest{
		ClientID:            s.cfg.ClientID,
		RedirectURI:         listener.RedirectURI(),
		CodeChallenge:       pkce.Challenge,
		CodeChallengeMethod: pkce.Method,
		State:               expectedState,
	})
	if err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: fmt.Sprintf("authorize failed: %v", err)})
	}

	consentURL := s.buildConsentURL(authResp.TransactionID)
	if err := s.browser.Open(consentURL); err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: fmt.Sprintf("open browser failed: %v", err)})
	}

	cb, err := listener.Wait(ctx)
	if err != nil {
		if errors.Is(err, context.Canceled) {
			return s.setStatus(AuthStatus{State: StateSignedOut})
		}
		return s.setStatus(AuthStatus{State: StateError, Error: "authorization timed out"})
	}

	if subtle.ConstantTimeCompare([]byte(cb.State), []byte(expectedState)) != 1 {
		return s.setStatus(AuthStatus{State: StateError, Error: "oauth state mismatch"})
	}
	if cb.Error != "" {
		return s.setStatus(AuthStatus{State: StateSignedOut, Error: cb.Error})
	}
	if cb.Code == "" {
		return s.setStatus(AuthStatus{State: StateError, Error: "missing authorization code"})
	}

	tokens, err := s.client.Exchange(ctx, ExchangeRequest{
		Code:         cb.Code,
		CodeVerifier: pkce.Verifier,
		ClientID:     s.cfg.ClientID,
		RedirectURI:  listener.RedirectURI(),
	})
	if err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: fmt.Sprintf("token exchange failed: %v", err)})
	}

	if err := s.sessions.Establish(tokens); err != nil {
		return s.setStatus(AuthStatus{State: StateError, Error: err.Error()})
	}

	return s.setStatus(AuthStatus{
		State:     StateSignedIn,
		UserID:    tokens.UserID,
		SessionID: tokens.SessionID,
	})
}

// CancelLogin aborts any in-progress browser authorization and shuts down its
// loopback listener.
func (s *DesktopAuthService) CancelLogin() {
	s.mu.Lock()
	cancel := s.cancelRun
	s.mu.Unlock()
	if cancel != nil {
		cancel()
	}
}

// RefreshSession rotates the stored refresh token and updates the in-memory
// access token.
func (s *DesktopAuthService) RefreshSession() AuthStatus {
	ctx, cancel := context.WithTimeout(context.Background(), s.cfg.HTTPTimeout)
	defer cancel()

	if err := s.sessions.Refresh(ctx); err != nil {
		if isAuthRejection(err) || errors.Is(err, ErrCredentialsNotFound) {
			return s.setStatus(AuthStatus{State: StateSignedOut})
		}
		return s.setStatus(AuthStatus{State: StateError, Error: err.Error()})
	}
	snap := s.sessions.Snapshot()
	return s.setStatus(AuthStatus{
		State:     StateSignedIn,
		UserID:    snap.UserID,
		SessionID: snap.SessionID,
	})
}

// Logout revokes the desktop session remotely (best-effort) and deletes stored
// OS credentials.
func (s *DesktopAuthService) Logout() AuthStatus {
	s.CancelLogin()

	ctx, cancel := context.WithTimeout(context.Background(), s.cfg.HTTPTimeout)
	defer cancel()

	if err := s.sessions.Logout(ctx); err != nil {
		return s.setStatus(AuthStatus{State: StateSignedOut, Error: err.Error()})
	}
	return s.setStatus(AuthStatus{State: StateSignedOut})
}

// Sessions exposes the underlying SessionManager for Go runtime callers (e.g.
// authenticated desktop HTTP clients). Do not bind directly to Wails/React.
func (s *DesktopAuthService) Sessions() *SessionManager {
	return s.sessions
}

func (s *DesktopAuthService) buildConsentURL(transactionID string) string {
	params := url.Values{}
	params.Set("transaction_id", transactionID)
	return s.cfg.WebBaseURL + "/auth/desktop/authorize?" + params.Encode()
}

func (s *DesktopAuthService) setStatus(next AuthStatus) AuthStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.status = next
	return next
}
