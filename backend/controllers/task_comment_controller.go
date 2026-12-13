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

// Aturan komentar:
//   - Melihat: semua pengguna yang login (sama seperti melihat tugas).
//   - Menulis: siapa pun yang boleh mengubah status tugas (Admin, pemberi tugas,
//     penanggung jawab, anggota tim proyek).
//   - Menghapus: penulisnya sendiri atau Admin.

func commentJSON(cm models.TaskComment, author *models.TeamMember) gin.H {
	return gin.H{
		"id": cm.ID, "task_id": cm.TaskID, "author_id": cm.AuthorID,
		"author": memberSummary(author), "body": cm.Body, "created_at": cm.CreatedAt,
	}
}

// saveTaskComment menyimpan komentar dan memberi tahu orang yang terlibat di tugas:
// penanggung jawab, pemberi tugas, dan siapa pun yang pernah berkomentar.
// notify=false dipakai saat komentar adalah bagian dari aksi lain yang sudah punya notifikasinya
// sendiri (mis. alasan tugas dikembalikan).
func saveTaskComment(task models.Task, authorID uint, body string, notify bool) (models.TaskComment, error) {
	var author *uint
	if authorID != 0 {
		author = &authorID
	}
	cm := models.TaskComment{TaskID: task.ID, AuthorID: author, Body: body}
	if err := config.DB.Create(&cm).Error; err != nil {
		return cm, err
	}
	if notify {
		var previous []uint
		config.DB.Model(&models.TaskComment{}).Where("task_id = ? AND author_id IS NOT NULL", task.ID).Distinct().Pluck("author_id", &previous)
		ids := []*uint{task.AssigneeID, task.CreatedByID}
		for i := range previous {
			ids = append(ids, &previous[i])
		}
		preview := body
		if r := []rune(preview); len(r) > 120 {
			preview = string(r[:120]) + "…"
		}
		notifyTask(recipientsExcept(authorID, ids...), authorID, models.NotifTaskComment,
			memberName(authorID)+" berkomentar di \""+task.Title+"\"", preview, task)
	}
	return cm, nil
}

// @Summary Komentar tugas
// @Tags Tasks
// @Produce json
// @Param id path int true "ID Tugas"
// @Security BearerAuth
// @Router /api/tasks/{id}/comments [get]
func GetTaskComments(c *gin.Context) {
	task, err := loadTask(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tugas tidak ditemukan"})
		return
	}
	var comments []models.TaskComment
	if err := config.DB.Preload("Author").Where("task_id = ?", task.ID).Order("created_at asc").Find(&comments).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil komentar"})
		return
	}
	data := make([]gin.H, 0, len(comments))
	for _, cm := range comments {
		data = append(data, commentJSON(cm, cm.Author))
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

// @Summary Tulis komentar di tugas
// @Tags Tasks
// @Accept json
// @Produce json
// @Param id path int true "ID Tugas"
// @Param body body dto.TaskCommentRequest true "Isi komentar"
// @Security BearerAuth
// @Router /api/tasks/{id}/comments [post]
func CreateTaskComment(c *gin.Context) {
	task, err := loadTask(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tugas tidak ditemukan"})
		return
	}
	if !canUpdateTaskStatus(c, task) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya tim proyek atau Admin yang dapat berkomentar di tugas ini"})
		return
	}
	var req dto.TaskCommentRequest
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Body) == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Komentar wajib diisi (maks. 2000 karakter)"})
		return
	}

	uid := middleware.CurrentUserID(c)
	cm, err := saveTaskComment(task, uid, strings.TrimSpace(req.Body), true)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan komentar"})
		return
	}
	var author models.TeamMember
	config.DB.Select("id", "name", "role").First(&author, uid)
	c.JSON(http.StatusCreated, gin.H{"message": "Komentar terkirim", "data": commentJSON(cm, &author)})
}

// @Summary Hapus komentar tugas
// @Tags Tasks
// @Produce json
// @Param id path int true "ID Tugas"
// @Param commentId path int true "ID Komentar"
// @Security BearerAuth
// @Router /api/tasks/{id}/comments/{commentId} [delete]
func DeleteTaskComment(c *gin.Context) {
	taskID, err1 := strconv.ParseUint(c.Param("id"), 10, 64)
	commentID, err2 := strconv.ParseUint(c.Param("commentId"), 10, 64)
	if err1 != nil || err2 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}
	var cm models.TaskComment
	if err := config.DB.Where("id = ? AND task_id = ?", commentID, taskID).First(&cm).Error; err != nil {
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
