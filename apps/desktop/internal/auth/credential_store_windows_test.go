//go:build windows

package auth

import (
	"errors"
	"fmt"
	"testing"
	"time"
)

func TestWindowsCredentialStore_RoundTrip(t *testing.T) {
	target := fmt.Sprintf("Referenzo/Desktop/UnitTest/%d", time.Now().UnixNano())
	store := NewOSCredentialStore(target)
	t.Cleanup(func() {
		_ = store.Delete()
	})

	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected ErrCredentialsNotFound before save, got %v", err)
	}

	want := StoredCredentials{
		RefreshToken:     "test-refresh-token-1",
		RefreshExpiresAt: time.Now().UTC().Add(24 * time.Hour).Truncate(time.Second),
		SessionID:        "sess-win-1",
		UserID:           "user-win-1",
	}
	if err := store.Save(want); err != nil {
		t.Fatalf("Save failed: %v", err)
	}

	got, err := store.Load()
	if err != nil {
		t.Fatalf("Load failed: %v", err)
	}
	if got.RefreshToken != want.RefreshToken || got.SessionID != want.SessionID || got.UserID != want.UserID || !got.RefreshExpiresAt.Equal(want.RefreshExpiresAt) {
		t.Fatalf("loaded mismatch: got %+v want %+v", got, want)
	}

	want.RefreshToken = "test-refresh-token-2"
	if err := store.Save(want); err != nil {
		t.Fatalf("Save overwrite failed: %v", err)
	}
	got, err = store.Load()
	if err != nil || got.RefreshToken != "test-refresh-token-2" {
		t.Fatalf("overwrite mismatch: got %+v err=%v", got, err)
	}

	if err := store.Delete(); err != nil {
		t.Fatalf("Delete failed: %v", err)
	}
	if _, err := store.Load(); !errors.Is(err, ErrCredentialsNotFound) {
		t.Fatalf("expected ErrCredentialsNotFound after delete, got %v", err)
	}
}
