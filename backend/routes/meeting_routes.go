package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

func SetupMeetingRoutes(r *gin.Engine) {
	// Sebelumnya rute ini terbuka tanpa login. Sekarang wajib token; perubahan hanya Admin/Founder
	// (sama dengan yang ditampilkan di UI).
	meetingGroup := r.Group("/api/meetings", middleware.RequireAuth)
	{
		meetingGroup.GET("/", controllers.GetMeetings)
		meetingGroup.POST("/", middleware.RequireAdmin, controllers.CreateMeeting)
		meetingGroup.DELETE("/:id", middleware.RequireAdmin, controllers.DeleteMeeting)
		meetingGroup.PUT("/:id", middleware.RequireAdmin, controllers.UpdateMeeting)
		// Rute khusus untuk membalik status checklist Action Item
		// Admin, atau Member yang menjadi PIC action item tsb (dicek di controller)
		meetingGroup.PATCH("/actions/:action_id/status", controllers.ToggleActionItem)
	}
}
