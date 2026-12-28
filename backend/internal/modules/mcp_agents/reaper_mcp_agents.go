package mcpagents

import (
	"context"
	"log/slog"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/shared"
)

// StaleConnectionReaper periodically closes inactive MCP connections and prunes
// expired operational activity events without touching security audit logs.
type StaleConnectionReaper struct {
	Repository          McpAgentRepositoryInterface
	Events              EventPublisher
	Logger              *slog.Logger
	SessionEvictor      func(sessionID string, connectionID uuid.UUID)
	InactivityThreshold time.Duration
	Interval            time.Duration
	RetentionDuration   time.Duration
}

const defaultReaperBatchSize = 100

// RunOnce performs one idempotent cleanup pass. Safe to call from multiple workers.
func (r *StaleConnectionReaper) RunOnce(ctx context.Context, now time.Time) (reaped int, pruned int64, err error) {
	if r.Repository == nil {
		return 0, 0, nil
	}
	now = now.UTC()

	if r.InactivityThreshold > 0 {
		cutoff := now.Add(-r.InactivityThreshold)
		stale, findErr := r.Repository.FindStaleConnections(ctx, cutoff, defaultReaperBatchSize)
		if findErr != nil {
			return 0, 0, findErr
		}
		for i := range stale {
			conn := stale[i]
			closed, closeErr := r.Repository.CloseStaleConnection(ctx, conn.ID, "connection_timeout", now)
			if closeErr != nil {
				if r.Logger != nil {
					r.Logger.Warn("failed to close stale mcp connection", "connection_id", conn.ID.String(), "error", closeErr)
				}
				continue
			}
			if !closed {
				// Another worker already closed this connection.
				continue
			}
			reaped++
			if r.SessionEvictor != nil {
				r.SessionEvictor(conn.SessionID, conn.ID)
			}

			if _, statusErr := r.Repository.MarkAgentDisconnectedIfIdle(ctx, conn.AgentID, now); statusErr != nil && r.Logger != nil {
				r.Logger.Warn("failed to update idle agent status after timeout", "agent_id", conn.AgentID.String(), "error", statusErr)
			}

			evt := &McpRequestEvent{
				ID:            shared.NewID(),
				RequestID:     uuid.NewString(),
				CorrelationID: uuid.NewString(),
				ConnectionID:  &conn.ID,
				SessionID:     conn.SessionID,
				AgentID:       &conn.AgentID,
				WorkspaceID:   &conn.WorkspaceID,
				OwnerUserID:   &conn.OwnerUserID,
				EventType:     "connection.timeout",
				Method:        "session/timeout",
				Outcome:       OutcomeCancelled,
				ErrorCode:     "CONNECTION_TIMEOUT",
				ErrorMessage:  "connection closed after inactivity threshold",
				StartedAt:     now,
				CompletedAt:   &now,
			}
			if recErr := r.Repository.RecordRequestEvent(ctx, evt); recErr != nil && r.Logger != nil {
				r.Logger.Warn("failed to persist connection timeout event", "connection_id", conn.ID.String(), "error", recErr)
			}
			if r.Events != nil {
				r.Events.Publish(toAgentEvent(evt))
			}
		}
	}

	if r.RetentionDuration > 0 {
		cutoff := now.Add(-r.RetentionDuration)
		count, pruneErr := r.Repository.PruneOldActivityEvents(ctx, cutoff)
		if pruneErr != nil {
			return reaped, 0, pruneErr
		}
		pruned = count
	}

	return reaped, pruned, nil
}

// Start runs the reaper loop until ctx is cancelled.
func (r *StaleConnectionReaper) Start(ctx context.Context) {
	interval := r.Interval
	if interval <= 0 {
		interval = time.Minute
	}
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			reaped, pruned, err := r.RunOnce(ctx, now)
			if err != nil && r.Logger != nil {
				r.Logger.Warn("mcp stale connection reaper error", "error", err)
			} else if (reaped > 0 || pruned > 0) && r.Logger != nil {
				r.Logger.Info("mcp reaper sweep complete", "reaped_connections", reaped, "pruned_events", pruned)
			}
		}
	}
}
