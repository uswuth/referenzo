package mcpagents

import (
	"bufio"
	"encoding/json"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/google/uuid"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/shared"
)

const sseHeartbeatInterval = 20 * time.Second

func parseQueryLimit(raw string, fallback int) int {
	if strings.TrimSpace(raw) == "" {
		return fallback
	}
	v, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil || v <= 0 {
		return fallback
	}
	if v > MaxActivityPageSize {
		return MaxActivityPageSize
	}
	return v
}

func queryParamsFromCtx(c fiber.Ctx) ObservatoryQueryParams {
	outcome := strings.TrimSpace(c.Query("outcome"))
	if outcome == "" {
		outcome = strings.TrimSpace(c.Query("status"))
	}
	return ObservatoryQueryParams{
		AgentID:        strings.TrimSpace(c.Query("agent_id")),
		ConnectionID:   strings.TrimSpace(c.Query("connection_id")),
		ContextSpaceID: strings.TrimSpace(c.Query("context_space_id")),
		EventType:      strings.TrimSpace(c.Query("event_type")),
		ToolName:       strings.TrimSpace(c.Query("tool_name")),
		Outcome:        outcome,
		From:           strings.TrimSpace(c.Query("from")),
		To:             strings.TrimSpace(c.Query("to")),
		Cursor:         strings.TrimSpace(c.Query("cursor")),
		Limit:          parseQueryLimit(c.Query("limit"), DefaultActivityPageSize),
	}
}

func (ctrl *McpAgentController) ListConnections(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	items, err := ctrl.Service.ListAgentConnections(c.Context(), wsID, agentID, userID, parseQueryLimit(c.Query("limit"), 50))
	if err != nil {
		return err
	}
	return shared.OK(c, items)
}

func (ctrl *McpAgentController) ListAgentActivity(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	page, err := ctrl.Service.ListActivity(c.Context(), wsID, &agentID, userID, queryParamsFromCtx(c))
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}

func (ctrl *McpAgentController) GetAgentActivityEvent(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	eventID, err := shared.ParseUUIDParam(c.Params("eventId"), "event id")
	if err != nil {
		return err
	}
	item, err := ctrl.Service.GetActivityEvent(c.Context(), wsID, agentID, eventID, userID)
	if err != nil {
		return err
	}
	return shared.OK(c, item)
}

func (ctrl *McpAgentController) GetAgentSummary(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	agentID, err := shared.ParseUUIDParam(c.Params("agentId"), "agent id")
	if err != nil {
		return err
	}
	summary, err := ctrl.Service.GetAgentSummary(c.Context(), wsID, agentID, userID)
	if err != nil {
		return err
	}
	return shared.OK(c, summary)
}

func (ctrl *McpAgentController) ListWorkspaceActivity(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	page, err := ctrl.Service.ListActivity(c.Context(), wsID, nil, userID, queryParamsFromCtx(c))
	if err != nil {
		return err
	}
	return shared.OK(c, page)
}

func (ctrl *McpAgentController) GetObservatorySummary(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	summary, err := ctrl.Service.GetObservatorySummary(c.Context(), wsID, userID, strings.TrimSpace(c.Query("context_space_id")))
	if err != nil {
		return err
	}
	return shared.OK(c, summary)
}

// StreamObservatoryEvents serves a workspace-authorized SSE stream with Last-Event-ID
// replay from persisted events and live notifications via EventPublisher.
func (ctrl *McpAgentController) StreamObservatoryEvents(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	wsID, err := shared.ParseUUIDParam(c.Params("workspaceId"), "workspace id")
	if err != nil {
		return err
	}
	if err := ctrl.Service.AuthorizeWorkspaceStream(c.Context(), wsID, userID); err != nil {
		return err
	}

	lastEventIDRaw := strings.TrimSpace(c.Get("Last-Event-ID"))
	if lastEventIDRaw == "" {
		lastEventIDRaw = strings.TrimSpace(c.Query("last_event_id"))
	}
	var lastEventID *uuid.UUID
	if lastEventIDRaw != "" {
		if parsed, err := uuid.Parse(lastEventIDRaw); err == nil {
			lastEventID = &parsed
		}
	}

	var replayEvents []AgentEvent
	if lastEventID != nil {
		if events, err := ctrl.Service.ReplayEventsAfter(c.Context(), wsID, *lastEventID); err == nil {
			replayEvents = events
		}
	}

	// Disable fasthttp's single absolute write deadline for this long-lived SSE stream.
	// Liveness is bounded by the periodic heartbeat writer (and shutdownCtx), which
	// terminates the stream and runs deferred cleanup on write error.
	if err := c.RequestCtx().SetWriteDeadline(time.Time{}); err != nil {
		return shared.NewInternalError(fmt.Errorf("disable write deadline for sse stream: %w", err))
	}

	c.Set(fiber.HeaderContentType, "text/event-stream; charset=utf-8")
	c.Set(fiber.HeaderCacheControl, "no-cache, no-store, must-revalidate")
	c.Set(fiber.HeaderConnection, "keep-alive")
	c.Set("X-Accel-Buffering", "no")

	wsIDStr := wsID.String()
	events := ctrl.Events
	heartbeatInterval := ctrl.getSSEHeartbeatInterval()

	// Subscribe before streaming so events emitted right after replay aren't missed.
	var ch <-chan AgentEvent
	unsubscribe := func() {}
	if events != nil {
		ch, unsubscribe = events.Subscribe()
	}

	var shutdownCh <-chan struct{}
	if sctx := ctrl.getShutdownContext(); sctx != nil {
		shutdownCh = sctx.Done()
	}

	// Do not capture c.Context() inside SetBodyStreamWriter because fasthttp
	// recycles RequestCtx once the handler returns. Terminate on write errors
	// (client disconnect) or the app-level shutdown context.
	c.RequestCtx().SetBodyStreamWriter(func(w *bufio.Writer) {
		defer unsubscribe()

		seen := make(map[string]struct{}, len(replayEvents)+32)

		writeFrame := func(eventName, eventID string, payload any) bool {
			if eventID != "" {
				if _, err := fmt.Fprintf(w, "id: %s\n", eventID); err != nil {
					return false
				}
			}
			if eventName != "" {
				if _, err := fmt.Fprintf(w, "event: %s\n", eventName); err != nil {
					return false
				}
			}
			raw, err := json.Marshal(payload)
			if err != nil {
				return true
			}
			if _, err := fmt.Fprintf(w, "data: %s\n\n", raw); err != nil {
				return false
			}
			return w.Flush() == nil
		}

		if !writeFrame("connected", "", fiber.Map{"workspace_id": wsIDStr, "timestamp": time.Now().UTC()}) {
			return
		}

		for _, evt := range replayEvents {
			if evt.EventID != "" {
				seen[evt.EventID] = struct{}{}
			}
			if !writeFrame("agent_event", evt.EventID, evt) {
				return
			}
		}

		ticker := time.NewTicker(heartbeatInterval)
		defer ticker.Stop()

		for {
			select {
			case <-shutdownCh:
				return
			case <-ticker.C:
				if _, err := fmt.Fprint(w, ": heartbeat\n\n"); err != nil {
					return
				}
				if err := w.Flush(); err != nil {
					return
				}
			case evt, ok := <-ch:
				if !ok {
					return
				}
				if evt.WorkspaceID != wsIDStr {
					continue
				}
				if evt.EventID != "" {
					if _, dup := seen[evt.EventID]; dup {
						continue
					}
					if len(seen) > 512 {
						clear(seen)
					}
					seen[evt.EventID] = struct{}{}
				}
				if !writeFrame("agent_event", evt.EventID, evt) {
					return
				}
			}
		}
	})

	return nil
}
