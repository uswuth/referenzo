package mcpagents

import (
	"context"
	"errors"
	"sync"

	"github.com/google/uuid"
)

type verifiedSpaceContextKey struct{}

// ErrConflictingContextSpace is returned when a request handler attempts to
// overwrite an already-established verified Context Space ID with a different one.
var ErrConflictingContextSpace = errors.New("conflicting verified context space id for request")

// verifiedSpaceHolder holds at most one server-verified, authorized Context Space ID
// for the lifetime of a single MCP request. It is allocated per request in
// instrumentMiddleware and never stored on the shared server instance.
type verifiedSpaceHolder struct {
	mu      sync.Mutex
	spaceID *uuid.UUID
}

// SetOnce records a server-verified Context Space ID after Workspace ownership,
// tool authorization, and resource-resolution checks succeed.
// Calling SetOnce again with the same UUID is a no-op; calling it with a
// different UUID returns ErrConflictingContextSpace.
func (h *verifiedSpaceHolder) SetOnce(id uuid.UUID) error {
	if h == nil || id == uuid.Nil {
		return nil
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.spaceID != nil {
		if *h.spaceID == id {
			return nil
		}
		return ErrConflictingContextSpace
	}
	copied := id
	h.spaceID = &copied
	return nil
}

// Get returns a copy of the recorded verified Context Space ID, or nil if unset.
func (h *verifiedSpaceHolder) Get() *uuid.UUID {
	if h == nil {
		return nil
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.spaceID == nil {
		return nil
	}
	copied := *h.spaceID
	return &copied
}

func withVerifiedSpaceHolder(ctx context.Context) (context.Context, *verifiedSpaceHolder) {
	holder := &verifiedSpaceHolder{}
	return context.WithValue(ctx, verifiedSpaceContextKey{}, holder), holder
}

// SetVerifiedContextSpace records a server-verified, authorized Context Space ID
// for the current MCP request. It is write-once and rejects conflicting IDs.
func SetVerifiedContextSpace(ctx context.Context, id uuid.UUID) error {
	holder, _ := ctx.Value(verifiedSpaceContextKey{}).(*verifiedSpaceHolder)
	if holder == nil {
		return nil
	}
	return holder.SetOnce(id)
}

func setVerifiedContextSpace(ctx context.Context, id uuid.UUID) error {
	return SetVerifiedContextSpace(ctx, id)
}

func getVerifiedContextSpace(ctx context.Context) *uuid.UUID {
	holder, _ := ctx.Value(verifiedSpaceContextKey{}).(*verifiedSpaceHolder)
	if holder == nil {
		return nil
	}
	return holder.Get()
}
