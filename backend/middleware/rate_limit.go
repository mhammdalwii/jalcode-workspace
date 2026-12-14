package middleware

import (
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// RequestRateLimit membatasi jumlah request per IP dalam satu jendela waktu. Dipakai endpoint publik
// (tanpa login) seperti halaman tanda tangan klien, agar token tidak bisa ditebak beruntun.
func RequestRateLimit(max int, window time.Duration) gin.HandlerFunc {
	type bucket struct {
		count   int
		resetAt time.Time
	}
	var mu sync.Mutex
	buckets := map[string]*bucket{}

	go func() {
		ticker := time.NewTicker(window)
		defer ticker.Stop()
		for range ticker.C {
			now := time.Now()
			mu.Lock()
			for k, b := range buckets {
				if now.After(b.resetAt) {
					delete(buckets, k)
				}
			}
			mu.Unlock()
		}
	}()

	return func(c *gin.Context) {
		key := c.ClientIP()
		now := time.Now()
		mu.Lock()
		b := buckets[key]
		if b == nil || now.After(b.resetAt) {
			b = &bucket{resetAt: now.Add(window)}
			buckets[key] = b
		}
		b.count++
		over := b.count > max
		retry := int(time.Until(b.resetAt).Seconds()) + 1
		mu.Unlock()

		if over {
			c.Header("Retry-After", strconv.Itoa(retry))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "Terlalu banyak permintaan. Coba lagi sebentar lagi."})
			return
		}
		c.Next()
	}
}
