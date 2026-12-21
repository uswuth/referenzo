package auth

type RegisterRequest struct {
	FullName    string `json:"full_name" validate:"required,min=2,max=120"`
	DisplayName string `json:"display_name" validate:"max=80"`
	Email       string `json:"email" validate:"required,email,max=255"`
	Password    string `json:"password" validate:"required,min=8,max=128"`
}

type LoginRequest struct {
	Email    string `json:"email" validate:"required,email"`
	Password string `json:"password" validate:"required"`
}

type VerifyEmailRequest struct {
	Token string `json:"token" validate:"required"`
}

type ResendVerificationRequest struct {
	Email string `json:"email" validate:"required,email"`
}

type ForgotPasswordRequest struct {
	Email string `json:"email" validate:"required,email"`
}

type ResetPasswordRequest struct {
	Token       string `json:"token" validate:"required"`
	NewPassword string `json:"new_password" validate:"required,min=8,max=128"`
}

type ChangeEmailRequest struct {
	NewEmail string `json:"new_email" validate:"required,email,max=255"`
}

type RegisterResponse struct {
	UserID                    string `json:"user_id"`
	EmailVerificationRequired bool   `json:"email_verification_required"`
}

type AuthResponse struct {
	UserID    string `json:"user_id"`
	SessionID string `json:"session_id"`
}
