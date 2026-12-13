package controllers

import (
	"context"
	"net/http"
	"time"

	"jalcode-api/config"

	"github.com/gin-gonic/gin"
)

// HealthCheck godoc
// @Summary      Cek kesehatan server
// @Description  Untuk pemantau uptime dan deploy. 200 jika database bisa dihubungi, 503 jika tidak. Redis bersifat opsional (cache), jadi hanya dilaporkan.
// @Tags         Health
// @Produce      json
// @Success      200  {object}  map[string]string
// @Failure      503  {object}  map[string]string
// @Router       /api/health [get]
func HealthCheck(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Second)
	defer cancel()

	database := "ok"
	if config.DB == nil {
		database = "down"
	} else if sqlDB, err := config.DB.DB(); err != nil || sqlDB.PingContext(ctx) != nil {
		database = "down"
	}

	cache := "ok"
	if config.RDB == nil || config.RDB.Ping(ctx).Err() != nil {
		cache = "down"
	}

	status, code := "ok", http.StatusOK
	if database != "ok" {
		status, code = "down", http.StatusServiceUnavailable
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(code, gin.H{"status": status, "database": database, "redis": cache})
}
