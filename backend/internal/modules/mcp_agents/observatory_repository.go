package mcpagents

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var ErrActivityEventNotFound = errors.New("mcp activity event not found")

var protocolLifecycleMethods = []string{"initialize", "session/close"}

// ListConnectionStatsByAgentIDs fetches live connection counts and latest metadata
// in batched queries to avoid N+1 lookups when listing workspace agents.
func (r *McpAgentRepository) ListConnectionStatsByAgentIDs(ctx context.Context, workspaceID uuid.UUID, agentIDs []string) (map[string]AgentConnectionStats, error) {
	out := make(map[string]AgentConnectionStats, len(agentIDs))
	if len(agentIDs) == 0 {
		return out, nil
	}

	type countRow struct {
		AgentID string
		Cnt     int64
	}
	var counts []countRow
	err := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Select("agent_id, COUNT(*) AS cnt").
		Where("workspace_id = ? AND agent_id IN ? AND disconnected_at IS NULL AND status IN ?",
			workspaceID.String(), agentIDs, []ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}).
		Group("agent_id").
		Scan(&counts).Error
	if err != nil {
		return nil, err
	}
	for _, row := range counts {
		st := out[row.AgentID]
		st.ActiveCount = row.Cnt
		out[row.AgentID] = st
	}

	// Fetch only the latest connection row(s) per agent via portable subquery
	// instead of loading full connection history into memory.
	sub := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Select("agent_id, MAX(last_activity_at) AS max_activity").
		Where("workspace_id = ? AND agent_id IN ?", workspaceID.String(), agentIDs).
		Group("agent_id")

	var conns []McpAgentConnection
	err = r.DB.WithContext(ctx).
		Joins("JOIN (?) AS latest ON latest.agent_id = mcp_agent_connections.agent_id AND latest.max_activity = mcp_agent_connections.last_activity_at", sub).
		Where("mcp_agent_connections.workspace_id = ?", workspaceID.String()).
		Order("mcp_agent_connections.last_activity_at DESC, mcp_agent_connections.connected_at DESC").
		Find(&conns).Error
	if err != nil {
		return nil, err
	}
	for i := range conns {
		id := conns[i].AgentID.String()
		st := out[id]
		if st.LastActivityAt == nil {
			ts := conns[i].LastActivityAt
			st.LastActivityAt = &ts
			st.LatestClientName = conns[i].ClientName
			st.LatestClientVersion = conns[i].ClientVersion
			out[id] = st
		}
	}

	return out, nil
}

func (r *McpAgentRepository) QueryActivityEvents(ctx context.Context, filter ActivityFilter) ([]McpRequestEvent, bool, error) {
	limit := filter.Limit
	if limit <= 0 {
		limit = DefaultActivityPageSize
	}
	if limit > MaxActivityPageSize {
		limit = MaxActivityPageSize
	}

	q := r.DB.WithContext(ctx).Where("workspace_id = ?", filter.WorkspaceID.String())
	if filter.AgentID != nil {
		q = q.Where("agent_id = ?", filter.AgentID.String())
	}
	if filter.ConnectionID != nil {
		q = q.Where("connection_id = ?", filter.ConnectionID.String())
	}
	if filter.ContextSpaceID != nil {
		q = q.Where("context_space_id = ?", filter.ContextSpaceID.String())
	}
	if filter.EventType != "" {
		q = q.Where("event_type = ?", filter.EventType)
	}
	if filter.ToolName != "" {
		q = q.Where("tool_name = ?", filter.ToolName)
	}
	if filter.Outcome != "" {
		q = q.Where("outcome = ?", filter.Outcome)
	}
	if filter.From != nil {
		q = q.Where("started_at >= ?", filter.From.UTC())
	}
	if filter.To != nil {
		q = q.Where("started_at <= ?", filter.To.UTC())
	}
	if filter.Cursor != nil {
		q = q.Where("(started_at < ? OR (started_at = ? AND id < ?))",
			filter.Cursor.StartedAt.UTC(), filter.Cursor.StartedAt.UTC(), filter.Cursor.ID)
	}

	items := make([]McpRequestEvent, 0, limit+1)
	if err := q.Order("started_at DESC, id DESC").Limit(limit + 1).Find(&items).Error; err != nil {
		return nil, false, err
	}
	hasMore := len(items) > limit
	if hasMore {
		items = items[:limit]
	}
	return items, hasMore, nil
}

func (r *McpAgentRepository) FindActivityEventByID(ctx context.Context, workspaceID, agentID, eventID uuid.UUID) (*McpRequestEvent, error) {
	var evt McpRequestEvent
	err := r.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ? AND agent_id = ?", eventID.String(), workspaceID.String(), agentID.String()).
		First(&evt).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrActivityEventNotFound
		}
		return nil, err
	}
	return &evt, nil
}

func (r *McpAgentRepository) ReplayActivityEventsAfter(ctx context.Context, workspaceID uuid.UUID, lastEventID uuid.UUID, limit int) ([]McpRequestEvent, error) {
	if limit <= 0 || limit > MaxReplayEvents {
		limit = MaxReplayEvents
	}

	var anchor McpRequestEvent
	res := r.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ?", lastEventID.String(), workspaceID.String()).
		Limit(1).
		Find(&anchor)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return []McpRequestEvent{}, nil
	}

	items := make([]McpRequestEvent, 0)
	err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND (started_at > ? OR (started_at = ? AND id > ?))",
			workspaceID.String(), anchor.StartedAt, anchor.StartedAt, anchor.ID.String()).
		Order("started_at ASC, id ASC").
		Limit(limit).
		Find(&items).Error
	return items, err
}

func (r *McpAgentRepository) GetAgentSummary(ctx context.Context, workspaceID, agentID uuid.UUID) (*AgentSummaryDTO, error) {
	summary := &AgentSummaryDTO{
		AgentID:  agentID.String(),
		TopTools: []ToolUsageDTO{},
	}

	var activeConns int64
	if err := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Where("workspace_id = ? AND agent_id = ? AND disconnected_at IS NULL AND status IN ?",
			workspaceID.String(), agentID.String(), []ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}).
		Count(&activeConns).Error; err != nil {
		return nil, err
	}
	summary.ActiveConnections = activeConns
	summary.Connected = activeConns > 0

	var totalConns int64
	if err := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Where("workspace_id = ? AND agent_id = ?", workspaceID.String(), agentID.String()).
		Count(&totalConns).Error; err != nil {
		return nil, err
	}
	summary.TotalConnections = totalConns

	type outcomeAgg struct {
		Outcome string
		Cnt     int64
		AvgDur  float64
	}
	var aggs []outcomeAgg
	if err := r.DB.WithContext(ctx).Model(&McpRequestEvent{}).
		Select("outcome, COUNT(*) AS cnt, COALESCE(AVG(duration_ms), 0) AS avg_dur").
		Where("workspace_id = ? AND agent_id = ? AND method NOT IN ?", workspaceID.String(), agentID.String(), protocolLifecycleMethods).
		Group("outcome").
		Scan(&aggs).Error; err != nil {
		return nil, err
	}
	var totalDurWeighted float64
	for _, a := range aggs {
		summary.TotalRequests += a.Cnt
		totalDurWeighted += a.AvgDur * float64(a.Cnt)
		switch RequestOutcome(a.Outcome) {
		case OutcomeSucceeded:
			summary.SucceededRequests = a.Cnt
		case OutcomeFailed:
			summary.FailedRequests = a.Cnt
		case OutcomeRejected:
			summary.RejectedRequests = a.Cnt
		case OutcomeCancelled:
			summary.CancelledRequests = a.Cnt
		}
	}
	if summary.TotalRequests > 0 {
		summary.AvgDurationMs = totalDurWeighted / float64(summary.TotalRequests)
	}

	var latestEvt McpRequestEvent
	if res := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND agent_id = ?", workspaceID.String(), agentID.String()).
		Order("started_at DESC").
		Limit(1).
		Find(&latestEvt); res.Error == nil && res.RowsAffected > 0 {
		ts := latestEvt.StartedAt
		summary.LastActivityAt = &ts
	}

	topTools, err := r.topTools(ctx, workspaceID, &agentID, nil, nil, 10)
	if err != nil {
		return nil, err
	}
	summary.TopTools = topTools
	return summary, nil
}

// ContextSpaceExistsInWorkspace reports whether spaceID exists within workspaceID.
func (r *McpAgentRepository) ContextSpaceExistsInWorkspace(ctx context.Context, workspaceID, spaceID uuid.UUID) (bool, error) {
	var cnt int64
	if err := r.DB.WithContext(ctx).Table("context_spaces").
		Where("workspace_id = ? AND id = ?", workspaceID.String(), spaceID.String()).
		Count(&cnt).Error; err != nil {
		return false, err
	}
	return cnt > 0, nil
}

// HasContextSpaceDenyGrant checks for an explicit deny grant at space scope for
// the given principal and capability (matching canonical deny-wins semantics).
func (r *McpAgentRepository) HasContextSpaceDenyGrant(ctx context.Context, workspaceID, spaceID uuid.UUID, principalType string, principalID uuid.UUID, capability string) (bool, error) {
	var cnt int64
	if err := r.DB.WithContext(ctx).Table("context_access_grants").
		Where("workspace_id = ? AND context_space_id = ? AND space_id = ? AND principal_type = ? AND principal_id = ? AND capability = ? AND effect = 'deny'",
			workspaceID.String(), spaceID.String(), spaceID.String(), principalType, principalID.String(), capability).
		Count(&cnt).Error; err != nil {
		return false, err
	}
	return cnt > 0, nil
}

func (r *McpAgentRepository) GetObservatorySummary(ctx context.Context, workspaceID uuid.UUID, since time.Time, contextSpaceID *uuid.UUID) (*ObservatorySummaryDTO, error) {
	summary := &ObservatorySummaryDTO{
		WorkspaceID:            workspaceID.String(),
		ConnectionMetricsScope: "workspace",
		TopTools:               []ToolUsageDTO{},
	}
	if contextSpaceID != nil {
		summary.ContextSpaceID = contextSpaceID.String()
	}

	if err := r.DB.WithContext(ctx).Model(&McpAgent{}).
		Where("workspace_id = ?", workspaceID.String()).
		Count(&summary.RegisteredAgents).Error; err != nil {
		return nil, err
	}

	if err := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Where("workspace_id = ? AND disconnected_at IS NULL AND status IN ?",
			workspaceID.String(), []ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}).
		Count(&summary.ActiveConnections).Error; err != nil {
		return nil, err
	}

	var connectedAgents int64
	if err := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Select("COUNT(DISTINCT agent_id)").
		Where("workspace_id = ? AND disconnected_at IS NULL AND status IN ?",
			workspaceID.String(), []ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}).
		Scan(&connectedAgents).Error; err != nil {
		return nil, err
	}
	summary.ConnectedAgents = connectedAgents

	reqQ := r.DB.WithContext(ctx).Model(&McpRequestEvent{}).
		Where("workspace_id = ? AND started_at >= ? AND method NOT IN ?", workspaceID.String(), since.UTC(), protocolLifecycleMethods)
	if contextSpaceID != nil {
		reqQ = reqQ.Where("context_space_id = ?", contextSpaceID.String())
	}
	if err := reqQ.Count(&summary.TotalRequests24h).Error; err != nil {
		return nil, err
	}

	errQ := r.DB.WithContext(ctx).Model(&McpRequestEvent{}).
		Where("workspace_id = ? AND started_at >= ? AND method NOT IN ? AND outcome IN ?",
			workspaceID.String(), since.UTC(), protocolLifecycleMethods, []RequestOutcome{OutcomeFailed, OutcomeRejected})
	if contextSpaceID != nil {
		errQ = errQ.Where("context_space_id = ?", contextSpaceID.String())
	}
	if err := errQ.Count(&summary.ErrorCount24h).Error; err != nil {
		return nil, err
	}

	latestQ := r.DB.WithContext(ctx).Where("workspace_id = ?", workspaceID.String())
	if contextSpaceID != nil {
		latestQ = latestQ.Where("context_space_id = ?", contextSpaceID.String())
	}
	var latestEvt McpRequestEvent
	if res := latestQ.Order("started_at DESC").Limit(1).Find(&latestEvt); res.Error == nil && res.RowsAffected > 0 {
		ts := latestEvt.StartedAt
		summary.LastActivityAt = &ts
	}

	topTools, err := r.topTools(ctx, workspaceID, nil, contextSpaceID, &since, 10)
	if err != nil {
		return nil, err
	}
	summary.TopTools = topTools
	return summary, nil
}

func (r *McpAgentRepository) topTools(ctx context.Context, workspaceID uuid.UUID, agentID, contextSpaceID *uuid.UUID, since *time.Time, limit int) ([]ToolUsageDTO, error) {
	if limit <= 0 || limit > 25 {
		limit = 10
	}
	q := r.DB.WithContext(ctx).Model(&McpRequestEvent{}).
		Select("tool_name, COUNT(*) AS count, SUM(CASE WHEN outcome IN ('failed','rejected') THEN 1 ELSE 0 END) AS errors").
		Where("workspace_id = ? AND tool_name <> '' AND method NOT IN ?", workspaceID.String(), protocolLifecycleMethods)
	if agentID != nil {
		q = q.Where("agent_id = ?", agentID.String())
	}
	if contextSpaceID != nil {
		q = q.Where("context_space_id = ?", contextSpaceID.String())
	}
	if since != nil {
		q = q.Where("started_at >= ?", since.UTC())
	}
	var rows []ToolUsageDTO
	err := q.Group("tool_name").Order("count DESC").Limit(limit).Scan(&rows).Error
	if rows == nil {
		rows = []ToolUsageDTO{}
	}
	return rows, err
}

func (r *McpAgentRepository) FindStaleConnections(ctx context.Context, cutoff time.Time, limit int) ([]McpAgentConnection, error) {
	if limit <= 0 || limit > 200 {
		limit = 100
	}
	items := make([]McpAgentConnection, 0)
	err := r.DB.WithContext(ctx).
		Where("disconnected_at IS NULL AND status IN ? AND last_activity_at < ?",
			[]ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}, cutoff.UTC()).
		Order("last_activity_at ASC").
		Limit(limit).
		Find(&items).Error
	return items, err
}

// CloseStaleConnection uses an atomic conditional update so concurrent reaper workers
// cannot close the same connection twice. Returns true if this call closed the row.
func (r *McpAgentRepository) CloseStaleConnection(ctx context.Context, connID uuid.UUID, reason string, at time.Time) (bool, error) {
	res := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Where("id = ? AND disconnected_at IS NULL AND status IN ?",
			connID.String(), []ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}).
		Updates(map[string]any{
			"status":            ConnectionStatusDisconnected,
			"disconnect_reason": reason,
			"disconnected_at":   at.UTC(),
		})
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

// PruneOldActivityEvents removes high-volume operational events older than cutoff.
// Security audit logs (mcp_connection_events) are intentionally never deleted here.
func (r *McpAgentRepository) PruneOldActivityEvents(ctx context.Context, cutoff time.Time) (int64, error) {
	res := r.DB.WithContext(ctx).
		Where("started_at < ?", cutoff.UTC()).
		Delete(&McpRequestEvent{})
	return res.RowsAffected, res.Error
}
