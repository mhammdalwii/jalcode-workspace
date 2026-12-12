package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

func SetupProjectRoutes(r *gin.Engine) {
projectGroup := r.Group("/api/projects", middleware.RequireAuth)
	{
		projectGroup.GET("/", controllers.GetProjects)
		projectGroup.GET("/:id", controllers.GetProjectByID)
		projectGroup.PUT("/:id", controllers.UpdateProject) 
		projectGroup.POST("/", middleware.RequireRoles("Founder", "Admin"), controllers.CreateProject)
		projectGroup.POST("/:id/attachments", controllers.UploadAttachment)
		projectGroup.DELETE("/:id", middleware.RequireRoles("Founder", "Admin"), controllers.DeleteProject)
		projectGroup.GET("/:id/requirement", controllers.GetRequirement)
		projectGroup.POST("/:id/requirement", controllers.SaveRequirement)
		r.DELETE("/api/attachments/:id", middleware.RequireAuth, controllers.DeleteAttachment)
		r.GET("/api/activities/", middleware.RequireAuth, middleware.RequireAdmin, controllers.GetActivities)
	}
}

