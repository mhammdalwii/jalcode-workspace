package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

func InvoiceRoutes(r *gin.Engine) {
	invoiceGroup := r.Group("/api/invoices")
	invoiceGroup.Use(middleware.RequireAuth)
	{
		invoiceGroup.GET("/", middleware.RequireAdmin, controllers.GetInvoices)
		invoiceGroup.POST("/", middleware.RequireAdmin, controllers.CreateInvoice)
		invoiceGroup.POST("/termin", middleware.RequireAdmin, controllers.CreateTerminInvoices)
		invoiceGroup.POST("/:id/issue", middleware.RequireAdmin, controllers.IssueInvoice)
		invoiceGroup.PUT("/:id", middleware.RequireAdmin, controllers.UpdateInvoice)
		invoiceGroup.DELETE("/:id", middleware.RequireFounder, controllers.DeleteInvoice)
		invoiceGroup.GET("/:id/profit", middleware.RequireAdmin, controllers.GetProfitSharing)
		invoiceGroup.POST("/:id/profit", middleware.RequireFounder, controllers.SaveProfitSharing)
	}
}
