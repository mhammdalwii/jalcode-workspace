package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

func SetupAuthRoutes(r *gin.Engine) {
	authGroup := r.Group("/api/auth")
	{
		// Rute Publik (Tidak butuh token JWT). Login dibatasi percobaannya per IP.
		authGroup.POST("/login", middleware.LoginRateLimit(), controllers.Login)
		authGroup.POST("/refresh", controllers.RefreshToken)
		// Publik: access token bisa sudah habis saat logout; sesi dikenali dari refresh token.
		authGroup.POST("/logout", controllers.Logout)

		// Rute Privat (Wajib membawa token JWT)
		protected := authGroup.Group("/")
		protected.Use(middleware.RequireAuth)
		{
			protected.PUT("/update-password", controllers.UpdatePassword)
			protected.POST("/logout-all", controllers.LogoutAll)
			// Dulu publik: siapa pun bisa mendaftar sebagai Founder. Kini hanya Founder.
			protected.POST("/register", middleware.RequireRoles(middleware.RoleFounder), controllers.Register)
		}
	}
}
