package routes

import (
	"time"

	"jalcode-api/controllers"
	"jalcode-api/middleware"

	"github.com/gin-gonic/gin"
)

// SetupSignatureRoutes: tanda tangan tersimpan, link tanda tangan dokumen proyek, dan halaman publik klien.
func SetupSignatureRoutes(r *gin.Engine) {
	me := r.Group("/api/me", middleware.RequireAuth)
	{
		me.GET("/signature", controllers.GetMySignature)
		me.PUT("/signature", controllers.SaveMySignature)
		me.DELETE("/signature", controllers.DeleteMySignature)
	}

	r.GET("/api/projects/:id/signature-requests", middleware.RequireAuth, controllers.ListSignatureRequests)
	r.POST("/api/projects/:id/signature-requests", middleware.RequireAuth, middleware.RequireAdmin, controllers.CreateSignatureRequest)

	requests := r.Group("/api/signature-requests", middleware.RequireAuth)
	{
		requests.POST("/:id/cancel", middleware.RequireAdmin, controllers.CancelSignatureRequest)
		// Hak (hanya penanda tangan dokumen) diperiksa di controller
		requests.POST("/:id/issuer-sign", controllers.IssuerSignRequest)
	}

	// Publik: klien tidak login, cukup memegang link. Dibatasi per IP agar token tidak bisa ditebak beruntun.
	public := r.Group("/api/public/sign", middleware.RequestRateLimit(60, time.Minute))
	{
		public.GET("/:token", controllers.GetPublicSignature)
		public.POST("/:token", controllers.SubmitPublicSignature)
	}
}
