package controllers

import (
	"fmt"
	"net/http"
	"sort"
	"strings"
	"time"

	"jalcode-api/config"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Template tugas: daftar tugas standar per jenis proyek yang bisa diterapkan ke proyek baru
// sekaligus (dengan tenggat relatif terhadap tanggal mulai). Dikelola Founder & Admin.

const maxTemplateItems = 100

func templateJSON(t models.TaskTemplate) gin.H {
	items := t.Items
	if items == nil {
		items = []models.TaskTemplateItem{}
	}
	out := gin.H{"id": t.ID, "name": t.Name, "description": t.Description, "items": items, "created_by_id": t.CreatedByID, "created_by_name": "", "updated_at": t.UpdatedAt}
	if t.CreatedBy != nil {
		out["created_by_name"] = t.CreatedBy.Name
	}
	return out
}

type templateInput struct {
	Name          string                    `json:"name"`
	Description   string                    `json:"description"`
	Items         []models.TaskTemplateItem `json:"items"`
	FromProjectID uint                      `json:"from_project_id"` // buat dari tugas-tugas proyek yang sudah ada
}

// itemsFromProject: tugas proyek diurutkan, tenggatnya dijadikan relatif terhadap tugas pertama dibuat.
func itemsFromProject(projectID uint) []models.TaskTemplateItem {
	var tasks []models.Task
	config.DB.Where("project_id = ?", projectID).Order("created_at asc, id asc").Find(&tasks)
	if len(tasks) == 0 {
		return nil
	}
	start := dayStart(tasks[0].CreatedAt)
	sort.SliceStable(tasks, func(i, j int) bool {
		a, b := tasks[i].DueDate, tasks[j].DueDate
		if a == nil || b == nil {
			return a != nil && b == nil
		}
		return a.Before(*b)
	})
	items := make([]models.TaskTemplateItem, 0, len(tasks))
	for _, t := range tasks {
		it := models.TaskTemplateItem{Title: t.Title, Description: t.Description}
		if t.DueDate != nil {
			if d := int(dayStart(t.DueDate.In(start.Location())).Sub(start).Hours() / 24); d > 0 {
				it.DueDays = d
			}
		}
		items = append(items, it)
	}
	return items
}

func (in *templateInput) validate() string {
	in.Name = strings.Join(strings.Fields(in.Name), " ")
	in.Description = strings.TrimSpace(in.Description)
	if in.Name == "" || len([]rune(in.Name)) > 100 {
		return "Nama template wajib diisi (maks. 100 karakter)"
	}
	if len([]rune(in.Description)) > 255 {
		return "Keterangan maksimal 255 karakter"
	}
	items := make([]models.TaskTemplateItem, 0, len(in.Items))
	for _, it := range in.Items {
		it.Title = strings.TrimSpace(it.Title)
		it.Description = strings.TrimSpace(it.Description)
		if it.Title == "" {
			continue
		}
		if len([]rune(it.Title)) > 200 {
			return "Judul tugas maksimal 200 karakter"
		}
		if it.DueDays < 0 || it.DueDays > 365 {
			return "Tenggat tugas 0–365 hari setelah mulai"
		}
		items = append(items, it)
	}
	if len(items) == 0 {
		return "Isi minimal satu tugas"
	}
	if len(items) > maxTemplateItems {
		return fmt.Sprintf("Maksimal %d tugas per template", maxTemplateItems)
	}
	in.Items = items
	return ""
}

func GetTaskTemplates(c *gin.Context) {
	var list []models.TaskTemplate
	if err := config.DB.Preload("CreatedBy").Order("name asc").Find(&list).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil template"})
		return
	}
	data := make([]gin.H, 0, len(list))
	for _, t := range list {
		data = append(data, templateJSON(t))
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func CreateTaskTemplate(c *gin.Context) {
	var in templateInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data template tidak valid"})
		return
	}
	if in.FromProjectID != 0 {
		in.Items = itemsFromProject(in.FromProjectID)
		if len(in.Items) == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Proyek ini belum punya tugas untuk dijadikan template"})
			return
		}
	}
	if msg := in.validate(); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	t := models.TaskTemplate{Name: in.Name, Description: in.Description, Items: in.Items}
	if uid := middleware.CurrentUserID(c); uid != 0 {
		t.CreatedByID = &uid
	}
	if err := config.DB.Create(&t).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan template"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Membuat template tugas", fmt.Sprintf("%s (%d tugas)", t.Name, len(t.Items)))
	config.DB.Preload("CreatedBy").First(&t, t.ID)
	c.JSON(http.StatusCreated, gin.H{"message": "Template disimpan", "data": templateJSON(t)})
}

func UpdateTaskTemplate(c *gin.Context) {
	var t models.TaskTemplate
	if err := config.DB.First(&t, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Template tidak ditemukan"})
		return
	}
	var in templateInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data template tidak valid"})
		return
	}
	if msg := in.validate(); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	t.Name, t.Description, t.Items = in.Name, in.Description, in.Items
	if err := config.DB.Model(&t).Select("name", "description", "items").Updates(&t).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan template"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Mengubah template tugas", t.Name)
	config.DB.Preload("CreatedBy").First(&t, t.ID)
	c.JSON(http.StatusOK, gin.H{"message": "Template diperbarui", "data": templateJSON(t)})
}

func DeleteTaskTemplate(c *gin.Context) {
	var t models.TaskTemplate
	if err := config.DB.First(&t, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Template tidak ditemukan"})
		return
	}
	if err := config.DB.Delete(&t).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus template"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus template tugas", t.Name)
	c.JSON(http.StatusOK, gin.H{"message": "Template dihapus"})
}

// ApplyTaskTemplate: POST /api/task-templates/:id/apply
// {"project_id":1, "start_date":"YYYY-MM-DD", "assignee_id":3?, "skip_existing":true}
// membuat semua tugas template di proyek, tenggat = tanggal mulai + due_days.
func ApplyTaskTemplate(c *gin.Context) {
	var t models.TaskTemplate
	if err := config.DB.First(&t, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Template tidak ditemukan"})
		return
	}
	var req struct {
		ProjectID    uint   `json:"project_id"`
		StartDate    string `json:"start_date"`
		AssigneeID   *uint  `json:"assignee_id"`
		SkipExisting bool   `json:"skip_existing"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak valid"})
		return
	}
	var project models.Project
	if req.ProjectID == 0 || config.DB.Select("id, title").First(&project, req.ProjectID).Error != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Proyek tidak ditemukan"})
		return
	}
	start := todayLocal()
	if req.StartDate != "" {
		d, ok := parseDay(req.StartDate)
		if !ok {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Tanggal mulai tidak valid (YYYY-MM-DD)"})
			return
		}
		start = d
	}
	if req.AssigneeID != nil && *req.AssigneeID == 0 {
		req.AssigneeID = nil
	}
	if !validAssignee(req.AssigneeID) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Penanggung jawab tidak ditemukan"})
		return
	}

	existing := map[string]bool{}
	if req.SkipExisting {
		var titles []string
		config.DB.Model(&models.Task{}).Where("project_id = ?", project.ID).Pluck("title", &titles)
		for _, s := range titles {
			existing[strings.ToLower(strings.TrimSpace(s))] = true
		}
	}

	uid := middleware.CurrentUserID(c)
	var createdBy *uint
	if uid != 0 {
		createdBy = &uid
	}
	tasks := make([]models.Task, 0, len(t.Items))
	skipped := 0
	for _, it := range t.Items {
		if existing[strings.ToLower(strings.TrimSpace(it.Title))] {
			skipped++
			continue
		}
		task := models.Task{ProjectID: project.ID, Title: it.Title, Description: it.Description, AssigneeID: req.AssigneeID, CreatedByID: createdBy}
		if it.DueDays > 0 {
			due := time.Date(start.Year(), start.Month(), start.Day()+it.DueDays, 0, 0, 0, 0, start.Location())
			task.DueDate = &due
		}
		task.SetStatus(models.TaskTodo)
		tasks = append(tasks, task)
	}
	if len(tasks) == 0 {
		c.JSON(http.StatusOK, gin.H{"message": "Semua tugas di template sudah ada di proyek ini", "created": 0, "skipped": skipped})
		return
	}
	if err := config.DB.Transaction(func(db *gorm.DB) error { return db.Create(&tasks).Error }); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat tugas dari template"})
		return
	}
	utils.LogActivity(uid, "Menerapkan template tugas", fmt.Sprintf("%s → %s (%d tugas)", t.Name, project.Title, len(tasks)))
	// Satu notifikasi ringkas untuk penanggung jawab, bukan satu per tugas.
	notifyTask(recipientsExcept(uid, req.AssigneeID), uid, models.NotifTaskAssigned,
		fmt.Sprintf("%s memberimu %d tugas baru", memberName(uid), len(tasks)),
		fmt.Sprintf("%s · template %s", project.Title, t.Name), tasks[0])

	msg := fmt.Sprintf("%d tugas ditambahkan dari template %s", len(tasks), t.Name)
	if skipped > 0 {
		msg += fmt.Sprintf(" (%d dilewati karena sudah ada)", skipped)
	}
	c.JSON(http.StatusCreated, gin.H{"message": msg, "created": len(tasks), "skipped": skipped})
}
