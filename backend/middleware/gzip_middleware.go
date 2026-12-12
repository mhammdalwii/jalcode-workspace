package middleware

import (
	"compress/gzip"
	"io"
	"net/http"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
)

// Pool writer gzip agar tidak mengalokasikan ulang buffer kompresi di setiap request.
var gzipWriterPool = sync.Pool{
	New: func() interface{} {
		w, _ := gzip.NewWriterLevel(io.Discard, gzip.DefaultCompression)
		return w
	},
}

type gzipResponseWriter struct {
	gin.ResponseWriter
	writer *gzip.Writer
}

func (g *gzipResponseWriter) WriteHeader(code int) {
	// Panjang konten berubah setelah dikompresi
	g.Header().Del("Content-Length")
	g.ResponseWriter.WriteHeader(code)
}

func (g *gzipResponseWriter) Write(data []byte) (int, error) {
	g.Header().Del("Content-Length")
	return g.writer.Write(data)
}

func (g *gzipResponseWriter) WriteString(s string) (int, error) {
	g.Header().Del("Content-Length")
	return g.writer.Write([]byte(s))
}

// Gzip mengompresi respons JSON API (biasanya 70-90% lebih kecil) bila browser mendukungnya.
// Hanya berlaku untuk rute /api/ dan dilewati untuk file unggahan (gambar/PDF sudah terkompresi).
func Gzip() gin.HandlerFunc {
	return func(c *gin.Context) {
		path := c.Request.URL.Path
		if c.Request.Method == http.MethodOptions ||
			!strings.HasPrefix(path, "/api/") ||
			strings.HasPrefix(path, "/api/docs") ||
			!strings.Contains(c.GetHeader("Accept-Encoding"), "gzip") {
			c.Next()
			return
		}

		gz := gzipWriterPool.Get().(*gzip.Writer)
		gz.Reset(c.Writer)

		c.Header("Content-Encoding", "gzip")
		c.Header("Vary", "Accept-Encoding")
		c.Writer = &gzipResponseWriter{ResponseWriter: c.Writer, writer: gz}

		defer func() {
			// Handler tidak menulis body sama sekali (mis. 204): jangan kirim footer gzip
			if c.Writer.Size() <= 0 {
				c.Header("Content-Encoding", "")
				c.Header("Vary", "")
				gz.Reset(io.Discard)
			}
			gz.Close()
			gzipWriterPool.Put(gz)
		}()

		c.Next()
	}
}
