package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
)

const (
	// PKCEMethodS256 is the only permitted PKCE transformation method (RFC 7636).
	PKCEMethodS256 = "S256"
	// DefaultClientID matches backend sessions.ClientIDDesktop.
	DefaultClientID = "referenzo-desktop"
	// CallbackPath matches backend desktopauth.CallbackPath.
	CallbackPath = "/oauth/callback"
)

// PKCEPair holds the verifier kept strictly in memory and the S256 challenge sent
// to the authorization endpoint.
type PKCEPair struct {
	Verifier  string
	Challenge string
	Method    string
}

// GeneratePKCE creates a cryptographically secure 256-bit verifier (43 unpadded
// base64url chars) and its S256 challenge (RFC 7636 §4.2).
func GeneratePKCE() (PKCEPair, error) {
	verifier, err := randomBase64URL(32)
	if err != nil {
		return PKCEPair{}, fmt.Errorf("generate pkce verifier: %w", err)
	}
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	return PKCEPair{
		Verifier:  verifier,
		Challenge: challenge,
		Method:    PKCEMethodS256,
	}, nil
}

// GenerateState creates a cryptographically secure OAuth state parameter
// (43 unpadded base64url chars, within backend's 32..256 printable ASCII rule).
func GenerateState() (string, error) {
	state, err := randomBase64URL(32)
	if err != nil {
		return "", fmt.Errorf("generate oauth state: %w", err)
	}
	return state, nil
}

func randomBase64URL(numBytes int) (string, error) {
	buf := make([]byte, numBytes)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}
