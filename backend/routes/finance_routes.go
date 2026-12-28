package routes

import (
	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

// SetupFinanceRoutes: kas agensi. Founder & Admin melihat dan mencatat; mengubah, menghapus,
// mengelola rekening (saldo awal), membatalkan pembayaran komisi, dan tutup buku hanya Founder.
func SetupFinanceRoutes(r *gin.Engine) {
	f := r.Group("/api/finance", middleware.RequireAuth, middleware.RequireAdmin)
	{
		f.GET("/meta", controllers.GetFinanceMeta)
		f.GET("/summary", controllers.GetFinanceSummary)
		f.GET("/projects", controllers.GetFinanceProjects)
		f.GET("/report", controllers.GetMonthlyReport)
		f.GET("/report/export", controllers.ExportMonthlyReport)

		f.GET("/locks", controllers.GetFinanceLocks)
		f.POST("/locks", middleware.RequireFounder, controllers.LockFinanceMonth)
		f.DELETE("/locks/:month", middleware.RequireFounder, controllers.UnlockFinanceMonth)

		f.GET("/accounts", controllers.GetFinanceAccounts)
		f.POST("/accounts", middleware.RequireFounder, controllers.CreateFinanceAccount)
		f.PUT("/accounts/:id", middleware.RequireFounder, controllers.UpdateFinanceAccount)
		f.DELETE("/accounts/:id", middleware.RequireFounder, controllers.DeleteFinanceAccount)

		f.GET("/transactions", controllers.GetFinanceTransactions)
		f.POST("/transactions", controllers.CreateFinanceTransaction)
		f.PUT("/transactions/:id", middleware.RequireFounder, controllers.UpdateFinanceTransaction)
		f.DELETE("/transactions/:id", middleware.RequireFounder, controllers.DeleteFinanceTransaction)
		f.GET("/transactions/:id/kuitansi", controllers.GetTransactionKuitansi)
		f.POST("/transactions/:id/receipt", controllers.UploadTransactionReceipt)
		f.DELETE("/transactions/:id/receipt", middleware.RequireFounder, controllers.DeleteTransactionReceipt)

		f.GET("/commissions", controllers.GetFinanceCommissions)
		f.POST("/commissions/:id/pay", controllers.PayCommission)
		f.POST("/commissions/:id/unpay", middleware.RequireFounder, controllers.UnpayCommission)
	}
}
