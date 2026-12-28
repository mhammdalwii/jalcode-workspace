package routes

import (
	"testing"

	"github.com/gin-gonic/gin"
)

// Gin panic saat route bentrok; test ini memastikan semua route bisa didaftarkan bersama.
func TestAllRoutesRegisterWithoutConflict(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	SetupTeamRoutes(r)
	SetupProjectRoutes(r)
	SetupAuthRoutes(r)
	SetupClientRoutes(r)
	SetupMenteeRoutes(r)
	SetupTaskRoutes(r)
	ContentRoutes(r)
	InvoiceRoutes(r)
	AgencyRoutes(r)
	DashboardRoutes(r)
	SetupPricelistRoutes(r)
	SetupCategoryRoutes(r)
	SetupMeetingRoutes(r)
	SetupNotificationRoutes(r)
	SetupSignatureRoutes(r)
	SetupFinanceRoutes(r)
	SetupQuotationRoutes(r)

	want := map[string]bool{
		"GET /api/tasks/:id/comments":                  false,
		"POST /api/tasks/:id/comments":                 false,
		"DELETE /api/tasks/:id/comments/:commentId":    false,
		"GET /api/notifications/":                      false,
		"POST /api/notifications/read-all":             false,
		"PATCH /api/notifications/:id/read":            false,
		"POST /api/projects/:id/signature-requests":    false,
		"GET /api/projects/:id/signature-requests":     false,
		"POST /api/signature-requests/:id/issuer-sign": false,
		"POST /api/public/sign/:token":                 false,
		"PUT /api/me/signature":                        false,
		"POST /api/auth/logout":                        false,
		"POST /api/auth/logout-all":                    false,
		"GET /api/contents/:id/comments":               false,
		"POST /api/contents/:id/comments":              false,
		"DELETE /api/contents/:id/comments/:commentId": false,
		"GET /api/finance/summary":                     false,
		"POST /api/finance/transactions":               false,
		"POST /api/finance/commissions/:id/pay":        false,
		"POST /api/finance/transactions/:id/receipt":   false,
	}
	for _, rt := range r.Routes() {
		key := rt.Method + " " + rt.Path
		if _, ok := want[key]; ok {
			want[key] = true
		}
	}
	for k, found := range want {
		if !found {
			t.Errorf("route %s tidak terdaftar", k)
		}
	}
}
