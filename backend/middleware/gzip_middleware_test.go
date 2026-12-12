package middleware

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func newGzipRouter() *gin.Engine {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(Gzip())
	r.GET("/api/data", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"data": strings.Repeat("jalcode ", 500)})
	})
	r.GET("/api/empty", func(c *gin.Context) { c.Status(http.StatusNoContent) })
	r.GET("/uploads/file.txt", func(c *gin.Context) { c.String(http.StatusOK, "plain") })
	return r
}

func TestGzipCompressesAPIResponse(t *testing.T) {
	r := newGzipRouter()
	req := httptest.NewRequest(http.MethodGet, "/api/data", nil)
	req.Header.Set("Accept-Encoding", "gzip, deflate, br")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if got := w.Header().Get("Content-Encoding"); got != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", got)
	}
	zr, err := gzip.NewReader(w.Body)
	if err != nil {
		t.Fatalf("body is not valid gzip: %v", err)
	}
	body, _ := io.ReadAll(zr)
	if !strings.Contains(string(body), `"data":"jalcode jalcode`) {
		t.Fatalf("unexpected decompressed body: %.80s", body)
	}
	if len(body) <= w.Body.Len() {
		t.Fatalf("expected compression, raw=%d compressed=%d", len(body), w.Body.Len())
	}
}

func TestGzipSkipsWithoutAcceptEncoding(t *testing.T) {
	r := newGzipRouter()
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/api/data", nil))
	if w.Header().Get("Content-Encoding") != "" {
		t.Fatal("should not gzip when client does not accept it")
	}
	if !strings.HasPrefix(w.Body.String(), `{"data":`) {
		t.Fatalf("unexpected body: %.40s", w.Body.String())
	}
}

func TestGzipSkipsNonAPIAndEmptyBodies(t *testing.T) {
	r := newGzipRouter()
	for _, path := range []string{"/uploads/file.txt", "/api/empty"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		req.Header.Set("Accept-Encoding", "gzip")
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		if path == "/api/empty" && w.Body.Len() != 0 {
			t.Fatalf("%s: expected empty body, got %d bytes", path, w.Body.Len())
		}
		if path == "/uploads/file.txt" && (w.Header().Get("Content-Encoding") != "" || w.Body.String() != "plain") {
			t.Fatalf("%s: should not be gzipped", path)
		}
	}
}
