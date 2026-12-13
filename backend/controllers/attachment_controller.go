package controllers

import (
	"fmt"
	"jalcode-api/config"
	"jalcode-api/filesign"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// @Summary Upload file ke proyek
// @Description Mengunggah file lampiran untuk proyek tertentu
// @Tags Attachments
// @Accept multipart/form-data
// @Produce json
// @Param id path string true "ID Proyek"
// @Param file formData file true "File Upload"
// @Success 201 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/projects/{id}/attachments [post]
func UploadAttachment(c *gin.Context) {
	projectIDStr := c.Param("id")
	projectID, _ := strconv.ParseUint(projectIDStr, 10, 32)
	if !ensureProjectAccess(c, uint(projectID)) {
		return
	}

	// Tangkap file dari request
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File tidak ditemukan dalam request"})
		return
	}

	const MaxFileSize = 5 << 20
	if file.Size > MaxFileSize {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "Ukuran file terlalu besar! Maksimal 5 MB."})
		return
	}

	// Hanya dokumen/gambar umum. HTML/SVG/script ditolak agar tidak bisa dipakai untuk XSS.
	if !middleware.IsAllowedUpload(file.Filename) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tipe file tidak diizinkan. Gunakan PDF, gambar, dokumen Office, CSV/TXT, atau ZIP."})
		return
	}

	// Buat nama file acak (nama asli hanya disimpan sebagai label)
	ext := strings.ToLower(filepath.Ext(file.Filename))
	newFileName := fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)
	savePath := filepath.Join("uploads", newFileName)

	// Simpan file ke folder lokal "uploads" di dalam kontainer
	if err := c.SaveUploadedFile(file, savePath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan file ke server"})
		return
	}

	// Otomatis Lingkungan (Lokal vs Produksi)
	baseURL := os.Getenv("BASE_URL")
	if baseURL == "" {
		baseURL = "http://localhost:8080"
	}

	// Simpan catatan ke Database dengan URL yang dinamis
	attachment := models.Attachment{
		ProjectID: uint(projectID),
		FileName:  file.Filename,
		FileURL:   baseURL + "/uploads/" + newFileName,
		FileType:  ext,
	}

	config.DB.Create(&attachment)
	attachment.FileURL = filesign.SignUploadURL(attachment.FileURL, time.Now())
	c.JSON(http.StatusCreated, gin.H{"message": "File berhasil diunggah", "data": attachment})
}

// @Summary Hapus file lampiran
// @Tags Attachments
// @Produce json
// @Param id path string true "ID Attachment"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/attachments/{id} [delete]
func DeleteAttachment(c *gin.Context) {
	id := c.Param("id")
	var attachment models.Attachment

	if err := config.DB.First(&attachment, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "File tidak ditemukan"})
		return
	}

	if !ensureProjectAccess(c, attachment.ProjectID) {
		return
	}

	// Hapus catatan dari Database, lalu file fisiknya (agar tidak tertinggal di server)
	if err := config.DB.Delete(&attachment).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus file"})
		return
	}
	if name := filesign.FileName(attachment.FileURL); name != "" {
		_ = os.Remove(filepath.Join("uploads", name))
	}

	c.JSON(http.StatusOK, gin.H{"message": "File berhasil dihapus dari proyek"})
}
