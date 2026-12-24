package middleware

import (
	"testing"
)

func TestRedactQuery(t *testing.T) {
	got := redactQuery("page=2&token=secret123&api_key=abc&filter=active")
	if got == "" {
		t.Fatal("expected non-empty redacted query")
	}
	for _, leaked := range []string{"secret123", "abc"} {
		if containsSubstr(got, leaked) {
			t.Fatalf("expected %q to be redacted in %q", leaked, got)
		}
	}
	if !containsSubstr(got, "page=2") || !containsSubstr(got, "filter=active") {
		t.Fatalf("expected non-sensitive params to remain in %q", got)
	}
	if !containsSubstr(got, "REDACTED") {
		t.Fatalf("expected REDACTED marker in %q", got)
	}
}

func containsSubstr(s, sub string) bool {
	return len(s) >= len(sub) && (s == sub || indexOf(s, sub) >= 0)
}

func indexOf(s, sub string) int {
	for i := 0; i+len(sub) <= len(s); i++ {
		if s[i:i+len(sub)] == sub {
			return i
		}
	}
	return -1
}
