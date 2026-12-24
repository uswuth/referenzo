package mcpagents

import (
	"context"
	"time"

	"github.com/google/uuid"
	secauthz "referenzo/backend/internal/security/authorization"
	"referenzo/backend/internal/shared"
)

type ObservatoryQueryParams struct {
	AgentID      string
	ConnectionID string
	EventType    string
	ToolName     string
	Outcome      string
	From         string
	To           string
	Cursor       string
	Limit        int
}

func (s *McpAgentService) ListAgentConnections(ctx context.Context, workspaceID, agentID, actorID uuid.UUID, limit int) ([]AgentConnectionDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead); err != nil {
		return nil, err
	}
	if _, err := s.Repository.FindByID(ctx, workspaceID, agentID); err != nil {
		return nil, shared.MapRepoError(err, ErrAgentNotFound, "MCP agent not found")
	}
	rows, err := s.Repository.ListConnectionsByAgent(ctx, workspaceID, agentID, limit)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]AgentConnectionDTO, 0, len(rows))
	for i := range rows {
		out = append(out, toConnectionDTO(&rows[i]))
	}
	return out, nil
}

func (s *McpAgentService) ListActivity(ctx context.Context, workspaceID uuid.UUID, forcedAgentID *uuid.UUID, actorID uuid.UUID, params ObservatoryQueryParams) (*ActivityPageDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead); err != nil {
		return nil, err
	}

	filter := ActivityFilter{
		WorkspaceID: workspaceID,
		AgentID:     forcedAgentID,
		EventType:   params.EventType,
		ToolName:    params.ToolName,
		Outcome:     params.Outcome,
		Limit:       params.Limit,
	}

	if forcedAgentID == nil && params.AgentID != "" {
		parsed, err := uuid.Parse(params.AgentID)
		if err != nil {
			return nil, shared.NewValidationError("Invalid agent_id filter", nil)
		}
		filter.AgentID = &parsed
	}
	if params.ConnectionID != "" {
		parsed, err := uuid.Parse(params.ConnectionID)
		if err != nil {
			return nil, shared.NewValidationError("Invalid connection_id filter", nil)
		}
		filter.ConnectionID = &parsed
	}
	if params.From != "" {
		t, err := time.Parse(time.RFC3339, params.From)
		if err != nil {
			return nil, shared.NewValidationError("Invalid from timestamp (expected RFC3339)", nil)
		}
		filter.From = &t
	}
	if params.To != "" {
		t, err := time.Parse(time.RFC3339, params.To)
		if err != nil {
			return nil, shared.NewValidationError("Invalid to timestamp (expected RFC3339)", nil)
		}
		filter.To = &t
	}
	if params.Cursor != "" {
		cur, err := decodeActivityCursor(params.Cursor)
		if err != nil {
			return nil, shared.NewValidationError("Invalid pagination cursor", nil)
		}
		filter.Cursor = cur
	}

	rows, hasMore, err := s.Repository.QueryActivityEvents(ctx, filter)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}

	items := make([]ActivityEventDTO, 0, len(rows))
	for i := range rows {
		items = append(items, toActivityDTO(&rows[i]))
	}
	page := &ActivityPageDTO{
		Items:   items,
		HasMore: hasMore,
	}
	if hasMore && len(rows) > 0 {
		last := rows[len(rows)-1]
		page.NextCursor = encodeActivityCursor(last.StartedAt, last.ID)
	}
	return page, nil
}

func (s *McpAgentService) GetActivityEvent(ctx context.Context, workspaceID, agentID, eventID, actorID uuid.UUID) (*ActivityEventDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead); err != nil {
		return nil, err
	}
	evt, err := s.Repository.FindActivityEventByID(ctx, workspaceID, agentID, eventID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrActivityEventNotFound, "MCP activity event not found")
	}
	dto := toActivityDTO(evt)
	return &dto, nil
}

func (s *McpAgentService) GetAgentSummary(ctx context.Context, workspaceID, agentID, actorID uuid.UUID) (*AgentSummaryDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead); err != nil {
		return nil, err
	}
	if _, err := s.Repository.FindByID(ctx, workspaceID, agentID); err != nil {
		return nil, shared.MapRepoError(err, ErrAgentNotFound, "MCP agent not found")
	}
	summary, err := s.Repository.GetAgentSummary(ctx, workspaceID, agentID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return summary, nil
}

func (s *McpAgentService) GetObservatorySummary(ctx context.Context, workspaceID, actorID uuid.UUID) (*ObservatorySummaryDTO, error) {
	if err := s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead); err != nil {
		return nil, err
	}
	since := time.Now().UTC().Add(-24 * time.Hour)
	summary, err := s.Repository.GetObservatorySummary(ctx, workspaceID, since)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return summary, nil
}

func (s *McpAgentService) AuthorizeWorkspaceStream(ctx context.Context, workspaceID, actorID uuid.UUID) error {
	return s.authorizeHuman(ctx, workspaceID, actorID, secauthz.CapAgentsRead)
}

func (s *McpAgentService) ReplayEventsAfter(ctx context.Context, workspaceID, lastEventID uuid.UUID) ([]AgentEvent, error) {
	rows, err := s.Repository.ReplayActivityEventsAfter(ctx, workspaceID, lastEventID, MaxReplayEvents)
	if err != nil {
		return nil, err
	}
	out := make([]AgentEvent, 0, len(rows))
	for i := range rows {
		out = append(out, toAgentEvent(&rows[i]))
	}
	return out, nil
}
