package auth

import (
	"context"
	"log/slog"

	"github.com/google/uuid"

	"referenzo/backend/internal/modules/identity"
	"referenzo/backend/internal/modules/profiles"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/platform/mailer"
	"referenzo/backend/internal/shared"
)

type AuthServiceInterface interface {
	Register(ctx context.Context, req RegisterRequest, ip, userAgent string) (uuid.UUID, error)
	Login(ctx context.Context, req LoginRequest, ip, userAgent string) (*sessions.IssuedSession, error)
	Refresh(ctx context.Context, rawRefresh, ip, userAgent string) (*sessions.IssuedSession, error)
	Logout(ctx context.Context, sessionID, userID uuid.UUID, ip, userAgent string) error
	LogoutAll(ctx context.Context, userID uuid.UUID, ip, userAgent string) error
	VerifyEmail(ctx context.Context, token, ip, userAgent string) error
	ResendVerification(ctx context.Context, email, ip, userAgent string) error
	ForgotPassword(ctx context.Context, email, ip, userAgent string) error
	ResetPassword(ctx context.Context, token, newPassword, ip, userAgent string) error
	RequestEmailChange(ctx context.Context, userID uuid.UUID, newEmail string) error
	Deactivate(ctx context.Context, userID uuid.UUID, ip, userAgent string) error
	DeleteAccount(ctx context.Context, userID uuid.UUID, ip, userAgent string) error
}

type AuthService struct {
	Identity identity.IdentityServiceInterface `di.inject:"identity.service"`
	Sessions sessions.SessionServiceInterface  `di.inject:"sessions.service"`
	Profiles profiles.ProfileServiceInterface  `di.inject:"profiles.service"`
	Mailer   mailer.Mailer                     `di.inject:"platform.mailer"`
	Logger   *slog.Logger                      `di.inject:"platform.logger"`
}

func (s *AuthService) Register(ctx context.Context, req RegisterRequest, ip, userAgent string) (uuid.UUID, error) {
	user, verifToken, err := s.Identity.Register(ctx, req.Email, req.Password)
	if err != nil {
		s.Sessions.Audit(ctx, "", "", "register", "failure", ip, userAgent, err.Error())
		return uuid.Nil, err
	}

	if err := s.Profiles.CreateInitial(ctx, user.ID, req.FullName, req.DisplayName); err != nil {
		return uuid.Nil, err
	}

	if err := s.Mailer.SendVerificationEmail(ctx, req.Email, verifToken); err != nil {
		return uuid.Nil, shared.NewInternalError(err)
	}

	s.Sessions.Audit(ctx, user.ID.String(), "", "register", "success", ip, userAgent, "")
	return user.ID, nil
}

func (s *AuthService) Login(ctx context.Context, req LoginRequest, ip, userAgent string) (*sessions.IssuedSession, error) {
	user, err := s.Identity.Authenticate(ctx, req.Email, req.Password)
	if err != nil {
		s.Sessions.Audit(ctx, "", "", "login_failed", "failure", ip, userAgent, err.Error())
		return nil, err
	}

	issued, err := s.Sessions.Issue(ctx, user.ID, ip, userAgent)
	if err != nil {
		return nil, err
	}

	s.Sessions.Audit(ctx, user.ID.String(), issued.Session.ID.String(), "login_success", "success", ip, userAgent, "")
	return issued, nil
}

func (s *AuthService) Refresh(ctx context.Context, rawRefresh, ip, userAgent string) (*sessions.IssuedSession, error) {
	return s.Sessions.RotateForClient(ctx, rawRefresh, sessions.ClientTypeWeb, ip, userAgent)
}

func (s *AuthService) Logout(ctx context.Context, sessionID, userID uuid.UUID, ip, userAgent string) error {
	if err := s.Sessions.Revoke(ctx, sessionID, userID); err != nil {
		return err
	}
	s.Sessions.Audit(ctx, userID.String(), sessionID.String(), "logout", "success", ip, userAgent, "")
	return nil
}

func (s *AuthService) LogoutAll(ctx context.Context, userID uuid.UUID, ip, userAgent string) error {
	if err := s.Sessions.RevokeAll(ctx, userID); err != nil {
		return err
	}
	s.Sessions.Audit(ctx, userID.String(), "", "logout_all", "success", ip, userAgent, "")
	return nil
}

func (s *AuthService) VerifyEmail(ctx context.Context, token, ip, userAgent string) error {
	uid, err := s.Identity.VerifyEmail(ctx, token)
	if err != nil {
		return err
	}
	s.Sessions.Audit(ctx, uid.String(), "", "email_verified", "success", ip, userAgent, "")
	return nil
}

func (s *AuthService) ResendVerification(ctx context.Context, email, ip, userAgent string) error {
	uid, rawToken, err := s.Identity.ReissueVerification(ctx, email)
	if err != nil {
		return err
	}
	if uid != uuid.Nil && rawToken != "" {
		if err := s.Mailer.SendVerificationEmail(ctx, email, rawToken); err != nil {
			if s.Logger != nil {
				s.Logger.Warn("resend verification email failed", "user_id", uid.String(), "error", err)
			}
			return nil
		}
		s.Sessions.Audit(ctx, uid.String(), "", "verification_resent", "success", ip, userAgent, "")
	}
	return nil
}

func (s *AuthService) ForgotPassword(ctx context.Context, email, ip, userAgent string) error {
	uid, rawToken, err := s.Identity.IssuePasswordReset(ctx, email)
	if err != nil {
		return err
	}
	if uid != uuid.Nil && rawToken != "" {
		if err := s.Mailer.SendPasswordResetEmail(ctx, email, rawToken); err != nil {
			if s.Logger != nil {
				s.Logger.Warn("password reset email failed", "user_id", uid.String(), "error", err)
			}
			return nil
		}
		s.Sessions.Audit(ctx, uid.String(), "", "password_reset_requested", "success", ip, userAgent, "")
	}
	return nil
}

func (s *AuthService) ResetPassword(ctx context.Context, token, newPassword, ip, userAgent string) error {
	uid, err := s.Identity.ResetPassword(ctx, token, newPassword)
	if err != nil {
		return err
	}
	if err := s.Sessions.RevokeAll(ctx, uid); err != nil {
		return err
	}
	s.Sessions.Audit(ctx, uid.String(), "", "password_reset_completed", "success", ip, userAgent, "")
	return nil
}

func (s *AuthService) RequestEmailChange(ctx context.Context, userID uuid.UUID, newEmail string) error {
	token, err := s.Identity.RequestEmailChange(ctx, userID, newEmail)
	if err != nil {
		return err
	}
	if err := s.Mailer.SendVerificationEmail(ctx, newEmail, token); err != nil {
		return shared.NewInternalError(err)
	}
	return nil
}

func (s *AuthService) Deactivate(ctx context.Context, userID uuid.UUID, ip, userAgent string) error {
	if err := s.Identity.SetAccountStatus(ctx, userID, identity.StatusSuspended); err != nil {
		return err
	}
	if err := s.Sessions.RevokeAll(ctx, userID); err != nil {
		return err
	}
	s.Sessions.Audit(ctx, userID.String(), "", "account_deactivated", "success", ip, userAgent, "")
	return nil
}

func (s *AuthService) DeleteAccount(ctx context.Context, userID uuid.UUID, ip, userAgent string) error {
	if err := s.Identity.SetAccountStatus(ctx, userID, identity.StatusDeleted); err != nil {
		return err
	}
	if err := s.Sessions.RevokeAll(ctx, userID); err != nil {
		return err
	}
	s.Sessions.Audit(ctx, userID.String(), "", "account_deleted", "success", ip, userAgent, "")
	return nil
}
