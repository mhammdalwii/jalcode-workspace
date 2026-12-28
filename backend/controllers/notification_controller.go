package controllers

import (
	"log"
	"net/http"
	"strconv"
	"time"

	"jalcode-api/config"
	"jalcode-api/middleware"
	"jalcode-api/models"

	"github.com/gin-gonic/gin"
)

// ---------------------------------------------------------------------------
// Membuat notifikasi
// ---------------------------------------------------------------------------

// recipientsExcept mengembalikan daftar penerima unik tanpa pelaku (orang tidak diberi notifikasi
// atas tindakannya sendiri) dan tanpa nilai kosong.
func recipientsExcept(actorID uint, ids ...*uint) []uint {
	seen := map[uint]bool{}
	out := []uint{}
	for _, id := range ids {
		if id == nil || *id == 0 || *id == actorID || seen[*id] {
			continue
		}
		seen[*id] = true
		out = append(out, *id)
	}
	return out
}

// notifyTask membuat satu notifikasi untuk setiap penerima. Kegagalan hanya dicatat di log:
// notifikasi tidak boleh menggagalkan aksi utamanya.
func notifyTask(recipients []uint, actorID uint, kind, title, body string, task models.Task) {
	if len(recipients) == 0 {
		return
	}
	var actor *uint
	if actorID != 0 {
		actor = &actorID
	}
	taskID, projectID := task.ID, task.ProjectID
	rows := make([]models.Notification, 0, len(recipients))
	for _, uid := range recipients {
		rows = append(rows, models.Notification{
			UserID: uid, ActorID: actor, Type: kind, Title: title, Body: body,
			TaskID: &taskID, ProjectID: &projectID,
		})
	}
	if err := config.DB.Create(&rows).Error; err != nil {
		log.Println("⚠️  Gagal membuat notifikasi:", err)
	}
}

// memberName mengambil nama anggota untuk teks notifikasi.
func memberName(id uint) string {
	if id == 0 {
		return "Seseorang"
	}
	var m models.TeamMember
	if err := config.DB.Select("id", "name").First(&m, id).Error; err != nil || m.Name == "" {
		return "Seseorang"
	}
	return m.Name
}

func projectTitle(id uint) string {
	var p models.Project
	if err := config.DB.Select("id", "title").First(&p, id).Error; err != nil {
		return ""
	}
	return p.Title
}

// taskLine: "Judul tugas · Nama proyek" untuk isi notifikasi.
func taskLine(task models.Task) string {
	if p := projectTitle(task.ProjectID); p != "" {
		return task.Title + " · " + p
	}
	return task.Title
}

// ---------------------------------------------------------------------------
// Endpoint
// ---------------------------------------------------------------------------

// @Summary Notifikasi saya
// @Description 30 notifikasi terbaru milik pengguna yang login, beserta jumlah yang belum dibaca.
// @Tags Notifications
// @Produce json
// @Security BearerAuth
// @Router /api/notifications [get]
func GetNotifications(c *gin.Context) {
	uid := middleware.CurrentUserID(c)

	var items []models.Notification
	if err := config.DB.Where("user_id = ?", uid).Order("created_at desc").Limit(30).Find(&items).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil notifikasi"})
		return
	}
	var unread int64
	config.DB.Model(&models.Notification{}).Where("user_id = ? AND read_at IS NULL", uid).Count(&unread)

	// Nama pelaku diambil sekali jalan
	actorIDs := []uint{}
	for _, n := range items {
		if n.ActorID != nil {
			actorIDs = append(actorIDs, *n.ActorID)
		}
	}
	names := map[uint]string{}
	if len(actorIDs) > 0 {
		var members []models.TeamMember
		config.DB.Select("id", "name").Where("id IN ?", actorIDs).Find(&members)
		for _, m := range members {
			names[m.ID] = m.Name
		}
	}

	data := make([]gin.H, 0, len(items))
	for _, n := range items {
		var actor gin.H
		if n.ActorID != nil {
			if name, ok := names[*n.ActorID]; ok {
				actor = gin.H{"id": *n.ActorID, "name": name}
			}
		}
		data = append(data, gin.H{
			"id": n.ID, "type": n.Type, "title": n.Title, "body": n.Body,
			"task_id": n.TaskID, "project_id": n.ProjectID, "content_id": n.ContentID, "invoice_id": n.InvoiceID, "quotation_id": n.QuotationID, "actor": actor,
			"read_at": n.ReadAt, "created_at": n.CreatedAt,
		})
	}

	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"data": data, "unread_count": unread})
}

// @Summary Tandai notifikasi dibaca
// @Tags Notifications
// @Produce json
// @Param id path int true "ID Notifikasi"
// @Security BearerAuth
// @Router /api/notifications/{id}/read [patch]
func MarkNotificationRead(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}
	// Hanya notifikasi milik sendiri
	res := config.DB.Model(&models.Notification{}).
		Where("id = ? AND user_id = ? AND read_at IS NULL", id, middleware.CurrentUserID(c)).
		Update("read_at", time.Now())
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui notifikasi"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Notifikasi ditandai dibaca"})
}

// @Summary Tandai semua notifikasi dibaca
// @Tags Notifications
// @Produce json
// @Security BearerAuth
// @Router /api/notifications/read-all [post]
func MarkAllNotificationsRead(c *gin.Context) {
	res := config.DB.Model(&models.Notification{}).
		Where("user_id = ? AND read_at IS NULL", middleware.CurrentUserID(c)).
		Update("read_at", time.Now())
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui notifikasi"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Semua notifikasi ditandai dibaca", "updated": res.RowsAffected})
}

// ---------------------------------------------------------------------------
// Pengingat tenggat (berjalan di background)
// ---------------------------------------------------------------------------

// StartTaskReminders mengecek tenggat tugas setiap jam: memberi tahu penanggung jawab saat tenggat
// tinggal besok dan saat tugas mulai terlambat, masing-masing sekali per tugas. Jadwal tayang
// konten ikut dicek di putaran yang sama (RunContentReminders). Tanggal mengikuti
// zona waktu server (atur env TZ, mis. TZ=Asia/Jakarta).
func StartTaskReminders() {
	go func() {
		time.Sleep(30 * time.Second) // beri waktu server selesai start
		for {
			RunTaskReminders(time.Now())
			RunContentReminders(time.Now())
			RunInvoiceReminders(time.Now())
			RunQuotationReminders(time.Now())
			RunTaxReminders(time.Now())
			cleanupOldNotifications()
			time.Sleep(time.Hour)
		}
	}()
}

// RunTaskReminders menjalankan satu putaran pengecekan tenggat (dipakai StartTaskReminders dan untuk pengujian).
func RunTaskReminders(now time.Time) {
	today := now.Format("2006-01-02")
	tomorrow := now.AddDate(0, 0, 1).Format("2006-01-02")
	weekAgo := now.AddDate(0, 0, -7).Format("2006-01-02")

	// Tenggat besok
	var dueSoon []models.Task
	config.DB.Where("status <> ? AND assignee_id IS NOT NULL AND DATE(due_date) = ?", models.TaskDone, tomorrow).Find(&dueSoon)
	for _, t := range dueSoon {
		if !alreadyNotified(*t.AssigneeID, t.ID, models.NotifTaskDueSoon) {
			notifyTask([]uint{*t.AssigneeID}, 0, models.NotifTaskDueSoon, "Tenggat besok", taskLine(t), t)
		}
	}

	// Baru terlambat (maks. 7 hari ke belakang agar tugas lama tidak membanjiri notifikasi)
	var overdue []models.Task
	config.DB.Where("status <> ? AND assignee_id IS NOT NULL AND DATE(due_date) < ? AND DATE(due_date) >= ?", models.TaskDone, today, weekAgo).Find(&overdue)
	for _, t := range overdue {
		if !alreadyNotified(*t.AssigneeID, t.ID, models.NotifTaskOverdue) {
			notifyTask([]uint{*t.AssigneeID}, 0, models.NotifTaskOverdue, "Tugas melewati tenggat", taskLine(t), t)
		}
	}
}

func alreadyNotified(userID, taskID uint, kind string) bool {
	var n int64
	config.DB.Model(&models.Notification{}).Where("user_id = ? AND task_id = ? AND type = ?", userID, taskID, kind).Count(&n)
	return n > 0
}

// cleanupOldNotifications menghapus notifikasi yang sudah dibaca lebih dari 60 hari lalu.
func cleanupOldNotifications() {
	config.DB.Where("read_at IS NOT NULL AND created_at < ?", time.Now().AddDate(0, 0, -60)).Delete(&models.Notification{})
}
