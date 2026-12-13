package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

func SetupTaskRoutes(r *gin.Engine) {
	taskGroup := r.Group("/api/tasks", middleware.RequireAuth)
	{
		taskGroup.GET("/", controllers.GetTasks)
		taskGroup.POST("/", controllers.CreateTask)
		taskGroup.PUT("/:id", controllers.UpdateTask)
		taskGroup.PATCH("/:id/status", controllers.UpdateTaskStatus)
		taskGroup.DELETE("/:id", controllers.DeleteTask)

		taskGroup.GET("/:id/comments", controllers.GetTaskComments)
		taskGroup.POST("/:id/comments", controllers.CreateTaskComment)
		taskGroup.DELETE("/:id/comments/:commentId", controllers.DeleteTaskComment)
	}
}

func SetupNotificationRoutes(r *gin.Engine) {
	group := r.Group("/api/notifications", middleware.RequireAuth)
	{
		group.GET("/", controllers.GetNotifications)
		group.POST("/read-all", controllers.MarkAllNotificationsRead)
		group.PATCH("/:id/read", controllers.MarkNotificationRead)
	}
}
