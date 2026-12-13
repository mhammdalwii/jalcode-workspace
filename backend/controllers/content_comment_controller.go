package controllers

import (
	"net/http"
	"strconv"
	"strings"

	"jalcode-api/config"
	"jalcode-api/dto"
	"jalcode-api/middleware"
	"jalcode-api/models"

	"github.com/gin-gonic/gin"
)

// Aturan komentar konten:
//   - Melihat & menulis: semua pengguna yang login. Kalender konten dikerjakan bersama seluruh tim,
//     jadi siapa pun boleh memberi masukan pada ide atau desain.
//   - Menghapus: penulisnya sendiri atau Admin.

func contentCommentJSON(cm models.ContentComment, author *models.TeamMember) gin.H {
	return gin.H{
		"id": cm.ID, "content_id": cm.ContentID, "author_id": cm.AuthorID,
		"author": memberSummary(author), "body": cm.Body, "created_at": cm.CreatedAt,
	}
}

func commentPreview(body string) string {
	if r := []rune(body); len(r) > 120 {
		return string(r[:120]) + "…"
	}
	return body
}

// saveContentComment menyimpan komentar. notify=true memberi tahu pembuat, PIC, dan siapa pun yang
// pernah berkomentar; notify=false untuk komentar yang menyertai aksi lain yang sudah punya
// notifikasinya sendiri (alasan penolakan/revisi).
func saveContentComment(content models.ContentPlan, authorID uint, body string, notify bool) (models.ContentComment, error) {
	var author *uint
	if authorID != 0 {
		author = &authorID
	}
	cm := models.ContentComment{ContentID: content.ID, AuthorID: author, Body: body}
	if err := config.DB.Create(&cm).Error; err != nil {
		return cm, err
	}
	if notify {
		var previous []uint
		config.DB.Model(&models.ContentComment{}).Where("content_id = ? AND author_id IS NOT NULL", content.ID).Distinct().Pluck("author_id", &previous)
		ids := []*uint{content.CreatedByID}
		for i := range content.PICs {
			ids = append(ids, &content.PICs[i].ID)
		}
		for i := range previous {
			ids = append(ids, &previous[i])
		}
		notifyContent(recipientsExcept(authorID, ids...), authorID, models.NotifContentComment,
			memberName(authorID)+" berkomentar di \""+content.Title+"\"", commentPreview(body), content.ID)
	}
	return cm, nil
}

// @Summary Komentar konten
// @Tags Contents
// @Produce json
// @Param id path int true "ID Konten"
// @Security BearerAuth
// @Router /api/contents/{id}/comments [get]
func GetContentComments(c *gin.Context) {
	var content models.ContentPlan
	if err := config.DB.Select("id").First(&content, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Konten tidak ditemukan"})
		return
	}
	var comments []models.ContentComment
	if err := config.DB.Preload("Author").Where("content_id = ?", content.ID).Order("created_at asc").Find(&comments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil komentar"})
		return
	}
	data := make([]gin.H, 0, len(comments))
	for _, cm := range comments {
		data = append(data, contentCommentJSON(cm, cm.Author))
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"data": data})
}

// @Summary Tulis komentar di konten
// @Tags Contents
// @Accept json
// @Produce json
// @Param id path int true "ID Konten"
// @Param body body dto.TaskCommentRequest true "Isi komentar"
// @Security BearerAuth
// @Router /api/contents/{id}/comments [post]
func CreateContentComment(c *gin.Context) {
	var content models.ContentPlan
	if err := config.DB.Preload("PICs").First(&content, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Konten tidak ditemukan"})
		return
	}
	var req dto.TaskCommentRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Body) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Komentar wajib diisi (maks. 2000 karakter)"})
		return
	}

	uid := middleware.CurrentUserID(c)
	cm, err := saveContentComment(content, uid, strings.TrimSpace(req.Body), true)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan komentar"})
		return
	}
	var author models.TeamMember
	config.DB.Select("id", "name", "role").First(&author, uid)
	c.JSON(http.StatusCreated, gin.H{"message": "Komentar terkirim", "data": contentCommentJSON(cm, &author)})
}

// @Summary Hapus komentar konten
// @Tags Contents
// @Produce json
// @Param id path int true "ID Konten"
// @Param commentId path int true "ID Komentar"
// @Security BearerAuth
// @Router /api/contents/{id}/comments/{commentId} [delete]
func DeleteContentComment(c *gin.Context) {
	contentID, err1 := strconv.ParseUint(c.Param("id"), 10, 64)
	commentID, err2 := strconv.ParseUint(c.Param("commentId"), 10, 64)
	if err1 != nil || err2 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}
	var cm models.ContentComment
	if err := config.DB.Where("id = ? AND content_id = ?", commentID, contentID).First(&cm).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Komentar tidak ditemukan"})
		return
	}
	uid := middleware.CurrentUserID(c)
	if !isAdmin(c) && (cm.AuthorID == nil || *cm.AuthorID != uid) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya penulis komentar atau Admin yang dapat menghapusnya"})
		return
	}
	if err := config.DB.Delete(&cm).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus komentar"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Komentar dihapus"})
}
