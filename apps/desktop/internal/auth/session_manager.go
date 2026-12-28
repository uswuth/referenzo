package auth

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"sync"
	"time"
)

const accessTokenRefreshSkew = 30 * time.Second

var (
	// ErrCredentialPersistFailed is returned when a rotated refresh token could
	// not be persisted to the OS credential store.
	ErrCredentialPersistFailed = errors.New("failed to persist rotated desktop credentials")
	// ErrSessionChanged indicates logout or a new session superseded an
	// in-flight refresh operation.
	ErrSessionChanged = errors.New("session changed while refresh was in flight")
)

// SessionManager keeps the short-lived access token in memory only, persists
// rotated refresh credentials in CredentialStore, and serializes refresh
// operations with a generation counter so logout can never be undone by an
// in-flight refresh.
type SessionManager struct {
	client *AuthClient
	store  CredentialStore

	mu           sync.Mutex
	refreshMu    sync.Mutex
	generation   uint64
	accessToken  string
	accessExpiry time.Time
	sessionID    string
	userID       string
}

func NewSessionManager(client *AuthClient, store CredentialStore) *SessionManager {
	return &SessionManager{
		client: client,
		store:  store,
	}
}

// Establish persists the refresh credential from a successful exchange and
// caches the short-lived access token in memory.
func (m *SessionManager) Establish(res TokenResponse) error {
	creds := StoredCredentials{
		RefreshToken:     res.RefreshToken,
		RefreshExpiresAt: res.RefreshExpiresAt,
		SessionID:        res.SessionID,
		UserID:           res.UserID,
	}

	m.mu.Lock()
	defer m.mu.Unlock()
	if err := m.store.Save(creds); err != nil {
		return fmt.Errorf("%w: %w", ErrCredentialPersistFailed, err)
	}

	m.generation++
	m.accessToken = res.AccessToken
	m.accessExpiry = res.AccessExpiresAt
	m.sessionID = res.SessionID
	m.userID = res.UserID
	return nil
}

// Restore loads any stored refresh credential and exchanges it for a fresh
// access token + rotated refresh credential.
func (m *SessionManager) Restore(ctx context.Context) (SessionSnapshot, error) {
	creds, err := m.store.Load()
	if err != nil {
		return SessionSnapshot{}, err
	}
	if !creds.RefreshExpiresAt.IsZero() && !creds.RefreshExpiresAt.After(time.Now().UTC()) {
		_ = m.store.Delete()
		return SessionSnapshot{}, ErrCredentialsNotFound
	}
	if err := m.Refresh(ctx); err != nil {
		return SessionSnapshot{}, err
	}
	return m.Snapshot(), nil
}

// Refresh performs a single-flight refresh rotation using the stored refresh
// credential. Permanent auth failures (401/403) clear local credentials.
func (m *SessionManager) Refresh(ctx context.Context) error {
	m.refreshMu.Lock()
	defer m.refreshMu.Unlock()

	m.mu.Lock()
	startGen := m.generation
	m.mu.Unlock()

	creds, err := m.store.Load()
	if err != nil {
		return err
	}

	res, err := m.client.Refresh(ctx, creds.RefreshToken)
	if err != nil {
		if isAuthRejection(err) {
			m.clearLocalIfGenerationMatches(startGen)
		}
		return err
	}

	creds = StoredCredentials{
		RefreshToken:     res.RefreshToken,
		RefreshExpiresAt: res.RefreshExpiresAt,
		SessionID:        res.SessionID,
		UserID:           res.UserID,
	}

	m.mu.Lock()
	if m.generation != startGen {
		m.mu.Unlock()
		return ErrSessionChanged
	}
	if err := m.store.Save(creds); err != nil {
		// The backend has already consumed the previous refresh token. Clear
		// local state and delete the stale stored token so a subsequent retry
		// cannot trigger reuse detection or leave stale credentials active.
		m.generation++
		m.accessToken = ""
		m.accessExpiry = time.Time{}
		m.sessionID = ""
		m.userID = ""
		delErr := m.store.Delete()
		m.mu.Unlock()
		if delErr != nil {
			return fmt.Errorf("%w: save=%w; stale credential delete=%w", ErrCredentialPersistFailed, err, delErr)
		}
		return fmt.Errorf("%w: %w", ErrCredentialPersistFailed, err)
	}
	m.generation++
	m.accessToken = res.AccessToken
	m.accessExpiry = res.AccessExpiresAt
	m.sessionID = res.SessionID
	m.userID = res.UserID
	m.mu.Unlock()
	return nil
}

// AccessToken returns a valid in-memory access token, refreshing it if needed.
// Intended for Go runtime API callers only; never expose to React.
func (m *SessionManager) AccessToken(ctx context.Context) (string, error) {
	m.mu.Lock()
	token := m.accessToken
	expiry := m.accessExpiry
	m.mu.Unlock()

	if token != "" && expiry.After(time.Now().UTC().Add(accessTokenRefreshSkew)) {
		return token, nil
	}
	if err := m.Refresh(ctx); err != nil {
		return "", err
	}

	m.mu.Lock()
	defer m.mu.Unlock()
	return m.accessToken, nil
}

// Logout revokes the active session on the backend (best-effort if online or
// if an access token is available) and always clears local memory and OS
// credential storage.
func (m *SessionManager) Logout(ctx context.Context) error {
	m.mu.Lock()
	m.generation++
	accessToken := m.accessToken
	sessionID := m.sessionID
	m.accessToken = ""
	m.accessExpiry = time.Time{}
	m.sessionID = ""
	m.userID = ""
	m.mu.Unlock()

	var remoteErr error
	if accessToken != "" && sessionID != "" {
		remoteErr = m.client.RevokeSession(ctx, accessToken, sessionID)
	}
	if delErr := m.store.Delete(); delErr != nil {
		return fmt.Errorf("delete stored credentials: %w", delErr)
	}
	if remoteErr != nil && !isAuthRejection(remoteErr) {
		return fmt.Errorf("revoke remote session: %w", remoteErr)
	}
	return nil
}

// Snapshot returns non-secret session metadata safe to share with the UI.
type SessionSnapshot struct {
	UserID    string
	SessionID string
}

func (m *SessionManager) Snapshot() SessionSnapshot {
	m.mu.Lock()
	defer m.mu.Unlock()
	return SessionSnapshot{
		UserID:    m.userID,
		SessionID: m.sessionID,
	}
}

func (m *SessionManager) clearLocalIfGenerationMatches(expectedGen uint64) {
	m.mu.Lock()
	if m.generation != expectedGen {
		m.mu.Unlock()
		return
	}
	m.generation++
	m.accessToken = ""
	m.accessExpiry = time.Time{}
	m.sessionID = ""
	m.userID = ""
	m.mu.Unlock()
	_ = m.store.Delete()
}

func isAuthRejection(err error) bool {
	var apiErr *APIError
	if errors.As(err, &apiErr) {
		return apiErr.Status == http.StatusUnauthorized || apiErr.Status == http.StatusForbidden
	}
	return false
}
