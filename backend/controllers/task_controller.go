package controllers

import (
	"jalcode-api/config"
	"jalcode-api/dto"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// Aturan tugas:
//   - Melihat: semua pengguna yang login.
//   - Membuat / mengedit / menghapus: Admin, atau anggota tim proyek. Menghapus & mengedit tugas
//     yang dibuat orang lain hanya Admin atau pembuatnya.
//   - Mengubah status: Admin, pemberi tugas, penanggung jawab, atau anggota tim proyek.
//     Status "Selesai" hanya dapat dikonfirmasi Admin atau pemberi tugas; penanggung jawab
//     menandai "Perlu dicek" saat pekerjaannya siap diperiksa.

var taskStatusLabel = map[string]string{
	models.TaskTodo:       "Belum dikerjakan",
	models.TaskInProgress: "Dikerjakan",
	models.TaskReview:     "Perlu dicek",
	models.TaskDone:       "Selesai",
}

// loadTask menerima ID dari URL; diparse sebagai angka agar tidak pernah diteruskan ke GORM
// sebagai potongan SQL.
func loadTask(rawID string) (models.Task, error) {
	var task models.Task
	id, err := strconv.ParseUint(rawID, 10, 64)
	if err != nil {
		return task, err
	}
	err = config.DB.Preload("Assignee").Preload("CreatedBy").First(&task, id).Error
	return task, err
}

func isTaskCreator(task models.Task, userID uint) bool {
	return task.CreatedByID != nil && *task.CreatedByID == userID
}

// canManageTask: boleh mengedit detail / menghapus tugas.
func canManageTask(c *gin.Context, task models.Task) bool {
	if isAdmin(c) {
		return true
	}
	uid := middleware.CurrentUserID(c)
	if isTaskCreator(task, uid) {
		return true
	}
	// Tugas lama (tanpa pembuat): cukup anggota tim proyek
	return task.CreatedByID == nil && isAssignedToProject(task.ProjectID, uid)
}

// canConfirmTask: boleh menetapkan / membatalkan status Selesai.
func canConfirmTask(c *gin.Context, task models.Task) bool {
	return canManageTask(c, task)
}

func canUpdateTaskStatus(c *gin.Context, task models.Task) bool {
	if canManageTask(c, task) {
		return true
	}
	uid := middleware.CurrentUserID(c)
	return (task.AssigneeID != nil && *task.AssigneeID == uid) || isAssignedToProject(task.ProjectID, uid)
}

func parseDueDate(s string) (*time.Time, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil, true
	}
	d, err := time.Parse("2006-01-02", s)
	if err != nil {
		return nil, false
	}
	return &d, true
}

func validAssignee(id *uint) bool {
	if id == nil {
		return true
	}
	var n int64
	config.DB.Model(&models.TeamMember{}).Where("id = ?", *id).Count(&n)
	return n > 0
}

type taskProjectInfo struct {
	ID     uint   `json:"id"`
	Title  string `json:"title"`
	Status string `json:"status"`
}

// @Summary Daftar tugas lintas proyek
// @Description Semua tugas beserta proyek, penanggung jawab, dan pemberi tugas. Filter opsional: project_id, assignee_id, status.
// @Tags Tasks
// @Produce json
// @Param project_id query int false "ID Proyek"
// @Param assignee_id query int false "ID Penanggung jawab"
// @Param status query string false "todo | in_progress | review | done"
// @Security BearerAuth
// @Router /api/tasks [get]
func GetTasks(c *gin.Context) {
	query := config.DB.Preload("Assignee").Preload("CreatedBy").Order("created_at desc")
	if v := c.Query("project_id"); v != "" {
		query = query.Where("project_id = ?", v)
	}
	if v := c.Query("assignee_id"); v != "" {
		query = query.Where("assignee_id = ?", v)
	}
	if v := c.Query("status"); v != "" {
		query = query.Where("status = ?", v)
	}

	var tasks []models.Task
	if err := query.Find(&tasks).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil daftar tugas"})
		return
	}

	// Ambil info proyek sekali jalan (bukan per tugas)
	projectIDs := make([]uint, 0, len(tasks))
	seen := map[uint]bool{}
	for _, t := range tasks {
		if !seen[t.ProjectID] {
			seen[t.ProjectID] = true
			projectIDs = append(projectIDs, t.ProjectID)
		}
	}
	projects := map[uint]taskProjectInfo{}
	if len(projectIDs) > 0 {
		var rows []taskProjectInfo
		config.DB.Model(&models.Project{}).Select("id, title, status").Where("id IN ?", projectIDs).Scan(&rows)
		for _, p := range rows {
			projects[p.ID] = p
		}
	}

	// Jumlah komentar per tugas, satu query
	commentCounts := map[uint]int64{}
	if len(tasks) > 0 {
		var rows []struct {
			TaskID uint
			N      int64
		}
		config.DB.Model(&models.TaskComment{}).Select("task_id, COUNT(*) AS n").Group("task_id").Scan(&rows)
		for _, r := range rows {
			commentCounts[r.TaskID] = r.N
		}
	}

	result := make([]gin.H, 0, len(tasks))
	for _, t := range tasks {
		p, ok := projects[t.ProjectID]
		if !ok {
			continue // proyek sudah dihapus
		}
		result = append(result, gin.H{
			"id": t.ID, "project_id": t.ProjectID, "project": p,
			"title": t.Title, "description": t.Description, "status": t.Status, "is_done": t.IsDone,
			"assignee_id": t.AssigneeID, "assignee": memberSummary(t.Assignee),
			"created_by_id": t.CreatedByID, "created_by": memberSummary(t.CreatedBy),
			"due_date": t.DueDate, "completed_at": t.CompletedAt, "comment_count": commentCounts[t.ID],
			"created_at": t.CreatedAt, "updated_at": t.UpdatedAt,
		})
	}

	c.JSON(http.StatusOK, gin.H{"data": result})
}

func memberSummary(m *models.TeamMember) gin.H {
	if m == nil {
		return nil
	}
	return gin.H{"id": m.ID, "name": m.Name, "role": m.Role}
}

// @Summary Tambah tugas
// @Description Membuat tugas di proyek dan (opsional) menugaskannya ke anggota tim.
// @Tags Tasks
// @Accept json
// @Produce json
// @Param body body dto.TaskRequest true "Data Tugas"
// @Security BearerAuth
// @Router /api/tasks [post]
func CreateTask(c *gin.Context) {
	var req dto.TaskRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Judul tugas wajib diisi (maks. 200 karakter)"})
		return
	}

	if !ensureProjectAccess(c, req.ProjectID) {
		return
	}

	dueDate, ok := parseDueDate(req.DueDate)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format tenggat tidak valid (YYYY-MM-DD)"})
		return
	}
	if !validAssignee(req.AssigneeID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Penanggung jawab tidak ditemukan"})
		return
	}

	var createdBy *uint
	if uid := middleware.CurrentUserID(c); uid != 0 {
		createdBy = &uid
	}

	task := models.Task{
		ProjectID:   req.ProjectID,
		Title:       strings.TrimSpace(req.Title),
		Description: strings.TrimSpace(req.Description),
		AssigneeID:  req.AssigneeID,
		CreatedByID: createdBy,
		DueDate:     dueDate,
	}
	task.SetStatus(models.TaskTodo)

	if err := config.DB.Create(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menambahkan tugas"})
		return
	}

	uid := middleware.CurrentUserID(c)
	utils.LogActivity(uid, "Menambahkan tugas", task.Title)
	notifyTask(recipientsExcept(uid, task.AssigneeID), uid, models.NotifTaskAssigned,
		memberName(uid)+" memberimu tugas baru", taskLine(task), task)

	task, _ = loadTask(strconv.FormatUint(uint64(task.ID), 10))
	c.JSON(http.StatusCreated, gin.H{"message": "Tugas berhasil ditambahkan", "data": task})
}

// @Summary Edit tugas
// @Description Mengubah judul, deskripsi, penanggung jawab, atau tenggat tugas.
// @Tags Tasks
// @Accept json
// @Produce json
// @Param id path int true "ID Tugas"
// @Param body body dto.TaskRequest true "Data Tugas"
// @Security BearerAuth
// @Router /api/tasks/{id} [put]
func UpdateTask(c *gin.Context) {
	task, err := loadTask(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tugas tidak ditemukan"})
		return
	}
	if !canManageTask(c, task) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya pemberi tugas atau Admin yang dapat mengedit tugas ini"})
		return
	}

	var req dto.TaskRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Judul tugas wajib diisi (maks. 200 karakter)"})
		return
	}
	dueDate, ok := parseDueDate(req.DueDate)
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format tenggat tidak valid (YYYY-MM-DD)"})
		return
	}
	if !validAssignee(req.AssigneeID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Penanggung jawab tidak ditemukan"})
		return
	}

	// Proyek tugas tidak dipindah lewat edit
	updates := map[string]interface{}{
		"title":       strings.TrimSpace(req.Title),
		"description": strings.TrimSpace(req.Description),
		"assignee_id": req.AssigneeID,
		"due_date":    dueDate,
	}
	previousAssignee := task.AssigneeID
	// Model kosong (bukan &task): task sudah memuat relasi Assignee lama, dan GORM akan ikut
	// menyimpannya sehingga assignee_id kembali ke orang lama. Update hanya kolom di peta ini.
	if err := config.DB.Model(&models.Task{ID: task.ID}).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui tugas"})
		return
	}

	if req.AssigneeID != nil && (previousAssignee == nil || *previousAssignee != *req.AssigneeID) {
		uid := middleware.CurrentUserID(c)
		task.Title = strings.TrimSpace(req.Title)
		notifyTask(recipientsExcept(uid, req.AssigneeID), uid, models.NotifTaskAssigned,
			memberName(uid)+" memberimu tugas", taskLine(task), task)
	}

	task, _ = loadTask(c.Param("id"))
	c.JSON(http.StatusOK, gin.H{"message": "Tugas diperbarui", "data": task})
}

// @Summary Ubah status tugas
// @Description Status: todo | in_progress | review | done. "done" hanya oleh Admin/pemberi tugas.
// @Tags Tasks
// @Accept json
// @Produce json
// @Param id path int true "ID Tugas"
// @Param body body dto.TaskStatusRequest true "Status baru"
// @Security BearerAuth
// @Router /api/tasks/{id}/status [patch]
func UpdateTaskStatus(c *gin.Context) {
	task, err := loadTask(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tugas tidak ditemukan"})
		return
	}

	var req dto.TaskStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status tidak valid"})
		return
	}
	newStatus := req.Status
	if newStatus == "" && req.IsDone != nil {
		newStatus = models.TaskTodo
		if *req.IsDone {
			newStatus = models.TaskDone
		}
	}
	if !models.IsValidTaskStatus(newStatus) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status tidak valid"})
		return
	}
	if newStatus == task.Status {
		c.JSON(http.StatusOK, gin.H{"message": "Status tidak berubah", "data": task})
		return
	}

	if !canUpdateTaskStatus(c, task) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya tim proyek atau Admin yang dapat mengubah tugas ini"})
		return
	}
	// Menetapkan atau membatalkan "Selesai" adalah hak pemberi tugas / Admin
	if (newStatus == models.TaskDone || task.Status == models.TaskDone) && !canConfirmTask(c, task) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Status Selesai dikonfirmasi oleh pemberi tugas. Tandai \"Perlu dicek\" jika pekerjaan sudah siap."})
		return
	}

	oldStatus := task.Status
	task.SetStatus(newStatus)
	if err := config.DB.Model(&task).Select("status", "is_done", "completed_at").Updates(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengubah status tugas"})
		return
	}

	uid := middleware.CurrentUserID(c)
	utils.LogActivity(uid, "Mengubah status tugas", task.Title+" menjadi "+taskStatusLabel[newStatus])

	// Catatan (mis. alasan dikembalikan) disimpan sebagai komentar
	note := strings.TrimSpace(req.Note)
	if note != "" {
		_, _ = saveTaskComment(task, uid, note, false)
	}
	notifyStatusChange(task, oldStatus, newStatus, uid, note)
	c.JSON(http.StatusOK, gin.H{"message": "Status tugas diperbarui", "data": task})
}

// @Summary Hapus tugas
// @Tags Tasks
// @Produce json
// @Param id path int true "ID Tugas"
// @Security BearerAuth
// @Router /api/tasks/{id} [delete]
func DeleteTask(c *gin.Context) {
	task, err := loadTask(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tugas tidak ditemukan"})
		return
	}
	if !canManageTask(c, task) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya pemberi tugas atau Admin yang dapat menghapus tugas ini"})
		return
	}

	if err := config.DB.Delete(&task).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus tugas"})
		return
	}
	config.DB.Where("task_id = ?", task.ID).Delete(&models.Notification{})
	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus tugas", task.Title)
	c.JSON(http.StatusOK, gin.H{"message": "Tugas berhasil dihapus"})
}

// notifyStatusChange memberi tahu pihak yang perlu bertindak setelah status tugas berubah.
func notifyStatusChange(task models.Task, oldStatus, newStatus string, actorID uint, note string) {
	actor := memberName(actorID)
	line := taskLine(task)
	withNote := func(text string) string {
		if note == "" {
			return text
		}
		return text + "\n\"" + note + "\""
	}
	switch {
	case newStatus == models.TaskReview:
		// Pemberi tugas perlu mengecek
		notifyTask(recipientsExcept(actorID, task.CreatedByID), actorID, models.NotifTaskReview,
			actor+" menandai tugas siap dicek", withNote(line), task)
	case newStatus == models.TaskDone:
		notifyTask(recipientsExcept(actorID, task.AssigneeID), actorID, models.NotifTaskDone,
			actor+" mengonfirmasi tugasmu selesai", withNote(line), task)
	case oldStatus == models.TaskReview || oldStatus == models.TaskDone:
		// Dikembalikan dari "Perlu dicek"/"Selesai" ke pengerjaan
		notifyTask(recipientsExcept(actorID, task.AssigneeID), actorID, models.NotifTaskReturned,
			actor+" mengembalikan tugasmu untuk diperbaiki", withNote(line), task)
	}
}
