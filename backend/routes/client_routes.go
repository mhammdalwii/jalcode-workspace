package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

func SetupClientRoutes(r *gin.Engine) {
	clientGroup := r.Group("/api/clients", middleware.RequireAuth)
	{
		clientGroup.GET("/", controllers.GetClients)
		clientGroup.POST("/", middleware.RequireRoles("Founder", "Admin"), controllers.CreateClient)
		clientGroup.PUT("/:id", middleware.RequireRoles("Founder", "Admin"), controllers.UpdateClient)
		clientGroup.DELETE("/:id", middleware.RequireRoles("Founder", "Admin"), controllers.DeleteClient)
		// Brankas kredensial (password akun klien): hanya Admin/Founder, sama seperti di UI.
		clientGroup.POST("/:client_id/credentials", middleware.RequireAdmin, controllers.CreateCredential)
		r.DELETE("/api/credentials/:id", middleware.RequireAuth, middleware.RequireAdmin, controllers.DeleteCredential)
		clientGroup.GET("/:client_id/credentials", middleware.RequireAdmin, controllers.GetCredentials)
	}
}
