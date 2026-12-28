package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

// SetupQuotationRoutes: pipeline penawaran harga dan template tugas (Founder & Admin).
// Menghapus penawaran hanya Founder.
func SetupQuotationRoutes(r *gin.Engine) {
	q := r.Group("/api/quotations", middleware.RequireAuth, middleware.RequireAdmin)
	{
		q.GET("", controllers.GetQuotations)
		q.POST("", controllers.CreateQuotation)
		q.GET("/:id", controllers.GetQuotation)
		q.PUT("/:id", controllers.UpdateQuotation)
		q.POST("/:id/status", controllers.UpdateQuotationStatus)
		q.DELETE("/:id", middleware.RequireFounder, controllers.DeleteQuotation)
	}

	t := r.Group("/api/task-templates", middleware.RequireAuth, middleware.RequireAdmin)
	{
		t.GET("", controllers.GetTaskTemplates)
		t.POST("", controllers.CreateTaskTemplate)
		t.PUT("/:id", controllers.UpdateTaskTemplate)
		t.DELETE("/:id", controllers.DeleteTaskTemplate)
		t.POST("/:id/apply", controllers.ApplyTaskTemplate)
	}
}
