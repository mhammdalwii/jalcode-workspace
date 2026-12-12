package middleware

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

// Peran yang boleh mengelola data (CRUD penuh).
const (
	RoleFounder = "Founder"
	RoleAdmin   = "Admin"
)

// CurrentRole mengambil role pengguna dari token yang sudah divalidasi RequireAuth.
func CurrentRole(c *gin.Context) string {
	if v, ok := c.Get("role"); ok {
		if role, ok := v.(string); ok {
			return role
		}
	}
	return ""
}

// CurrentUserID mengambil ID pengguna dari token yang sudah divalidasi RequireAuth.
func CurrentUserID(c *gin.Context) uint {
	v, _ := c.Get("id")
	switch id := v.(type) {
	case float64:
		return uint(id)
	case uint:
		return id
	case int:
		return uint(id)
	}
	return 0
}

func RequireRoles(allowedRoles ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		userRole := CurrentRole(c)
		if userRole == "" {
			c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Akses ditolak: Data jabatan tidak ditemukan!"})
			return
		}

		for _, allowedRole := range allowedRoles {
			if userRole == allowedRole {
				c.Next()
				return
			}
		}

		c.AbortWithStatusJSON(http.StatusForbidden, gin.H{
			"error": "Akses ditolak! Jabatan Anda (" + userRole + ") tidak memiliki izin untuk tindakan ini.",
		})
	}
}

// RequireAdmin = hanya Founder atau Admin.
var RequireAdmin = RequireRoles(RoleFounder, RoleAdmin)
