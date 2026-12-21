package workspaces

import (
	"context"
	"errors"
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

var (
	ErrWorkspaceNotFound  = errors.New("workspace not found")
	ErrMembershipNotFound = errors.New("workspace membership not found")
	ErrInvitationNotFound = errors.New("invitation not found")
)

type WorkspaceRepositoryInterface interface {
	CreateWithOwner(ctx context.Context, ws *Workspace, owner *WorkspaceMember) error
	FindByID(ctx context.Context, id uuid.UUID) (*Workspace, error)
	ListForUser(ctx context.Context, userID uuid.UUID) ([]WorkspaceDTO, error)
	FindMember(ctx context.Context, workspaceID, userID uuid.UUID) (*WorkspaceMember, error)
	ListMembers(ctx context.Context, workspaceID uuid.UUID) ([]WorkspaceMember, error)
	CreateInvitation(ctx context.Context, inv *WorkspaceInvitation) error
	FindInvitationByHash(ctx context.Context, tokenHash string) (*WorkspaceInvitation, error)
	AcceptInvitation(ctx context.Context, invID uuid.UUID, member *WorkspaceMember, now time.Time) error
}

type WorkspaceRepository struct {
	DB *gorm.DB `di.inject:"platform.database"`
}

func (r *WorkspaceRepository) CreateWithOwner(ctx context.Context, ws *Workspace, owner *WorkspaceMember) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(ws).Error; err != nil {
			return err
		}
		return tx.Create(owner).Error
	})
}

func (r *WorkspaceRepository) FindByID(ctx context.Context, id uuid.UUID) (*Workspace, error) {
	var ws Workspace
	if err := r.DB.WithContext(ctx).First(&ws, "id = ?", id.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrWorkspaceNotFound
		}
		return nil, err
	}
	return &ws, nil
}

func (r *WorkspaceRepository) ListForUser(ctx context.Context, userID uuid.UUID) ([]WorkspaceDTO, error) {
	var rows []struct {
		ID          string
		Name        string
		Slug        string
		Description string
		OwnerID     string
		MyRole      Role
		CreatedAt   time.Time
		UpdatedAt   time.Time
	}

	err := r.DB.WithContext(ctx).
		Table("workspaces").
		Select("workspaces.id, workspaces.name, workspaces.slug, workspaces.description, workspaces.owner_id, workspace_members.role AS my_role, workspaces.created_at, workspaces.updated_at").
		Joins("JOIN workspace_members ON workspace_members.workspace_id = workspaces.id").
		Where("workspace_members.user_id = ? AND workspace_members.status = ?", userID.String(), "active").
		Order("workspaces.created_at DESC").
		Scan(&rows).Error
	if err != nil {
		return nil, err
	}

	out := make([]WorkspaceDTO, 0, len(rows))
	for _, row := range rows {
		out = append(out, WorkspaceDTO{
			ID:          row.ID,
			Name:        row.Name,
			Slug:        row.Slug,
			Description: row.Description,
			OwnerID:     row.OwnerID,
			MyRole:      row.MyRole,
			CreatedAt:   row.CreatedAt,
			UpdatedAt:   row.UpdatedAt,
		})
	}
	return out, nil
}

func (r *WorkspaceRepository) FindMember(ctx context.Context, workspaceID, userID uuid.UUID) (*WorkspaceMember, error) {
	var m WorkspaceMember
	if err := r.DB.WithContext(ctx).First(&m, "workspace_id = ? AND user_id = ?", workspaceID.String(), userID.String()).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrMembershipNotFound
		}
		return nil, err
	}
	return &m, nil
}

func (r *WorkspaceRepository) ListMembers(ctx context.Context, workspaceID uuid.UUID) ([]WorkspaceMember, error) {
	items := make([]WorkspaceMember, 0)
	err := r.DB.WithContext(ctx).Where("workspace_id = ?", workspaceID.String()).Order("joined_at ASC").Find(&items).Error
	return items, err
}

func (r *WorkspaceRepository) CreateInvitation(ctx context.Context, inv *WorkspaceInvitation) error {
	return r.DB.WithContext(ctx).Create(inv).Error
}

func (r *WorkspaceRepository) FindInvitationByHash(ctx context.Context, tokenHash string) (*WorkspaceInvitation, error) {
	var inv WorkspaceInvitation
	if err := r.DB.WithContext(ctx).First(&inv, "token_hash = ?", tokenHash).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrInvitationNotFound
		}
		return nil, err
	}
	return &inv, nil
}

func (r *WorkspaceRepository) AcceptInvitation(ctx context.Context, invID uuid.UUID, member *WorkspaceMember, now time.Time) error {
	return r.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&WorkspaceInvitation{}).Where("id = ?", invID.String()).Update("accepted_at", now).Error; err != nil {
			return err
		}
		return tx.Create(member).Error
	})
}
