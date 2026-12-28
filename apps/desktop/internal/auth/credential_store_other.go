//go:build !windows

package auth

// OSCredentialStore is a platform stub for macOS Keychain / Linux Secret Service.
// Native bindings for those operating systems should be implemented and verified
// on their respective target runners before shipping desktop builds there.
type OSCredentialStore struct {
	target string
}

func NewOSCredentialStore(target string) CredentialStore {
	if target == "" {
		target = DefaultCredentialTarget
	}
	return &OSCredentialStore{target: target}
}

func (s *OSCredentialStore) Save(_ StoredCredentials) error {
	return ErrCredentialStoreUnavailable
}

func (s *OSCredentialStore) Load() (StoredCredentials, error) {
	return StoredCredentials{}, ErrCredentialStoreUnavailable
}

func (s *OSCredentialStore) Delete() error {
	return ErrCredentialStoreUnavailable
}
