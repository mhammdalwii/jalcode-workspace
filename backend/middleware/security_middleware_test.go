package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
)

func TestUploadAllowlist(t *testing.T) {
	cases := map[string]bool{
		"kontrak.PDF": true, "logo.png": true, "brief.docx": true, "data.csv": true,
		"xss.html": false, "icon.svg": false, "shell.php": false, "noext": false, "a.js": false,
	}
	for name, want := range cases {
		if got := IsAllowedUpload(name); got != want {
			t.Errorf("IsAllowedUpload(%q) = %v, want %v", name, got, want)
		}
	}
}

func TestSecurityHeadersForceDownloadForUnsafeUploads(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(SecurityHeaders())
	r.GET("/uploads/:f", func(c *gin.Context) { c.String(http.StatusOK, "x") })

	for path, wantAttachment := range map[string]bool{"/uploads/a.html": true, "/uploads/a.png": false, "/uploads/a.pdf": false} {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		if got := w.Header().Get("Content-Disposition") == "attachment"; got != wantAttachment {
			t.Errorf("%s: attachment=%v, want %v", path, got, wantAttachment)
		}
		if w.Header().Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s: nosniff header missing", path)
		}
	}
}

func TestLoginLimiterBlocksAfterFailuresAndResetsOnSuccess(t *testing.T) {
	gin.SetMode(gin.TestMode)
	status := http.StatusUnauthorized
	l := &loginLimiter{attempts: map[string]*loginAttempts{}, max: 3, window: time.Minute}
	r := gin.New()
	r.POST("/login", l.handler, func(c *gin.Context) { c.Status(status) })

	do := func() int {
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/login", nil))
		return w.Code
	}

	for i := 0; i < 3; i++ {
		if code := do(); code != http.StatusUnauthorized {
			t.Fatalf("attempt %d: got %d, want 401", i+1, code)
		}
	}
	if code := do(); code != http.StatusTooManyRequests {
		t.Fatalf("after max failures: got %d, want 429", code)
	}

	// Setelah jendela waktu lewat, boleh mencoba lagi; login sukses menghapus hitungan.
	l.attempts["192.0.2.1"].resetAt = time.Now().Add(-time.Second)
	status = http.StatusOK
	if code := do(); code != http.StatusOK {
		t.Fatalf("after window: got %d, want 200", code)
	}
	if len(l.attempts) != 0 {
		t.Fatalf("success should clear attempts, got %v", l.attempts)
	}
}

func TestRequireRoles(t *testing.T) {
	gin.SetMode(gin.TestMode)
	for role, want := range map[string]int{"Founder": 200, "Admin": 200, "Visual Designer": 403, "": 401} {
		r := gin.New()
		r.GET("/x", func(c *gin.Context) {
			if role != "" {
				c.Set("role", role)
			}
		}, RequireAdmin, func(c *gin.Context) { c.Status(http.StatusOK) })
		w := httptest.NewRecorder()
		r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/x", nil))
		if w.Code != want {
			t.Errorf("role %q: got %d, want %d", role, w.Code, want)
		}
	}
}
