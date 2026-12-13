package controllers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"jalcode-api/config"

	"github.com/gin-gonic/gin"
)

func TestHealthCheckWithoutDatabase(t *testing.T) {
	gin.SetMode(gin.TestMode)
	prevDB, prevRDB := config.DB, config.RDB
	config.DB, config.RDB = nil, nil
	defer func() { config.DB, config.RDB = prevDB, prevRDB }()

	r := gin.New()
	r.GET("/api/health", HealthCheck)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/health", nil))

	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("tanpa database harus 503, dapat %d", w.Code)
	}
	var body map[string]string
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["status"] != "down" || body["database"] != "down" || body["redis"] != "down" {
		t.Fatalf("isi respons tidak sesuai: %v", body)
	}
}
