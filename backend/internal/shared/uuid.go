package shared

import (
	"fmt"

	"github.com/google/uuid"
)

// NewID generates a new RFC 9562 UUIDv7 identifier for persistent database
// primary keys and append-only event records.
//
// It never falls back to UUIDv4. If the underlying CSPRNG fails, it panics
// with the generation error (matching uuid.New's failure semantics).
func NewID() uuid.UUID {
	id, err := uuid.NewV7()
	if err != nil {
		panic(fmt.Sprintf("shared.NewID: failed to generate UUIDv7: %v", err))
	}
	return id
}

func ParseUUIDParam(raw, name string) (uuid.UUID, error) {
	id, err := uuid.Parse(raw)
	if err != nil {
		return uuid.Nil, NewBadRequestError(fmt.Sprintf("Invalid %s UUID format", name))
	}
	return id, nil
}
