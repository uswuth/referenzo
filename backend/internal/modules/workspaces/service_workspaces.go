package workspaces

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/platform/mailer"
	secauthz "referenzo/backend/internal/security/authorization"
	secid "referenzo/backend/internal/security/identity"
	"referenzo/backend/internal/shared"
)

type WorkspaceServiceInterface interface {
	Create(ctx context.Context, userID uuid.UUID, req CreateWorkspaceRequest) (*WorkspaceDTO, error)
	ListMine(ctx context.Context, userID uuid.UUID) ([]WorkspaceDTO, error)
	GetMine(ctx context.Context, workspaceID, userID uuid.UUID) (*WorkspaceDTO, error)
	ListMembers(ctx context.Context, workspaceID, userID uuid.UUID) ([]MemberDTO, error)
	InviteMember(ctx context.Context, workspaceID, actorID uuid.UUID, req InviteMemberRequest) error
	AcceptInvitation(ctx context.Context, userID uuid.UUID, rawToken string) (*WorkspaceDTO, error)
	ResolveHumanActor(ctx context.Context, workspaceID, userID uuid.UUID) (secid.Actor, error)
	RequireRole(ctx context.Context, workspaceID, userID uuid.UUID, minRoles ...Role) (*WorkspaceMember, error)
}

type WorkspaceService struct {
	Repository WorkspaceRepositoryInterface      `di.inject:"workspaces.repository"`
	Identity   identity.IdentityServiceInterface `di.inject:"identity.service"`
	Mailer     mailer.Mailer                     `di.inject:"platform.mailer"`
	Authz      secauthz.ServiceInterface         `di.inject:"security.authorization_service"`
}

func (s *WorkspaceService) Create(ctx context.Context, userID uuid.UUID, req CreateWorkspaceRequest) (*WorkspaceDTO, error) {
	primaryEmail, err := s.Identity.GetPrimaryEmail(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !primaryEmail.Verified {
		return nil, shared.NewForbiddenError("Verify your email address before creating a workspace")
	}
	now := time.Now().UTC()
	wsID := shared.NewID()
	name := strings.TrimSpace(req.Name)
	wsIDStr := wsID.String()
	slug := shared.Slugify(name, "workspace") + "-" + wsIDStr[len(wsIDStr)-6:]

	ws := &Workspace{
		ID:          wsID,
		Name:        name,
		Slug:        slug,
		Description: strings.TrimSpace(req.Description),
		OwnerID:     userID,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	owner := &WorkspaceMember{
		ID:          shared.NewID(),
		WorkspaceID: wsID,
		UserID:      userID,
		Role:        RoleOwner,
		Status:      "active",
		JoinedAt:    now,
	}

	if err := s.Repository.CreateWithOwner(ctx, ws, owner); err != nil {
		return nil, shared.NewInternalError(err)
	}

	return &WorkspaceDTO{
		ID:          ws.ID.String(),
		Name:        ws.Name,
		Slug:        ws.Slug,
		Description: ws.Description,
		OwnerID:     ws.OwnerID.String(),
		MyRole:      RoleOwner,
		CreatedAt:   ws.CreatedAt,
		UpdatedAt:   ws.UpdatedAt,
	}, nil
}

func (s *WorkspaceService) ListMine(ctx context.Context, userID uuid.UUID) ([]WorkspaceDTO, error) {
	items, err := s.Repository.ListForUser(ctx, userID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	return items, nil
}

func (s *WorkspaceService) GetMine(ctx context.Context, workspaceID, userID uuid.UUID) (*WorkspaceDTO, error) {
	actor, err := s.ResolveHumanActor(ctx, workspaceID, userID)
	if err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID}, secauthz.CapWorkspaceRead); err != nil {
		return nil, err
	}
	member, err := s.Repository.FindMember(ctx, workspaceID, userID)
	if err != nil {
		if errors.Is(err, ErrMembershipNotFound) {
			return nil, shared.NewForbiddenError("Workspace access denied")
		}
		return nil, shared.NewInternalError(err)
	}
	ws, err := s.Repository.FindByID(ctx, workspaceID)
	if err != nil {
		return nil, shared.MapRepoError(err, ErrWorkspaceNotFound, "Workspace not found")
	}
	return &WorkspaceDTO{
		ID:          ws.ID.String(),
		Name:        ws.Name,
		Slug:        ws.Slug,
		Description: ws.Description,
		OwnerID:     ws.OwnerID.String(),
		MyRole:      member.Role,
		CreatedAt:   ws.CreatedAt,
		UpdatedAt:   ws.UpdatedAt,
	}, nil
}

func (s *WorkspaceService) ListMembers(ctx context.Context, workspaceID, userID uuid.UUID) ([]MemberDTO, error) {
	actor, err := s.ResolveHumanActor(ctx, workspaceID, userID)
	if err != nil {
		return nil, err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID}, secauthz.CapWorkspaceRead); err != nil {
		return nil, err
	}
	members, err := s.Repository.ListMembers(ctx, workspaceID)
	if err != nil {
		return nil, shared.NewInternalError(err)
	}
	out := make([]MemberDTO, 0, len(members))
	for _, m := range members {
		out = append(out, MemberDTO{
			UserID:   m.UserID.String(),
			Role:     m.Role,
			Status:   m.Status,
			JoinedAt: m.JoinedAt,
		})
	}
	return out, nil
}

func (s *WorkspaceService) InviteMember(ctx context.Context, workspaceID, actorID uuid.UUID, req InviteMemberRequest) error {
	actor, err := s.ResolveHumanActor(ctx, workspaceID, actorID)
	if err != nil {
		return err
	}
	if err := s.Authz.Authorize(actor, secauthz.ResourceScope{WorkspaceID: workspaceID}, secauthz.CapPermissionsManage); err != nil {
		return err
	}
	ws, err := s.Repository.FindByID(ctx, workspaceID)
	if err != nil {
		return shared.MapRepoError(err, ErrWorkspaceNotFound, "Workspace not found")
	}
	rawToken, err := shared.GenerateOpaqueToken(24)
	if err != nil {
		return shared.NewInternalError(err)
	}
	now := time.Now().UTC()
	inv := &WorkspaceInvitation{
		ID:          shared.NewID(),
		WorkspaceID: workspaceID,
		Email:       strings.ToLower(strings.TrimSpace(req.Email)),
		Role:        req.Role,
		TokenHash:   shared.HashToken(rawToken),
		InvitedBy:   actorID,
		ExpiresAt:   now.Add(72 * time.Hour),
		CreatedAt:   now,
	}
	if err := s.Repository.CreateInvitation(ctx, inv); err != nil {
		return shared.NewInternalError(err)
	}
	if err := s.Mailer.SendWorkspaceInvitation(ctx, inv.Email, ws.Name, rawToken); err != nil {
		return shared.NewInternalError(err)
	}
	return nil
}

func (s *WorkspaceService) AcceptInvitation(ctx context.Context, userID uuid.UUID, rawToken string) (*WorkspaceDTO, error) {
	inv, err := s.Repository.FindInvitationByHash(ctx, shared.HashToken(rawToken))
	if err != nil {
		return nil, shared.NewBadRequestError("Invalid workspace invitation token")
	}
	now := time.Now().UTC()
	if inv.AcceptedAt != nil || now.After(inv.ExpiresAt) {
		return nil, shared.NewBadRequestError("Invitation has expired or already been accepted")
	}

	primaryEmail, err := s.Identity.GetPrimaryEmail(ctx, userID)
	if err != nil {
		return nil, err
	}
	if !primaryEmail.Verified {
		return nil, shared.NewForbiddenError("Verify your email address before accepting a workspace invitation")
	}
	if !strings.EqualFold(primaryEmail.Email, inv.Email) {
		return nil, shared.NewForbiddenError("Invitation email does not match your account email")
	}

	if existing, err := s.Repository.FindMember(ctx, inv.WorkspaceID, userID); err == nil && existing != nil {
		return nil, shared.NewConflictError("You are already a member of this workspace")
	}

	member := &WorkspaceMember{
		ID:          shared.NewID(),
		WorkspaceID: inv.WorkspaceID,
		UserID:      userID,
		Role:        inv.Role,
		Status:      "active",
		JoinedAt:    now,
	}
	if err := s.Repository.AcceptInvitation(ctx, inv.ID, member, now); err != nil {
		return nil, shared.NewInternalError(err)
	}
	return s.GetMine(ctx, inv.WorkspaceID, userID)
}

// ResolveHumanActor adapts an authenticated user's workspace membership into
// Referenzo's canonical product-wide Actor contract.
func (s *WorkspaceService) ResolveHumanActor(ctx context.Context, workspaceID, userID uuid.UUID) (secid.Actor, error) {
	ws, err := s.Repository.FindByID(ctx, workspaceID)
	if err != nil {
		if errors.Is(err, ErrWorkspaceNotFound) {
			return secid.Actor{}, shared.NewForbiddenError("Workspace access denied")
		}
		return secid.Actor{}, shared.NewInternalError(err)
	}
	if ws.OwnerID == userID {
		actor, _ := secauthz.ActorFromWorkspaceMembership(workspaceID, userID, true, string(RoleOwner), "active")
		return actor, nil
	}
	member, err := s.Repository.FindMember(ctx, workspaceID, userID)
	if err != nil {
		if errors.Is(err, ErrMembershipNotFound) {
			return secid.Actor{}, shared.NewForbiddenError("Workspace access denied")
		}
		return secid.Actor{}, shared.NewInternalError(err)
	}
	actor, ok := secauthz.ActorFromWorkspaceMembership(workspaceID, userID, false, string(member.Role), member.Status)
	if !ok {
		return secid.Actor{}, shared.NewForbiddenError("Workspace membership is inactive")
	}
	return actor, nil
}

func (s *WorkspaceService) RequireRole(ctx context.Context, workspaceID, userID uuid.UUID, allowed ...Role) (*WorkspaceMember, error) {
	member, err := s.Repository.FindMember(ctx, workspaceID, userID)
	if err != nil {
		if errors.Is(err, ErrMembershipNotFound) {
			return nil, shared.NewForbiddenError("Workspace access denied")
		}
		return nil, shared.NewInternalError(err)
	}
	if member.Status != "active" {
		return nil, shared.NewForbiddenError("Workspace membership is inactive")
	}
	for _, r := range allowed {
		if member.Role == r {
			return member, nil
		}
	}
	return nil, shared.NewForbiddenError("Insufficient workspace permissions")
}
