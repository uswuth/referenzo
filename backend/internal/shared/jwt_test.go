package shared

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestJWTManager_VerifyAccessTokenSubjectValidation(t *testing.T) {
	secret := "test-secret-key-at-least-32-chars-long!"
	mgr := NewJWTManager(secret, "referenzo-test", "referenzo-api", 15*time.Minute)

	// Valid token from SignAccessToken must pass.
	validTok, _, err := mgr.SignAccessToken("user-1", "sess-1")
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	claims, err := mgr.VerifyAccessToken(validTok)
	if err != nil {
		t.Fatalf("expected valid token, got %v", err)
	}
	if claims.Subject != "user-1" || claims.UserID != "user-1" || claims.SessionID != "sess-1" {
		t.Fatalf("unexpected claims: %+v", claims)
	}

	signRaw := func(sub, uid, sid string) string {
		now := time.Now().UTC()
		tok := jwt.NewWithClaims(jwt.SigningMethodHS256, AccessClaims{
			UserID:    uid,
			SessionID: sid,
			RegisteredClaims: jwt.RegisteredClaims{
				Subject:   sub,
				Issuer:    "referenzo-test",
				Audience:  jwt.ClaimStrings{"referenzo-api"},
				IssuedAt:  jwt.NewNumericDate(now),
				NotBefore: jwt.NewNumericDate(now),
				ExpiresAt: jwt.NewNumericDate(now.Add(15 * time.Minute)),
			},
		})
		s, err := tok.SignedString([]byte(secret))
		if err != nil {
			t.Fatalf("sign raw token: %v", err)
		}
		return s
	}

	if _, err := mgr.VerifyAccessToken(signRaw("user-other", "user-1", "sess-1")); err == nil {
		t.Fatalf("expected error for mismatched subject and uid")
	}
	if _, err := mgr.VerifyAccessToken(signRaw("", "user-1", "sess-1")); err == nil {
		t.Fatalf("expected error for empty subject")
	}
}
