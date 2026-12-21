package auth

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"referenzo/backend/internal/middleware"
	"referenzo/backend/internal/modules/sessions"
	"referenzo/backend/internal/platform/config"
	"referenzo/backend/internal/shared"
)

type AuthController struct {
	Service   AuthServiceInterface `di.inject:"auth.service"`
	Validator *shared.Validator    `di.inject:"shared.validator"`
	Config    *config.Config       `di.inject:"platform.config"`
}

func (ctrl *AuthController) Register(c fiber.Ctx) error {
	req, err := shared.BindAndValidate[RegisterRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}

	userID, err := ctrl.Service.Register(c.Context(), req, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return err
	}

	return shared.Created(c, RegisterResponse{
		UserID:                    userID.String(),
		EmailVerificationRequired: true,
	})
}

func (ctrl *AuthController) Login(c fiber.Ctx) error {
	req, err := shared.BindAndValidate[LoginRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}

	issued, err := ctrl.Service.Login(c.Context(), req, c.IP(), c.Get("User-Agent"))
	if err != nil {
		return err
	}

	ctrl.setAuthCookies(c, issued)
	return shared.OK(c, AuthResponse{
		UserID:    issued.Session.UserID.String(),
		SessionID: issued.Session.ID.String(),
	})
}

func (ctrl *AuthController) Refresh(c fiber.Ctx) error {
	rawRefresh := strings.TrimSpace(c.Cookies(middleware.RefreshCookieName))
	if rawRefresh == "" {
		return shared.NewUnauthorizedError("Refresh token cookie missing")
	}

	issued, err := ctrl.Service.Refresh(c.Context(), rawRefresh, c.IP(), c.Get("User-Agent"))
	if err != nil {
		ctrl.clearAuthCookies(c)
		return err
	}

	ctrl.setAuthCookies(c, issued)
	return shared.OK(c, AuthResponse{
		UserID:    issued.Session.UserID.String(),
		SessionID: issued.Session.ID.String(),
	})
}

func (ctrl *AuthController) Logout(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	sessionID, err := middleware.AuthSessionID(c)
	if err != nil {
		return err
	}

	if err := ctrl.Service.Logout(c.Context(), sessionID, userID, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	ctrl.clearAuthCookies(c)
	return shared.OK(c, fiber.Map{"logged_out": true})
}

func (ctrl *AuthController) LogoutAll(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	if err := ctrl.Service.LogoutAll(c.Context(), userID, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	ctrl.clearAuthCookies(c)
	return shared.OK(c, fiber.Map{"logged_out_all": true})
}

func (ctrl *AuthController) VerifyEmail(c fiber.Ctx) error {
	req, err := shared.BindAndValidate[VerifyEmailRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	if err := ctrl.Service.VerifyEmail(c.Context(), req.Token, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	return shared.OK(c, fiber.Map{"verified": true})
}

func (ctrl *AuthController) ResendVerification(c fiber.Ctx) error {
	req, err := shared.BindAndValidate[ResendVerificationRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	if err := ctrl.Service.ResendVerification(c.Context(), req.Email, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	return shared.OK(c, fiber.Map{"accepted": true})
}

func (ctrl *AuthController) ForgotPassword(c fiber.Ctx) error {
	req, err := shared.BindAndValidate[ForgotPasswordRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	if err := ctrl.Service.ForgotPassword(c.Context(), req.Email, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	return shared.OK(c, fiber.Map{"accepted": true})
}

func (ctrl *AuthController) ResetPassword(c fiber.Ctx) error {
	req, err := shared.BindAndValidate[ResetPasswordRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	if err := ctrl.Service.ResetPassword(c.Context(), req.Token, req.NewPassword, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	ctrl.clearAuthCookies(c)
	return shared.OK(c, fiber.Map{"password_reset": true})
}

func (ctrl *AuthController) ChangeEmail(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	req, err := shared.BindAndValidate[ChangeEmailRequest](c, ctrl.Validator)
	if err != nil {
		return err
	}
	if err := ctrl.Service.RequestEmailChange(c.Context(), userID, req.NewEmail); err != nil {
		return err
	}
	return shared.OK(c, fiber.Map{"verification_sent": true})
}

func (ctrl *AuthController) Deactivate(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	if err := ctrl.Service.Deactivate(c.Context(), userID, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	ctrl.clearAuthCookies(c)
	return shared.OK(c, fiber.Map{"deactivated": true})
}

func (ctrl *AuthController) DeleteAccount(c fiber.Ctx) error {
	userID, err := middleware.AuthUserID(c)
	if err != nil {
		return err
	}
	if err := ctrl.Service.DeleteAccount(c.Context(), userID, c.IP(), c.Get("User-Agent")); err != nil {
		return err
	}
	ctrl.clearAuthCookies(c)
	return shared.OK(c, fiber.Map{"deleted": true})
}

func (ctrl *AuthController) setAuthCookies(c fiber.Ctx, issued *sessions.IssuedSession) {
	now := time.Now().UTC()

	c.Cookie(&fiber.Cookie{
		Name:     middleware.SessionCookieName,
		Value:    issued.RawSession,
		Domain:   ctrl.Config.CookieDomain,
		Path:     "/",
		Expires:  issued.Session.ExpiresAt,
		HTTPOnly: true,
		Secure:   ctrl.Config.CookieSecure,
		SameSite: ctrl.Config.CookieSameSite,
	})
	c.Cookie(&fiber.Cookie{
		Name:     middleware.RefreshCookieName,
		Value:    issued.RawRefresh,
		Domain:   ctrl.Config.CookieDomain,
		Path:     "/api/v1/auth",
		Expires:  now.Add(ctrl.Config.RefreshTokenTTL),
		HTTPOnly: true,
		Secure:   ctrl.Config.CookieSecure,
		SameSite: ctrl.Config.CookieSameSite,
	})
	c.Cookie(&fiber.Cookie{
		Name:     middleware.CSRFCookieName,
		Value:    issued.Session.CSRFToken,
		Domain:   ctrl.Config.CookieDomain,
		Path:     "/",
		Expires:  issued.Session.ExpiresAt,
		HTTPOnly: false,
		Secure:   ctrl.Config.CookieSecure,
		SameSite: ctrl.Config.CookieSameSite,
	})
}

func (ctrl *AuthController) clearAuthCookies(c fiber.Ctx) {
	expired := time.Unix(0, 0).UTC()
	for _, spec := range []struct {
		name     string
		path     string
		httpOnly bool
	}{
		{middleware.SessionCookieName, "/", true},
		{middleware.RefreshCookieName, "/api/v1/auth", true},
		{middleware.CSRFCookieName, "/", false},
	} {
		c.Cookie(&fiber.Cookie{
			Name:     spec.name,
			Value:    "",
			Domain:   ctrl.Config.CookieDomain,
			Path:     spec.path,
			Expires:  expired,
			HTTPOnly: spec.httpOnly,
			Secure:   ctrl.Config.CookieSecure,
			SameSite: ctrl.Config.CookieSameSite,
		})
	}
}
