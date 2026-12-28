package controllers

import (
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"

	"jalcode-api/config"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Pipeline penawaran harga (quotation): disimpan per proyek dengan status
// draft → sent (terkirim) → negotiation → accepted / rejected.

var quotationStatusLabel = map[string]string{
	models.QuotationDraft:       "Draf",
	models.QuotationSent:        "Terkirim",
	models.QuotationNegotiation: "Negosiasi",
	models.QuotationAccepted:    "Diterima",
	models.QuotationRejected:    "Ditolak",
}

// quotationTransitions: status tujuan yang boleh dari setiap status.
var quotationTransitions = map[string][]string{
	models.QuotationDraft:       {models.QuotationSent},
	models.QuotationSent:        {models.QuotationNegotiation, models.QuotationAccepted, models.QuotationRejected, models.QuotationDraft},
	models.QuotationNegotiation: {models.QuotationSent, models.QuotationAccepted, models.QuotationRejected},
	models.QuotationAccepted:    {models.QuotationNegotiation}, // dibuka lagi bila ada perubahan
	models.QuotationRejected:    {models.QuotationNegotiation},
}

func canMoveQuotation(from, to string) bool {
	for _, s := range quotationTransitions[from] {
		if s == to {
			return true
		}
	}
	return false
}

const quotationFollowUpDays = 7

func quotationJSON(q models.Quotation) gin.H {
	out := gin.H{
		"id": q.ID, "number": q.Number, "project_id": q.ProjectID, "status": q.Status, "status_label": quotationStatusLabel[q.Status],
		"service": q.Service, "description": q.Description, "tech": q.Tech, "maintenance": q.Maintenance,
		"includes_domain_hosting": q.IncludesDomainHosting, "items": q.Items, "total": q.Total,
		"issue_date": q.IssueDate.Format("2006-01-02"), "valid_until": q.IssueDate.AddDate(0, 0, 14).Format("2006-01-02"),
		"sent_at": q.SentAt, "decided_at": q.DecidedAt, "note": q.Note,
		"created_by_id": q.CreatedByID, "created_by_name": "", "created_at": q.CreatedAt, "updated_at": q.UpdatedAt,
		"project_title": "", "project_status": "", "client_name": "",
	}
	if q.Items == nil {
		out["items"] = []models.QuotationItem{}
	}
	if q.CreatedBy != nil {
		out["created_by_name"] = q.CreatedBy.Name
	}
	if p := q.Project; p != nil {
		out["project_title"], out["project_status"] = p.Title, p.Status
		if p.Client != nil {
			name := p.Client.Company
			if name == "" {
				name = p.Client.Name
			}
			out["client_name"] = name
		}
	}
	// Hari menunggu jawaban klien (untuk follow-up)
	if models.IsOpenQuotation(q.Status) && q.SentAt != nil {
		out["waiting_days"] = int(time.Since(*q.SentAt).Hours() / 24)
	}
	return out
}

func preloadQuotation(db *gorm.DB) *gorm.DB {
	return db.Preload("Project").Preload("Project.Client").Preload("CreatedBy")
}

func loadQuotation(c *gin.Context) (models.Quotation, bool) {
	var q models.Quotation
	if err := preloadQuotation(config.DB).First(&q, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Penawaran tidak ditemukan"})
		return q, false
	}
	return q, true
}

// GetQuotations: filter project_id dan status (boleh beberapa, dipisah koma).
func GetQuotations(c *gin.Context) {
	q := preloadQuotation(config.DB.Model(&models.Quotation{}))
	if v, err := strconv.ParseUint(c.Query("project_id"), 10, 32); err == nil {
		q = q.Where("project_id = ?", v)
	}
	if s := strings.TrimSpace(c.Query("status")); s != "" {
		q = q.Where("status IN ?", strings.Split(s, ","))
	}
	var list []models.Quotation
	if err := q.Order("updated_at desc").Limit(1000).Find(&list).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil penawaran"})
		return
	}
	data := make([]gin.H, 0, len(list))
	for _, item := range list {
		data = append(data, quotationJSON(item))
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func GetQuotation(c *gin.Context) {
	q, ok := loadQuotation(c)
	if !ok {
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": quotationJSON(q)})
}

type quotationInput struct {
	ProjectID             uint                   `json:"project_id"`
	Service               string                 `json:"service"`
	Description           string                 `json:"description"`
	Tech                  string                 `json:"tech"`
	Maintenance           int                    `json:"maintenance"`
	IncludesDomainHosting bool                   `json:"includes_domain_hosting"`
	Items                 []models.QuotationItem `json:"items"`
}

func (in *quotationInput) apply(q *models.Quotation) string {
	in.Service = strings.TrimSpace(in.Service)
	in.Tech = strings.TrimSpace(in.Tech)
	in.Description = strings.TrimSpace(in.Description)
	if in.Service == "" || len([]rune(in.Service)) > 120 {
		return "Layanan utama wajib diisi (maks. 120 karakter)"
	}
	if len([]rune(in.Tech)) > 255 {
		return "Teknologi maksimal 255 karakter"
	}
	if in.Maintenance < 0 || in.Maintenance > 60 {
		return "Masa garansi 0–60 bulan"
	}
	items := make([]models.QuotationItem, 0, len(in.Items))
	var total int64
	for _, it := range in.Items {
		it.Description = strings.TrimSpace(it.Description)
		it.Features = strings.TrimSpace(it.Features)
		it.Duration = strings.TrimSpace(it.Duration)
		if it.Description == "" && it.Features == "" && it.Cost == 0 {
			continue // baris kosong diabaikan
		}
		if it.Description == "" {
			return "Setiap item wajib punya nama pekerjaan"
		}
		if it.Cost < 0 || it.Cost > maxTxAmount {
			return "Biaya item tidak wajar"
		}
		total += it.Cost
		items = append(items, it)
	}
	if len(items) == 0 {
		return "Isi minimal satu item pekerjaan"
	}
	if len(items) > 50 {
		return "Maksimal 50 item"
	}
	q.Service, q.Description, q.Tech, q.Maintenance, q.IncludesDomainHosting = in.Service, in.Description, in.Tech, in.Maintenance, in.IncludesDomainHosting
	q.Items, q.Total = items, total
	return ""
}

// CreateQuotation: menyimpan quotation baru (status draf) untuk sebuah proyek.
func CreateQuotation(c *gin.Context) {
	var in quotationInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data penawaran tidak valid"})
		return
	}
	var project models.Project
	if in.ProjectID == 0 || config.DB.Select("id, title").First(&project, in.ProjectID).Error != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Proyek tidak ditemukan"})
		return
	}
	q := models.Quotation{ProjectID: project.ID, Status: models.QuotationDraft, IssueDate: todayLocal()}
	if msg := in.apply(&q); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	uid := middleware.CurrentUserID(c)
	if uid != 0 {
		q.CreatedByID = &uid
	}
	err := config.DB.Transaction(func(db *gorm.DB) error {
		if err := db.Create(&q).Error; err != nil {
			return err
		}
		q.Number = fmt.Sprintf("PH/JC/%d/%04d", q.IssueDate.Year(), q.ID)
		return db.Model(&q).Update("number", q.Number).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan penawaran"})
		return
	}
	utils.LogActivity(uid, "Membuat penawaran", fmt.Sprintf("%s · %s (Rp%s)", q.Number, project.Title, formatThousands(q.Total)))
	preloadQuotation(config.DB).First(&q, q.ID)
	c.JSON(http.StatusCreated, gin.H{"message": "Penawaran disimpan", "data": quotationJSON(q)})
}

// UpdateQuotation: mengubah isi penawaran. Yang sudah diterima/ditolak dibuka dulu (status Negosiasi).
func UpdateQuotation(c *gin.Context) {
	q, ok := loadQuotation(c)
	if !ok {
		return
	}
	if q.Status == models.QuotationAccepted || q.Status == models.QuotationRejected {
		c.JSON(http.StatusConflict, gin.H{"error": "Penawaran ini sudah " + strings.ToLower(quotationStatusLabel[q.Status]) + ". Ubah statusnya ke Negosiasi dulu bila perlu direvisi."})
		return
	}
	var in quotationInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data penawaran tidak valid"})
		return
	}
	oldTotal := q.Total
	if msg := in.apply(&q); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	// Select + struct agar nilai nol (mis. garansi 0) ikut tersimpan dan Items melewati serializer JSON.
	if err := config.DB.Model(&q).Select("service", "description", "tech", "maintenance", "includes_domain_hosting", "items", "total").
		Updates(&q).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan penawaran"})
		return
	}
	detail := q.Number
	if oldTotal != q.Total {
		detail += fmt.Sprintf(": Rp%s → Rp%s", formatThousands(oldTotal), formatThousands(q.Total))
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Mengubah penawaran", detail)
	preloadQuotation(config.DB).First(&q, q.ID)
	c.JSON(http.StatusOK, gin.H{"message": "Penawaran diperbarui", "data": quotationJSON(q)})
}

// UpdateQuotationStatus: POST /api/quotations/:id/status {"status": "...", "note": "..."}.
// Diterima: penawaran lain yang masih terbuka di proyek yang sama ditandai Ditolak (digantikan),
// dan proyek berstatus Antrean dipindah ke Proses.
func UpdateQuotationStatus(c *gin.Context) {
	q, ok := loadQuotation(c)
	if !ok {
		return
	}
	var req struct {
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak valid"})
		return
	}
	req.Note = strings.TrimSpace(req.Note)
	if len([]rune(req.Note)) > 255 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Catatan maksimal 255 karakter"})
		return
	}
	if _, known := quotationStatusLabel[req.Status]; !known {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status tidak dikenal"})
		return
	}
	if req.Status == q.Status {
		c.JSON(http.StatusOK, gin.H{"message": "Status tidak berubah", "data": quotationJSON(q)})
		return
	}
	if !canMoveQuotation(q.Status, req.Status) {
		c.JSON(http.StatusBadRequest, gin.H{"error": fmt.Sprintf("Status %s tidak bisa langsung diubah ke %s", quotationStatusLabel[q.Status], quotationStatusLabel[req.Status])})
		return
	}
	if req.Status == models.QuotationRejected && req.Note == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tulis alasan penolakan agar bisa jadi bahan evaluasi"})
		return
	}

	now := time.Now()
	uid := middleware.CurrentUserID(c)
	updates := map[string]interface{}{"status": req.Status}
	if req.Note != "" || req.Status == models.QuotationAccepted {
		updates["note"] = req.Note
	}
	switch req.Status {
	case models.QuotationSent:
		if q.SentAt == nil || q.Status == models.QuotationDraft {
			updates["sent_at"] = now
			updates["issue_date"] = todayLocal() // tanggal & masa berlaku dihitung dari saat dikirim
		}
		updates["decided_at"] = nil
	case models.QuotationNegotiation, models.QuotationDraft:
		updates["decided_at"] = nil
		if req.Status == models.QuotationDraft {
			updates["sent_at"] = nil
		}
	case models.QuotationAccepted, models.QuotationRejected:
		updates["decided_at"] = now
	}

	projectMoved := false
	var superseded []string
	err := config.DB.Transaction(func(db *gorm.DB) error {
		res := db.Model(&models.Quotation{}).Where("id = ? AND status = ?", q.ID, q.Status).Updates(updates)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return validationError("Status penawaran baru saja diubah orang lain. Muat ulang lalu coba lagi.")
		}
		if req.Status != models.QuotationAccepted {
			return nil
		}
		var others []models.Quotation
		db.Where("project_id = ? AND id <> ? AND status IN ?", q.ProjectID, q.ID,
			[]string{models.QuotationDraft, models.QuotationSent, models.QuotationNegotiation}).Find(&others)
		for _, o := range others {
			if err := db.Model(&models.Quotation{}).Where("id = ?", o.ID).Updates(map[string]interface{}{
				"status": models.QuotationRejected, "decided_at": now, "note": "Digantikan " + q.Number,
			}).Error; err != nil {
				return err
			}
			superseded = append(superseded, o.Number)
		}
		res = db.Model(&models.Project{}).Where("id = ? AND status = ?", q.ProjectID, "Antrean").Update("status", "Proses")
		if res.Error != nil {
			return res.Error
		}
		projectMoved = res.RowsAffected > 0
		return nil
	})
	if err != nil {
		if ve, isVE := err.(validationError); isVE {
			c.JSON(http.StatusConflict, gin.H{"error": string(ve)})
			return
		}
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengubah status penawaran"})
		return
	}

	projectTitle := ""
	if q.Project != nil {
		projectTitle = q.Project.Title
	}
	detail := fmt.Sprintf("%s · %s: %s → %s", q.Number, projectTitle, quotationStatusLabel[q.Status], quotationStatusLabel[req.Status])
	if req.Note != "" {
		detail += " (" + req.Note + ")"
	}
	utils.LogActivity(uid, "Mengubah status penawaran", detail)
	if projectMoved {
		clearDashboardCache()
	}

	switch req.Status {
	case models.QuotationAccepted:
		notifyQuotation(managerIDs(uid), uid, q, models.NotifQuotationAccepted, "Penawaran diterima 🎉",
			fmt.Sprintf("%s · %s · Rp%s. Lanjutkan dengan SPK.", q.Number, projectTitle, formatThousands(q.Total)))
	case models.QuotationRejected:
		notifyQuotation(managerIDs(uid), uid, q, models.NotifQuotationRejected, "Penawaran ditolak",
			fmt.Sprintf("%s · %s · alasan: %s", q.Number, projectTitle, req.Note))
	}

	preloadQuotation(config.DB).First(&q, q.ID)
	msg := "Status penawaran: " + quotationStatusLabel[req.Status]
	if projectMoved {
		msg += ". Proyek dipindah ke Proses."
	}
	c.JSON(http.StatusOK, gin.H{"message": msg, "data": quotationJSON(q), "project_moved": projectMoved, "superseded": superseded})
}

// DeleteQuotation (Founder).
func DeleteQuotation(c *gin.Context) {
	q, ok := loadQuotation(c)
	if !ok {
		return
	}
	err := config.DB.Transaction(func(db *gorm.DB) error {
		if err := db.Where("quotation_id = ?", q.ID).Delete(&models.Notification{}).Error; err != nil {
			return err
		}
		return db.Delete(&models.Quotation{}, q.ID).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus penawaran"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus penawaran", q.Number)
	c.JSON(http.StatusOK, gin.H{"message": "Penawaran dihapus"})
}

func notifyQuotation(recipients []uint, actorID uint, q models.Quotation, kind, title, body string) {
	if len(recipients) == 0 {
		return
	}
	var actor *uint
	if actorID != 0 {
		actor = &actorID
	}
	qid, pid := q.ID, q.ProjectID
	rows := make([]models.Notification, 0, len(recipients))
	for _, uid := range recipients {
		rows = append(rows, models.Notification{UserID: uid, ActorID: actor, Type: kind, Title: title, Body: body, QuotationID: &qid, ProjectID: &pid})
	}
	if err := config.DB.Create(&rows).Error; err != nil {
		log.Println("⚠️  Gagal membuat notifikasi penawaran:", err)
	}
}

// RunQuotationReminders: penawaran yang terkirim ≥7 hari tanpa keputusan klien diingatkan ke
// pembuatnya serta Founder & Admin, diulang tiap 7 hari selama masih menunggu (maks. 60 hari).
func RunQuotationReminders(now time.Time) {
	var open []models.Quotation
	config.DB.Preload("Project").
		Where("status IN ? AND sent_at IS NOT NULL AND sent_at <= ? AND sent_at >= ?",
			[]string{models.QuotationSent, models.QuotationNegotiation},
			now.AddDate(0, 0, -quotationFollowUpDays), now.AddDate(0, 0, -60)).
		Find(&open)
	since := now.AddDate(0, 0, -(quotationFollowUpDays - 1))
	for _, q := range open {
		recipients := managerIDs(0)
		if q.CreatedByID != nil {
			recipients = append(recipients, *q.CreatedByID)
		}
		seen := map[uint]bool{}
		targets := []uint{}
		for _, uid := range recipients {
			if seen[uid] {
				continue
			}
			seen[uid] = true
			var n int64
			config.DB.Model(&models.Notification{}).
				Where("user_id = ? AND quotation_id = ? AND type = ? AND created_at >= ?", uid, q.ID, models.NotifQuotationFollowUp, since).
				Count(&n)
			if n == 0 {
				targets = append(targets, uid)
			}
		}
		if len(targets) == 0 {
			continue
		}
		days := int(now.Sub(*q.SentAt).Hours() / 24)
		title := q.Number
		if q.Project != nil {
			title = q.Project.Title
		}
		notifyQuotation(targets, 0, q, models.NotifQuotationFollowUp,
			fmt.Sprintf("Follow up penawaran (%d hari belum dijawab)", days),
			fmt.Sprintf("%s · %s · Rp%s", q.Number, title, formatThousands(q.Total)))
	}
}
