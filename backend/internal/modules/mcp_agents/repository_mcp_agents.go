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
	RevokeAgent(ctx context.Context, agentID uuid.UUID, evt *McpConnectionEvent, now time.Time) error
	ReplacePermissions(ctx context.Context, agentID uuid.UUID, perms []McpPermission, evt *McpConnectionEvent) error
	ListCatalog(ctx context.Context) ([]McpAgentCatalog, error)
	FindCatalogBySlug(ctx context.Context, slug string) (*McpAgentCatalog, error)
	FindCatalogBySlugs(ctx context.Context, slugs []string) (map[string]McpAgentCatalog, error)
	UpsertCatalogEntries(ctx context.Context, entries []McpAgentCatalog) (inserted int, updated int, err error)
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

func (r *McpAgentRepository) RevokeAgent(ctx context.Context, agentID uuid.UUID, evt *McpConnectionEvent, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&McpCredential{}).Where("agent_id = ? AND revoked_at IS NULL", agentID.String()).Update("revoked_at", now).Error; err != nil {
			return err
		}
		if err := tx.Model(&McpAgent{}).Where("id = ?", agentID.String()).Updates(map[string]any{
			"status":     AgentStatusRevoked,
			"updated_at": now,
		}).Error; err != nil {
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
