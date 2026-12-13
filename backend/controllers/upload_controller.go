package controllers

import (
	"net/http"
	"os"
	"path/filepath"
	"time"

	"jalcode-api/filesign"

	"github.com/gin-gonic/gin"
)

// ServeUpload menyajikan file lampiran hanya jika link-nya bertanda tangan & belum kedaluwarsa.
// Link bertanda tangan diberikan API (lewat data proyek) kepada pengguna yang login.
func ServeUpload(c *gin.Context) {
	name := filesign.FileName("/uploads/" + c.Param("name"))
	if name == "" || !filesign.VerifyUpload(name, c.Query("exp"), c.Query("sig"), time.Now()) {
		c.String(http.StatusForbidden, "Link file tidak valid atau sudah kedaluwarsa. Buka ulang dari Jalcode Workspace.")
		return
	}
	path := filepath.Join("uploads", name)
	if _, err := os.Stat(path); err != nil {
		c.String(http.StatusNotFound, "File tidak ditemukan")
		return
	}
	// Jangan disimpan di cache bersama (proxy/CDN); browser pengguna boleh menyimpan sebentar.
	c.Header("Cache-Control", "private, max-age=3600")
	c.File(path)
}
