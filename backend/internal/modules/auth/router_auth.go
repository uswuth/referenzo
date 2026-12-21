package auth

import "github.com/gofiber/fiber/v3"

func RegisterRoutes(router fiber.Router, ctrl *AuthController, authMiddleware, rateLimit fiber.Handler) {
	group := router.Group("/auth")

	group.Post("/register", rateLimit, ctrl.Register)
	group.Post("/login", rateLimit, ctrl.Login)
	group.Post("/refresh", rateLimit, ctrl.Refresh)
	group.Post("/verify-email", rateLimit, ctrl.VerifyEmail)
	group.Post("/resend-verification", rateLimit, ctrl.ResendVerification)
	group.Post("/forgot-password", rateLimit, ctrl.ForgotPassword)
	group.Post("/reset-password", rateLimit, ctrl.ResetPassword)

	group.Post("/logout", authMiddleware, ctrl.Logout)
	group.Post("/logout-all", authMiddleware, ctrl.LogoutAll)
	group.Post("/change-email", authMiddleware, ctrl.ChangeEmail)
	group.Post("/deactivate", authMiddleware, ctrl.Deactivate)
	group.Delete("/account", authMiddleware, ctrl.DeleteAccount)
}
