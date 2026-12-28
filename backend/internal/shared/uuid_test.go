package shared

import (
	"sync"
	"testing"

	"github.com/google/uuid"
)

func TestNewIDProducesValidUUIDv7(t *testing.T) {
	id := NewID()
	if id == uuid.Nil {
		t.Fatal("expected non-nil UUIDv7")
	}
	if id.Version() != 7 {
		t.Fatalf("expected UUID version 7, got %d (%s)", id.Version(), id.String())
	}
	if id.Variant() != uuid.RFC4122 {
		t.Fatalf("expected RFC4122 variant, got %s (%s)", id.Variant(), id.String())
	}
	parsed, err := uuid.Parse(id.String())
	if err != nil || parsed != id {
		t.Fatalf("round-trip parse failed: parsed=%s err=%v", parsed, err)
	}
}

func TestNewIDUniqueSequential(t *testing.T) {
	const count = 10000
	seen := make(map[uuid.UUID]struct{}, count)
	for i := 0; i < count; i++ {
		id := NewID()
		if id.Version() != 7 {
			t.Fatalf("sample %d: expected version 7, got %d", i, id.Version())
		}
		if _, dup := seen[id]; dup {
			t.Fatalf("duplicate UUIDv7 generated at sample %d: %s", i, id.String())
		}
		seen[id] = struct{}{}
	}
}

func TestNewIDConcurrentUnique(t *testing.T) {
	const workers = 16
	const perWorker = 500
	results := make(chan uuid.UUID, workers*perWorker)

	var wg sync.WaitGroup
	wg.Add(workers)
	for w := 0; w < workers; w++ {
		go func() {
			defer wg.Done()
			for i := 0; i < perWorker; i++ {
				results <- NewID()
			}
		}()
	}
	wg.Wait()
	close(results)

	seen := make(map[uuid.UUID]struct{}, workers*perWorker)
	for id := range results {
		if id.Version() != 7 {
			t.Fatalf("concurrent ID expected version 7, got %d (%s)", id.Version(), id.String())
		}
		if id.Variant() != uuid.RFC4122 {
			t.Fatalf("concurrent ID expected RFC4122 variant, got %s (%s)", id.Variant(), id.String())
		}
		if _, dup := seen[id]; dup {
			t.Fatalf("duplicate concurrent UUIDv7 generated: %s", id.String())
		}
		seen[id] = struct{}{}
	}
}
