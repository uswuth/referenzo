package access

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"gorm.io/gorm"

	secid "referenzo/backend/internal/security/identity"
)

var ErrNotFound = errors.New("access grant not found")

type Repository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *Repository) Upsert(ctx context.Context, g *ContextAccessGrant) (*ContextAccessGrant, error) {
	var existing ContextAccessGrant
	q := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND principal_type = ? AND principal_id = ? AND capability = ?",
			g.WorkspaceID.String(), g.PrincipalType, g.PrincipalID.String(), g.Capability)
	switch {
	case g.SpaceID != nil:
		q = q.Where("space_id = ?", g.SpaceID.String())
	case g.DirectiveID != nil:
		q = q.Where("directive_id = ?", g.DirectiveID.String())
	case g.NodeID != nil:
		q = q.Where("node_id = ?", g.NodeID.String())
	}
	err := q.First(&existing).Error
	if err == nil {
		if uErr := r.DB.WithContext(ctx).Model(&ContextAccessGrant{}).Where("id = ?", existing.ID.String()).Updates(map[string]any{
			"effect":     g.Effect,
			"updated_at": g.UpdatedAt,
		}).Error; uErr != nil {
			return nil, uErr
		}
		existing.Effect = g.Effect
		existing.UpdatedAt = g.UpdatedAt
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}
	if err := r.DB.WithContext(ctx).Create(g).Error; err != nil {
		return nil, err
	}
	return g, nil
}

func (r *Repository) ListBySpace(ctx context.Context, workspaceID, spaceID uuid.UUID) ([]ContextAccessGrant, error) {
	var out []ContextAccessGrant
	err := r.DB.WithContext(ctx).
		Where("workspace_id = ? AND context_space_id = ?", workspaceID.String(), spaceID.String()).
		Order("created_at ASC").
		Find(&out).Error
	return out, err
}

func (r *Repository) Delete(ctx context.Context, workspaceID, spaceID, grantID uuid.UUID) error {
	res := r.DB.WithContext(ctx).
		Where("id = ? AND workspace_id = ? AND context_space_id = ?", grantID.String(), workspaceID.String(), spaceID.String()).
		Delete(&ContextAccessGrant{})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

// ListForPrincipalTx loads all grant rows for one principal in a Context Space
// using the caller's transaction (supports REPEATABLE READ retrieval snapshots).
func ListForPrincipalTx(tx *gorm.DB, workspaceID, spaceID uuid.UUID, principalType secid.ActorType, principalID uuid.UUID, capability string) ([]ContextAccessGrant, error) {
	var out []ContextAccessGrant
	err := tx.Where("workspace_id = ? AND context_space_id = ? AND principal_type = ? AND principal_id = ? AND capability = ?",
		workspaceID.String(), spaceID.String(), string(principalType), principalID.String(), capability).
		Find(&out).Error
	return out, err
}

// ResolveEffect evaluates explicit deny-wins precedence across Space -> Directive -> Node.
// Returns true if allowed, false if denied.
func ResolveEffect(baseAllow bool, grants []ContextAccessGrant, spaceID uuid.UUID, directiveID *uuid.UUID, nodeID uuid.UUID) bool {
	hasAllow := baseAllow
	for _, g := range grants {
		matches := false
		if g.SpaceID != nil && *g.SpaceID == spaceID {
			matches = true
		} else if g.DirectiveID != nil && directiveID != nil && *g.DirectiveID == *directiveID {
			matches = true
		} else if g.NodeID != nil && *g.NodeID == nodeID {
			matches = true
		}
		if !matches {
			continue
		}
		// Explicit deny at any scope level always wins.
		if g.Effect == "deny" {
			return false
		}
		if g.Effect == "allow" {
			hasAllow = true
		}
	}
	return hasAllow
}
