package mcpagents

import (
	"context"
	"errors"
	"sync"
	"testing"

	"github.com/google/uuid"
)

func TestVerifiedSpaceHolderWriteOnceAndIsolation(t *testing.T) {
	ctxA, holderA := withVerifiedSpaceHolder(context.Background())
	ctxB, holderB := withVerifiedSpaceHolder(context.Background())

	spaceA := uuid.New()
	spaceB := uuid.New()

	if err := setVerifiedContextSpace(ctxA, spaceA); err != nil {
		t.Fatalf("unexpected error setting spaceA: %v", err)
	}
	// Idempotent same-ID write is allowed.
	if err := setVerifiedContextSpace(ctxA, spaceA); err != nil {
		t.Fatalf("unexpected error repeating spaceA: %v", err)
	}
	// Conflicting ID must be rejected without overwriting.
	if err := setVerifiedContextSpace(ctxA, spaceB); !errors.Is(err, ErrConflictingContextSpace) {
		t.Fatalf("expected ErrConflictingContextSpace, got %v", err)
	}
	if got := holderA.Get(); got == nil || *got != spaceA {
		t.Fatalf("expected holderA=%s, got %v", spaceA, got)
	}
	// Separate request holder remains nil.
	if got := holderB.Get(); got != nil {
		t.Fatalf("expected holderB=nil, got %v", got)
	}
	if got := getVerifiedContextSpace(ctxB); got != nil {
		t.Fatalf("expected ctxB space=nil, got %v", got)
	}

	// Concurrent SetOnce race check.
	var wg sync.WaitGroup
	_, raceHolder := withVerifiedSpaceHolder(context.Background())
	same := uuid.New()
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_ = raceHolder.SetOnce(same)
		}()
	}
	wg.Wait()
	if got := raceHolder.Get(); got == nil || *got != same {
		t.Fatalf("expected raceHolder=%s, got %v", same, got)
	}
}
