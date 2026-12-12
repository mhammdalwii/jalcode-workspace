package middleware

import (
	"net/http"
	"path"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// SecurityHeaders menambahkan header keamanan dasar untuk semua respons API.
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.Writer.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")

		// File unggahan selain gambar & PDF dipaksa diunduh, bukan dirender di browser,
		// sehingga file lama berisi HTML/SVG pun tidak bisa menjalankan script.
		if strings.HasPrefix(c.Request.URL.Path, "/uploads/") && !IsInlineSafeUpload(c.Request.URL.Path) {
			h.Set("Content-Disposition", "attachment")
		}
		c.Next()
	}
}

// Ekstensi yang boleh diunggah sebagai lampiran proyek. SVG/HTML sengaja tidak diizinkan
// karena bisa berisi script.
var allowedUploadExt = map[string]bool{
	".pdf": true, ".png": true, ".jpg": true, ".jpeg": true, ".webp": true, ".gif": true,
	".doc": true, ".docx": true, ".xls": true, ".xlsx": true, ".ppt": true, ".pptx": true,
	".csv": true, ".txt": true, ".zip": true, ".rar": true, ".fig": true,
}

var inlineSafeExt = map[string]bool{".pdf": true, ".png": true, ".jpg": true, ".jpeg": true, ".webp": true, ".gif": true}

// IsAllowedUpload mengecek ekstensi file unggahan (tidak peka huruf besar/kecil).
func IsAllowedUpload(filename string) bool {
	return allowedUploadExt[strings.ToLower(path.Ext(filename))]
}

// IsInlineSafeUpload: boleh ditampilkan langsung di browser (gambar & PDF).
func IsInlineSafeUpload(filename string) bool {
	return inlineSafeExt[strings.ToLower(path.Ext(filename))]
}

// --- Pembatas percobaan login ---

type loginAttempts struct {
	failures int
	resetAt  time.Time
}

type loginLimiter struct {
	mu       sync.Mutex
	attempts map[string]*loginAttempts
	max      int
	window   time.Duration
}

// LoginRateLimit memblokir sementara IP yang gagal login terlalu sering
// (default 10 kali gagal dalam 15 menit). Login yang berhasil menghapus hitungan.
func LoginRateLimit() gin.HandlerFunc {
	return newLoginLimiter(10, 15*time.Minute).handler
}

func newLoginLimiter(max int, window time.Duration) *loginLimiter {
	l := &loginLimiter{attempts: map[string]*loginAttempts{}, max: max, window: window}
	go l.cleanup()
	return l
}

func (l *loginLimiter) handler(c *gin.Context) {
	key := c.ClientIP()
	now := time.Now()

	l.mu.Lock()
	a := l.attempts[key]
	if a != nil && now.After(a.resetAt) {
		delete(l.attempts, key)
		a = nil
	}
	if a != nil && a.failures >= l.max {
		retry := int(time.Until(a.resetAt).Seconds()) + 1
		l.mu.Unlock()
		c.Header("Retry-After", strconv.Itoa(retry))
		c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
			"error": "Terlalu banyak percobaan login. Coba lagi dalam " + strconv.Itoa((retry+59)/60) + " menit.",
		})
		return
	}
	l.mu.Unlock()

	c.Next()

	l.mu.Lock()
	defer l.mu.Unlock()
	switch status := c.Writer.Status(); {
	case status == http.StatusUnauthorized:
		a = l.attempts[key]
		if a == nil {
			a = &loginAttempts{resetAt: now.Add(l.window)}
			l.attempts[key] = a
		}
		a.failures++
	case status >= 200 && status < 300:
		delete(l.attempts, key)
	}
}

func (l *loginLimiter) cleanup() {
	ticker := time.NewTicker(l.window)
	defer ticker.Stop()
	for range ticker.C {
		now := time.Now()
		l.mu.Lock()
		for k, a := range l.attempts {
			if now.After(a.resetAt) {
				delete(l.attempts, k)
			}
		}
		l.mu.Unlock()
	}
}
