package mcpagents

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrAgentNotFound      = errors.New("mcp agent not found")
	ErrCredentialNotFound = errors.New("mcp credential not found")
	ErrCatalogNotFound    = errors.New("mcp agent catalog entry not found")
)

type McpAgentRepositoryInterface interface {
	CreateAgent(ctx context.Context, agent *McpAgent, profile *McpAgentProfile, cred *McpCredential, perms []McpPermission, evt *McpConnectionEvent) error
	FindByID(ctx context.Context, workspaceID, agentID uuid.UUID) (*McpAgent, error)
	ListByWorkspace(ctx context.Context, workspaceID uuid.UUID) ([]McpAgent, error)
	FindProfile(ctx context.Context, agentID uuid.UUID) (*McpAgentProfile, error)
	ListPermissions(ctx context.Context, agentID uuid.UUID) ([]McpPermission, error)
	FindActiveCredential(ctx context.Context, agentID uuid.UUID) (*McpCredential, error)
	FindProfilesByAgentIDs(ctx context.Context, agentIDs []string) (map[string]McpAgentProfile, error)
	ListPermissionsByAgentIDs(ctx context.Context, agentIDs []string) (map[string][]string, error)
	ListActiveCredentialsByAgentIDs(ctx context.Context, agentIDs []string) (map[string]McpCredential, error)
	FindCredentialByHash(ctx context.Context, secretHash string) (*McpCredential, *McpAgent, error)
	RotateCredential(ctx context.Context, agentID uuid.UUID, next *McpCredential, evt *McpConnectionEvent, now time.Time) error
	RevokeAgent(ctx context.Context, agentID uuid.UUID, evt *McpConnectionEvent, now time.Time) ([]McpAgentConnection, error)
	ReplacePermissions(ctx context.Context, agentID uuid.UUID, perms []McpPermission, evt *McpConnectionEvent) error
	ListCatalog(ctx context.Context) ([]McpAgentCatalog, error)
	FindCatalogBySlug(ctx context.Context, slug string) (*McpAgentCatalog, error)
	FindCatalogBySlugs(ctx context.Context, slugs []string) (map[string]McpAgentCatalog, error)
	UpsertCatalogEntries(ctx context.Context, entries []McpAgentCatalog) (inserted int, updated int, err error)
	CreateConnection(ctx context.Context, conn *McpAgentConnection) error
	FindConnectionBySessionID(ctx context.Context, sessionID string) (*McpAgentConnection, error)
	MarkConnectionInitialized(ctx context.Context, sessionID string, update ConnectionInitUpdate) error
	TouchConnectionActivity(ctx context.Context, sessionID string, at time.Time) error
	CloseConnection(ctx context.Context, sessionID string, status ConnectionStatus, errMsg string, at time.Time) error
	CountActiveConnections(ctx context.Context, agentID uuid.UUID) (int64, error)
	UpdateAgentStatus(ctx context.Context, agentID uuid.UUID, status AgentStatus, lastConnectedAt *time.Time, at time.Time) error
	MarkAgentDisconnectedIfIdle(ctx context.Context, agentID uuid.UUID, at time.Time) (bool, error)
	MarkCredentialUsed(ctx context.Context, secretHash string, at time.Time) error
	RecordRequestEvent(ctx context.Context, evt *McpRequestEvent) error
	ListConnectionsByAgent(ctx context.Context, workspaceID, agentID uuid.UUID, limit int) ([]McpAgentConnection, error)
	ListRecentRequestEvents(ctx context.Context, workspaceID uuid.UUID, agentID *uuid.UUID, limit int) ([]McpRequestEvent, error)
	ListConnectionStatsByAgentIDs(ctx context.Context, workspaceID uuid.UUID, agentIDs []string) (map[string]AgentConnectionStats, error)
	QueryActivityEvents(ctx context.Context, filter ActivityFilter) ([]McpRequestEvent, bool, error)
	FindActivityEventByID(ctx context.Context, workspaceID, agentID, eventID uuid.UUID) (*McpRequestEvent, error)
	ReplayActivityEventsAfter(ctx context.Context, workspaceID, lastEventID uuid.UUID, limit int) ([]McpRequestEvent, error)
	GetAgentSummary(ctx context.Context, workspaceID, agentID uuid.UUID) (*AgentSummaryDTO, error)
	GetObservatorySummary(ctx context.Context, workspaceID uuid.UUID, since time.Time, contextSpaceID *uuid.UUID) (*ObservatorySummaryDTO, error)
	ContextSpaceExistsInWorkspace(ctx context.Context, workspaceID, spaceID uuid.UUID) (bool, error)
	HasContextSpaceDenyGrant(ctx context.Context, workspaceID, spaceID uuid.UUID, principalType string, principalID uuid.UUID, capability string) (bool, error)
	FindStaleConnections(ctx context.Context, cutoff time.Time, limit int) ([]McpAgentConnection, error)
	CloseStaleConnection(ctx context.Context, connID uuid.UUID, reason string, at time.Time) (bool, error)
	PruneOldActivityEvents(ctx context.Context, cutoff time.Time) (int64, error)
}

type McpAgentRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *McpAgentRepository) CreateAgent(ctx context.Context, agent *McpAgent, profile *McpAgentProfile, cred *McpCredential, perms []McpPermission, evt *McpConnectionEvent) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(agent).Error; err != nil {
			return err
		}
		if err := tx.Create(profile).Error; err != nil {
			return err
		}
		if err := tx.Create(cred).Error; err != nil {
			return err
		}
		if len(perms) > 0 {
			if err := tx.Create(&perms).Error; err != nil {
				return err
			}
		}
		if evt != nil {
			if err := tx.Create(evt).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *McpAgentRepository) FindByID(ctx context.Context, workspaceID, agentID uuid.UUID) (*McpAgent, error) {
	var agent McpAgent
	if err := r.DB.WithContext(ctx).First(&agent, "id = ? AND workspace_id = ?", agentID.String(), workspaceID.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrAgentNotFound
		}
		return nil, err
	}
	return &agent, nil
}

func (r *McpAgentRepository) ListByWorkspace(ctx context.Context, workspaceID uuid.UUID) ([]McpAgent, error) {
	items := make([]McpAgent, 0)
	err := r.DB.WithContext(ctx).Where("workspace_id = ?", workspaceID.String()).Order("created_at DESC").Find(&items).Error
	return items, err
}

func (r *McpAgentRepository) FindProfile(ctx context.Context, agentID uuid.UUID) (*McpAgentProfile, error) {
	var p McpAgentProfile
	if err := r.DB.WithContext(ctx).First(&p, "agent_id = ?", agentID.String()).Error; err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *McpAgentRepository) ListPermissions(ctx context.Context, agentID uuid.UUID) ([]McpPermission, error) {
	items := make([]McpPermission, 0)
	err := r.DB.WithContext(ctx).Where("agent_id = ? AND allowed = ?", agentID.String(), true).Find(&items).Error
	return items, err
}

func (r *McpAgentRepository) FindActiveCredential(ctx context.Context, agentID uuid.UUID) (*McpCredential, error) {
	var c McpCredential
	if err := r.DB.WithContext(ctx).First(&c, "agent_id = ? AND revoked_at IS NULL", agentID.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCredentialNotFound
		}
		return nil, err
	}
	return &c, nil
}

func (r *McpAgentRepository) FindProfilesByAgentIDs(ctx context.Context, agentIDs []string) (map[string]McpAgentProfile, error) {
	out := make(map[string]McpAgentProfile, len(agentIDs))
	if len(agentIDs) == 0 {
		return out, nil
	}
	var rows []McpAgentProfile
	if err := r.DB.WithContext(ctx).Where("agent_id IN ?", agentIDs).Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.AgentID.String()] = row
	}
	return out, nil
}

func (r *McpAgentRepository) ListPermissionsByAgentIDs(ctx context.Context, agentIDs []string) (map[string][]string, error) {
	out := make(map[string][]string, len(agentIDs))
	if len(agentIDs) == 0 {
		return out, nil
	}
	var rows []McpPermission
	if err := r.DB.WithContext(ctx).Where("agent_id IN ? AND allowed = ?", agentIDs, true).Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		id := row.AgentID.String()
		out[id] = append(out[id], row.Scope)
	}
	return out, nil
}

func (r *McpAgentRepository) ListActiveCredentialsByAgentIDs(ctx context.Context, agentIDs []string) (map[string]McpCredential, error) {
	out := make(map[string]McpCredential, len(agentIDs))
	if len(agentIDs) == 0 {
		return out, nil
	}
	var rows []McpCredential
	if err := r.DB.WithContext(ctx).Where("agent_id IN ? AND revoked_at IS NULL", agentIDs).Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.AgentID.String()] = row
	}
	return out, nil
}

func (r *McpAgentRepository) FindCredentialByHash(ctx context.Context, secretHash string) (*McpCredential, *McpAgent, error) {
	var cred McpCredential
	if err := r.DB.WithContext(ctx).First(&cred, "secret_hash = ?", secretHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, nil, ErrCredentialNotFound
		}
		return nil, nil, err
	}
	var agent McpAgent
	if err := r.DB.WithContext(ctx).First(&agent, "id = ?", cred.AgentID.String()).Error; err != nil {
		return nil, nil, err
	}
	return &cred, &agent, nil
}

func (r *McpAgentRepository) RotateCredential(ctx context.Context, agentID uuid.UUID, next *McpCredential, evt *McpConnectionEvent, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&McpCredential{}).Where("agent_id = ? AND revoked_at IS NULL", agentID.String()).Update("revoked_at", now).Error; err != nil {
			return err
		}
		if err := tx.Create(next).Error; err != nil {
			return err
		}
		if evt != nil {
			if err := tx.Create(evt).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *McpAgentRepository) RevokeAgent(ctx context.Context, agentID uuid.UUID, evt *McpConnectionEvent, now time.Time) ([]McpAgentConnection, error) {
	var closed []McpAgentConnection
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&McpCredential{}).Where("agent_id = ? AND revoked_at IS NULL", agentID.String()).Update("revoked_at", now).Error; err != nil {
			return err
		}
		if err := tx.Model(&McpAgent{}).Where("id = ?", agentID.String()).Updates(map[string]any{
			"status":     AgentStatusRevoked,
			"updated_at": now,
		}).Error; err != nil {
			return err
		}
		if err := tx.Where("agent_id = ? AND disconnected_at IS NULL", agentID.String()).Find(&closed).Error; err != nil {
			return err
		}
		if len(closed) > 0 {
			if err := tx.Model(&McpAgentConnection{}).
				Where("agent_id = ? AND disconnected_at IS NULL", agentID.String()).
				Updates(map[string]any{
					"status":            ConnectionStatusDisconnected,
					"disconnect_reason": "agent_revoked",
					"error_message":     "agent revoked",
					"disconnected_at":   now,
					"last_activity_at":  now,
				}).Error; err != nil {
				return err
			}
		}
		if evt != nil {
			if err := tx.Create(evt).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return closed, nil
}

func (r *McpAgentRepository) ReplacePermissions(ctx context.Context, agentID uuid.UUID, perms []McpPermission, evt *McpConnectionEvent) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Where("agent_id = ?", agentID.String()).Delete(&McpPermission{}).Error; err != nil {
			return err
		}
		if len(perms) > 0 {
			if err := tx.Create(&perms).Error; err != nil {
				return err
			}
		}
		if evt != nil {
			if err := tx.Create(evt).Error; err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *McpAgentRepository) ListCatalog(ctx context.Context) ([]McpAgentCatalog, error) {
	items := make([]McpAgentCatalog, 0)
	err := r.DB.WithContext(ctx).Order("canonical_name ASC").Find(&items).Error
	return items, err
}

func (r *McpAgentRepository) FindCatalogBySlug(ctx context.Context, slug string) (*McpAgentCatalog, error) {
	var entry McpAgentCatalog
	if err := r.DB.WithContext(ctx).First(&entry, "slug = ?", slug).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrCatalogNotFound
		}
		return nil, err
	}
	return &entry, nil
}

func (r *McpAgentRepository) FindCatalogBySlugs(ctx context.Context, slugs []string) (map[string]McpAgentCatalog, error) {
	out := make(map[string]McpAgentCatalog, len(slugs))
	if len(slugs) == 0 {
		return out, nil
	}
	var rows []McpAgentCatalog
	if err := r.DB.WithContext(ctx).Where("slug IN ?", slugs).Find(&rows).Error; err != nil {
		return nil, err
	}
	for _, row := range rows {
		out[row.Slug] = row
	}
	return out, nil
}

func (r *McpAgentRepository) UpsertCatalogEntries(ctx context.Context, entries []McpAgentCatalog) (int, int, error) {
	inserted, updated := 0, 0
	err := r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var existing []McpAgentCatalog
		if err := tx.Find(&existing).Error; err != nil {
			return err
		}
		present := make(map[string]McpAgentCatalog, len(existing))
		for _, row := range existing {
			present[row.Slug] = row
		}
		for i := range entries {
			next := entries[i]
			prev, ok := present[next.Slug]
			if !ok {
				if err := tx.Create(&next).Error; err != nil {
					return err
				}
				present[next.Slug] = next
				inserted++
				continue
			}
			if prev.CanonicalName == next.CanonicalName &&
				prev.Vendor == next.Vendor &&
				prev.AgentType == next.AgentType &&
				prev.IconFile == next.IconFile &&
				prev.IconURL == next.IconURL &&
				prev.IconSource == next.IconSource &&
				prev.IconLicense == next.IconLicense &&
				prev.WebsiteURL == next.WebsiteURL {
				continue
			}
			if err := tx.Model(&McpAgentCatalog{}).Where("id = ?", prev.ID.String()).Updates(map[string]any{
				"canonical_name": next.CanonicalName,
				"vendor":         next.Vendor,
				"agent_type":     next.AgentType,
				"icon_file":      next.IconFile,
				"icon_url":       next.IconURL,
				"icon_source":    next.IconSource,
				"icon_license":   next.IconLicense,
				"website_url":    next.WebsiteURL,
				"updated_at":     next.UpdatedAt,
			}).Error; err != nil {
				return err
			}
			present[next.Slug] = next
			updated++
		}
		return nil
	})
	return inserted, updated, err
}

func (r *McpAgentRepository) CreateConnection(ctx context.Context, conn *McpAgentConnection) error {
	return r.DB.WithContext(ctx).Create(conn).Error
}

func (r *McpAgentRepository) FindConnectionBySessionID(ctx context.Context, sessionID string) (*McpAgentConnection, error) {
	var conn McpAgentConnection
	res := r.DB.WithContext(ctx).Where("session_id = ?", sessionID).Limit(1).Find(&conn)
	if res.Error != nil {
		return nil, res.Error
	}
	if res.RowsAffected == 0 {
		return nil, nil
	}
	return &conn, nil
}

func (r *McpAgentRepository) MarkConnectionInitialized(ctx context.Context, sessionID string, update ConnectionInitUpdate) error {
	return r.DB.WithContext(ctx).Model(&McpAgentConnection{}).Where("session_id = ?", sessionID).Updates(map[string]any{
		"status":             ConnectionStatusInitialized,
		"client_name":        update.ClientName,
		"client_version":     update.ClientVersion,
		"client_title":       update.ClientTitle,
		"client_description": update.ClientDescription,
		"client_website_url": update.ClientWebsiteURL,
		"client_icons_json":  update.ClientIconsJSON,
		"protocol_version":   update.ProtocolVersion,
		"initialized_at":     update.InitializedAt,
		"last_activity_at":   update.InitializedAt,
	}).Error
}

func (r *McpAgentRepository) TouchConnectionActivity(ctx context.Context, sessionID string, at time.Time) error {
	return r.DB.WithContext(ctx).Model(&McpAgentConnection{}).Where("session_id = ?", sessionID).Update("last_activity_at", at).Error
}

func (r *McpAgentRepository) CloseConnection(ctx context.Context, sessionID string, status ConnectionStatus, errMsg string, at time.Time) error {
	return r.DB.WithContext(ctx).Model(&McpAgentConnection{}).Where("session_id = ? AND disconnected_at IS NULL", sessionID).Updates(map[string]any{
		"status":           status,
		"error_message":    errMsg,
		"disconnected_at":  at,
		"last_activity_at": at,
	}).Error
}

func (r *McpAgentRepository) CountActiveConnections(ctx context.Context, agentID uuid.UUID) (int64, error) {
	var count int64
	err := r.DB.WithContext(ctx).Model(&McpAgentConnection{}).
		Where("agent_id = ? AND disconnected_at IS NULL AND status IN ?", agentID.String(), []ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized}).
		Count(&count).Error
	return count, err
}

func (r *McpAgentRepository) UpdateAgentStatus(ctx context.Context, agentID uuid.UUID, status AgentStatus, lastConnectedAt *time.Time, at time.Time) error {
	updates := map[string]any{
		"status":     status,
		"updated_at": at,
	}
	if lastConnectedAt != nil {
		updates["last_connected_at"] = *lastConnectedAt
	}
	return r.DB.WithContext(ctx).Model(&McpAgent{}).Where("id = ? AND status <> ?", agentID.String(), AgentStatusRevoked).Updates(updates).Error
}

// MarkAgentDisconnectedIfIdle atomically transitions an agent to disconnected
// only if it is not revoked and has no remaining active connections.
func (r *McpAgentRepository) MarkAgentDisconnectedIfIdle(ctx context.Context, agentID uuid.UUID, at time.Time) (bool, error) {
	res := r.DB.WithContext(ctx).Model(&McpAgent{}).
		Where(
			"id = ? AND status <> ? AND NOT EXISTS (SELECT 1 FROM mcp_agent_connections WHERE agent_id = ? AND disconnected_at IS NULL AND status IN ?)",
			agentID.String(),
			AgentStatusRevoked,
			agentID.String(),
			[]ConnectionStatus{ConnectionStatusConnecting, ConnectionStatusInitialized},
		).
		Updates(map[string]any{
			"status":     AgentStatusDisconnected,
			"updated_at": at,
		})
	if res.Error != nil {
		return false, res.Error
	}
	return res.RowsAffected > 0, nil
}

func (r *McpAgentRepository) MarkCredentialUsed(ctx context.Context, secretHash string, at time.Time) error {
	return r.DB.WithContext(ctx).Model(&McpCredential{}).Where("secret_hash = ?", secretHash).Update("last_used_at", at).Error
}

func (r *McpAgentRepository) RecordRequestEvent(ctx context.Context, evt *McpRequestEvent) error {
	return r.DB.WithContext(ctx).Create(evt).Error
}

func (r *McpAgentRepository) ListConnectionsByAgent(ctx context.Context, workspaceID, agentID uuid.UUID, limit int) ([]McpAgentConnection, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	items := make([]McpAgentConnection, 0)
	err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND agent_id = ?", workspaceID.String(), agentID.String()).
		Order("connected_at DESC").
		Limit(limit).
		Find(&items).Error
	return items, err
}

func (r *McpAgentRepository) ListRecentRequestEvents(ctx context.Context, workspaceID uuid.UUID, agentID *uuid.UUID, limit int) ([]McpRequestEvent, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	q := r.DB.WithContext(ctx).Where("workspace_id = ?", workspaceID.String())
	if agentID != nil {
		q = q.Where("agent_id = ?", agentID.String())
	}
	items := make([]McpRequestEvent, 0)
	err := q.Order("started_at DESC").Limit(limit).Find(&items).Error
	return items, err
}
