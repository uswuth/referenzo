package auth

import (
	"errors"
	"sync"
	"time"
)

var (
	// ErrCredentialsNotFound is returned when no desktop credentials are stored.
	ErrCredentialsNotFound = errors.New("stored desktop credentials not found")
	// ErrCredentialStoreUnavailable indicates the current OS has no configured
	// native credential backend implementation.
	ErrCredentialStoreUnavailable = errors.New("os credential store unavailable")
)

const DefaultCredentialTarget = "Referenzo/Desktop/Session"

// StoredCredentials contains the minimum secret material persisted in the OS
// credential store. Short-lived access tokens stay in memory only.
type StoredCredentials struct {
	RefreshToken     string    `json:"refresh_token"`
	RefreshExpiresAt time.Time `json:"refresh_expires_at"`
	SessionID        string    `json:"session_id"`
	UserID           string    `json:"user_id"`
}

// CredentialStore persists desktop refresh credentials outside the WebView and
// React runtime.
type CredentialStore interface {
	Save(creds StoredCredentials) error
	Load() (StoredCredentials, error)
	Delete() error
}

// MemoryCredentialStore is a non-persistent store intended for unit tests and
// explicit ephemeral development sessions.
type MemoryCredentialStore struct {
	mu    sync.RWMutex
	creds *StoredCredentials
}

func NewMemoryCredentialStore() *MemoryCredentialStore {
	return &MemoryCredentialStore{}
}

func (m *MemoryCredentialStore) Save(creds StoredCredentials) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	copied := creds
	m.creds = &copied
	return nil
}

func (m *MemoryCredentialStore) Load() (StoredCredentials, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	if m.creds == nil {
		return StoredCredentials{}, ErrCredentialsNotFound
	}
	return *m.creds, nil
}

func (m *MemoryCredentialStore) Delete() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.creds = nil
	return nil
}
