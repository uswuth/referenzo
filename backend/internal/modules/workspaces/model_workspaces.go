package workspaces

import (
	"time"

	"github.com/google/uuid"
)

type Role string

const (
	RoleOwner  Role = "owner"
	RoleAdmin  Role = "admin"
	RoleMember Role = "member"
	RoleViewer Role = "viewer"
)

type Workspace struct {
	ID          uuid.UUID `gorm:"type:text;primaryKey"`
	Name        string    `gorm:"type:text;not null"`
	Slug        string    `gorm:"type:text;not null;uniqueIndex"`
	Description string    `gorm:"type:text;not null;default:''"`
	OwnerID     uuid.UUID `gorm:"type:text;not null;index"`
	CreatedAt   time.Time `gorm:"not null"`
	UpdatedAt   time.Time `gorm:"not null"`
}

func (Workspace) TableName() string { return "workspaces" }

type WorkspaceMember struct {
	ID          uuid.UUID `gorm:"type:text;primaryKey"`
	WorkspaceID uuid.UUID `gorm:"type:text;not null;uniqueIndex:idx_ws_member"`
	UserID      uuid.UUID `gorm:"type:text;not null;uniqueIndex:idx_ws_member;index"`
	Role        Role      `gorm:"type:text;not null;default:'member'"`
	Status      string    `gorm:"type:text;not null;default:'active'"`
	JoinedAt    time.Time `gorm:"not null"`
}

func (WorkspaceMember) TableName() string { return "workspace_members" }

type WorkspaceInvitation struct {
	ID          uuid.UUID  `gorm:"type:text;primaryKey"`
	WorkspaceID uuid.UUID  `gorm:"type:text;not null;index"`
	Email       string     `gorm:"type:text;not null;index"`
	Role        Role       `gorm:"type:text;not null"`
	TokenHash   string     `gorm:"type:text;not null;uniqueIndex"`
	InvitedBy   uuid.UUID  `gorm:"type:text;not null"`
	ExpiresAt   time.Time  `gorm:"not null;index"`
	AcceptedAt  *time.Time `gorm:""`
	CreatedAt   time.Time  `gorm:"not null"`
}

func (WorkspaceInvitation) TableName() string { return "workspace_invitations" }

type CreateWorkspaceRequest struct {
	Name        string `json:"name" validate:"required,min=2,max=100"`
	Description string `json:"description" validate:"max=500"`
}

type InviteMemberRequest struct {
	Email string `json:"email" validate:"required,email,max=255"`
	Role  Role   `json:"role" validate:"required,oneof=admin member viewer"`
}

type AcceptInvitationRequest struct {
	Token string `json:"token" validate:"required"`
}

type WorkspaceDTO struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description string    `json:"description"`
	OwnerID     string    `json:"owner_id"`
	MyRole      Role      `json:"my_role"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type MemberDTO struct {
	UserID   string    `json:"user_id"`
	Role     Role      `json:"role"`
	Status   string    `json:"status"`
	JoinedAt time.Time `json:"joined_at"`
}
