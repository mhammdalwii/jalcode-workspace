package controllers

import (
	"errors"
	"jalcode-api/config"
	"jalcode-api/dto"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"
	"log"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// Alur status konten:
//
//	Ide ──(Founder setuju)──▶ Drafting ⇄ Review ──▶ Terjadwal ──▶ Publish
//	 │                                   (PIC: Drafting→Review "ajukan review", Review→Drafting "tarik kembali")
//	 └─(Founder tolak)──▶ Ditolak ──(pemilik/Admin "ajukan ulang")──▶ Ide
//
// Admin bebas memindahkan konten yang sudah disetujui, kecuali kembali ke Ide.
const (
	contentIdea      = "Ide"
	contentDrafting  = "Drafting"
	contentReview    = "Review"
	contentScheduled = "Terjadwal"
	contentPublished = "Publish"
	contentRejected  = "Ditolak"
)

var contentStatuses = map[string]bool{
	contentIdea: true, contentDrafting: true, contentReview: true,
	contentScheduled: true, contentPublished: true, contentRejected: true,
}

// checkContentTransition mengembalikan kode HTTP & pesan jika perpindahan status tidak diizinkan
// (0 jika boleh). Satu aturan untuk edit form dan pindah status cepat.
func checkContentTransition(c *gin.Context, content models.ContentPlan, to string) (int, string) {
	from := content.Status
	if from == to {
		return 0, ""
	}
	if !contentStatuses[to] {
		return http.StatusBadRequest, "Status konten tidak dikenal"
	}
	isFounder := middleware.CurrentRole(c) == middleware.RoleFounder
	isOwner := isContentOwner(content, middleware.CurrentUserID(c))

	switch {
	case from == contentIdea:
		if !isFounder {
			return http.StatusForbidden, "Hanya Founder yang dapat menyetujui atau menolak ide konten"
		}
	case from == contentRejected && to != contentIdea:
		// Ide yang ditolak hanya bisa hidup lagi lewat pengajuan ulang, kecuali Founder sendiri.
		if !isFounder {
			return http.StatusForbidden, "Ide yang ditolak harus diajukan ulang dan disetujui Founder"
		}
	case to == contentIdea:
		if from != contentRejected {
			return http.StatusBadRequest, "Konten yang sudah disetujui tidak bisa kembali menjadi ide"
		}
		if !isAdmin(c) && !isOwner {
			return http.StatusForbidden, "Hanya pemilik konten atau Admin yang dapat mengajukan ulang ide ini"
		}
	case isAdmin(c):
		// Admin & Founder bebas memindahkan konten yang sudah disetujui.
	case isOwner && ((from == contentDrafting && to == contentReview) || (from == contentReview && to == contentDrafting)):
		// PIC/pembuat mengajukan review atau menarik kembali drafnya.
	default:
		return http.StatusForbidden, "Anda hanya dapat mengajukan review untuk konten milik Anda"
	}
	return 0, ""
}

// parseContentDate menerima "" (tanpa tanggal) atau "YYYY-MM-DD".
// Penanda alasan di baris paling atas brief. Hanya satu yang disimpan: alasan lama diganti setiap
// tahap berpindah, sedangkan riwayat lengkapnya ada di komentar.
const (
	rejectNotePrefix   = "❌ ALASAN DITOLAK: "
	revisionNotePrefix = "✏️ CATATAN REVISI: "
)

// withStatusNote membuang penanda alasan lama dari brief, lalu menambahkan alasan baru (bila ada).
func withStatusNote(notes, status, reason string) string {
	notes = strings.TrimSpace(notes)
	if strings.HasPrefix(notes, rejectNotePrefix) || strings.HasPrefix(notes, revisionNotePrefix) {
		if i := strings.Index(notes, "\n\n"); i >= 0 {
			notes = strings.TrimSpace(notes[i+2:])
		} else {
			notes = ""
		}
	}
	if reason == "" {
		return notes
	}
	prefix := rejectNotePrefix
	if status != contentRejected {
		prefix = revisionNotePrefix
	}
	// Satu baris saja agar mudah dibuang lagi pada perpindahan berikutnya
	line := prefix + strings.Join(strings.Fields(reason), " ")
	if notes == "" {
		return line
	}
	return line + "\n\n" + notes
}

func parseContentDate(s string) (*time.Time, error) {
	if s == "" {
		return nil, nil
	}
	t, err := time.Parse("2006-01-02", s)
	if err != nil {
		return nil, errors.New("format tanggal harus YYYY-MM-DD")
	}
	return &t, nil
}

func parseContentDates(req dto.ContentRequest) (start, publish *time.Time, err error) {
	if start, err = parseContentDate(req.StartDate); err != nil {
		return
	}
	if publish, err = parseContentDate(req.PublishDate); err != nil {
		return
	}
	if start != nil && publish != nil && start.After(*publish) {
		err = errors.New("tanggal mulai tidak boleh setelah tanggal publish")
	}
	return
}

func findPICs(ids []uint) []models.TeamMember {
	pics := []models.TeamMember{}
	if len(ids) > 0 {
		config.DB.Where("id IN ?", ids).Find(&pics)
	}
	return pics
}

func toContentResponse(item models.ContentPlan) dto.ContentResponse {
	pics := []dto.TeamMemberResponse{}
	for _, pic := range item.PICs {
		pics = append(pics, dto.TeamMemberResponse{ID: pic.ID, Name: pic.Name, Role: pic.Role, Email: pic.Email})
	}
	platforms := []string{}
	if item.Platform != "" {
		platforms = strings.Split(item.Platform, ", ")
	}
	return dto.ContentResponse{
		ID:          item.ID,
		Title:       item.Title,
		Platform:    platforms,
		Status:      item.Status,
		Pillar:      item.Pillar,
		Format:      item.Format,
		Priority:    item.Priority,
		AssetURL:    item.AssetURL,
		Caption:     item.Caption,
		StartDate:   item.StartDate,
		PublishDate: item.PublishDate,
		CreatedByID: item.CreatedByID,
		PICs:        pics,
		Notes:       item.Notes,
		CreatedAt:   item.CreatedAt,
	}
}

// contentResponses mengubah daftar konten ke bentuk respons API beserta jumlah komentarnya.
// Dipakai GET /api/contents dan dashboard agar keduanya selalu mengirim kolom yang sama.
func contentResponses(contents []models.ContentPlan) []dto.ContentResponse {
	var counts []struct {
		ContentID uint
		N         int64
	}
	config.DB.Model(&models.ContentComment{}).Select("content_id, COUNT(*) AS n").Group("content_id").Scan(&counts)
	commentCounts := make(map[uint]int64, len(counts))
	for _, row := range counts {
		commentCounts[row.ContentID] = row.N
	}

	responses := make([]dto.ContentResponse, 0, len(contents))
	for _, item := range contents {
		resp := toContentResponse(item)
		resp.CommentCount = commentCounts[item.ID]
		responses = append(responses, resp)
	}
	return responses
}

// @Summary Ambil semua rencana konten
// @Description Mengambil daftar ide dan jadwal konten internal Jalcode
// @Tags Contents
// @Produce json
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/contents/ [get]
func GetContents(c *gin.Context) {
	var contents []models.ContentPlan
	if err := config.DB.Preload("PICs").Order("created_at desc").Find(&contents).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data konten"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": contentResponses(contents)})
}

// @Summary Tambah rencana konten baru
// @Description Menambahkan ide atau jadwal konten ke dalam kalender. Konten dari Member selalu masuk sebagai Ide.
// @Tags Contents
// @Accept json
// @Produce json
// @Param body body dto.ContentRequest true "Data Konten"
// @Success 201 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/contents/ [post]
func CreateContent(c *gin.Context) {
	var req dto.ContentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	startDate, pubDate, err := parseContentDates(req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Konten dari Member selalu masuk sebagai ide yang menunggu persetujuan Founder
	status := req.Status
	if !isAdmin(c) || !contentStatuses[status] {
		status = contentIdea
	}
	uid := middleware.CurrentUserID(c)
	var createdBy *uint
	if uid != 0 {
		createdBy = &uid
	}

	content := models.ContentPlan{
		CreatedByID: createdBy,
		Title:       req.Title,
		Platform:    strings.Join(req.Platform, ", "),
		Status:      status,
		Pillar:      req.Pillar,
		Format:      req.Format,
		Priority:    req.Priority,
		AssetURL:    req.AssetURL,
		Caption:     req.Caption,
		StartDate:   startDate,
		PublishDate: pubDate,
		PICs:        findPICs(req.PicIDs),
		Notes:       req.Notes,
	}

	if err := config.DB.Create(&content).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan konten"})
		return
	}
	utils.LogActivity(uid, "Menambahkan rencana konten baru", req.Title)

	notifyContentAssigned(content, uid, nil)
	if content.Status == contentIdea {
		notifyContent(founderIDs(uid), uid, models.NotifContentIdea,
			memberName(uid)+" mengajukan ide konten", content.Title, content.ID)
	}

	config.DB.Preload("PICs").First(&content, content.ID)
	c.JSON(http.StatusCreated, gin.H{"message": "Konten berhasil ditambahkan", "data": toContentResponse(content)})
}

// @Summary Update data konten
// @Description Memperbarui status, jadwal, atau detail konten lainnya
// @Tags Contents
// @Accept json
// @Produce json
// @Param id path string true "ID Konten"
// @Param body body dto.ContentRequest true "Data Update"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/contents/{id} [put]
func UpdateContent(c *gin.Context) {
	var content models.ContentPlan
	if err := config.DB.Preload("PICs").First(&content, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Konten tidak ditemukan"})
		return
	}

	uid := middleware.CurrentUserID(c)
	if !isAdmin(c) && !isContentOwner(content, uid) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Anda hanya dapat mengedit konten milik Anda sendiri"})
		return
	}

	var req dto.ContentRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if code, msg := checkContentTransition(c, content, req.Status); code != 0 {
		c.JSON(code, gin.H{"error": msg})
		return
	}
	startDate, pubDate, err := parseContentDates(req)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	oldStatus := content.Status
	oldPICs := map[uint]bool{}
	for _, p := range content.PICs {
		oldPICs[p.ID] = true
	}
	pics := findPICs(req.PicIDs)

	content.Title = req.Title
	content.Platform = strings.Join(req.Platform, ", ")
	content.Status = req.Status
	content.Pillar = req.Pillar
	content.Format = req.Format
	content.Priority = req.Priority
	content.AssetURL = req.AssetURL
	content.Caption = req.Caption
	content.StartDate = startDate
	content.PublishDate = pubDate
	content.Notes = req.Notes
	if oldStatus != req.Status {
		content.Notes = withStatusNote(req.Notes, req.Status, "") // alasan lama sudah tidak relevan
	}
	content.PICs = nil // relasi diganti terpisah di bawah

	if err := config.DB.Save(&content).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan konten"})
		return
	}
	config.DB.Model(&content).Association("PICs").Replace(pics)
	content.PICs = pics

	if oldStatus != content.Status {
		utils.LogActivity(uid, "Menggeser status konten", content.Title+" menjadi "+content.Status)
		notifyContentStatus(content, oldStatus, uid, "")
	} else {
		utils.LogActivity(uid, "Memperbarui data konten", content.Title)
	}
	notifyContentAssigned(content, uid, oldPICs)

	config.DB.Preload("PICs").First(&content, content.ID)
	c.JSON(http.StatusOK, gin.H{"message": "Konten berhasil diperbarui", "data": toContentResponse(content)})
}

// @Summary Update status konten (Kanban)
// @Description Memindahkan status konten: persetujuan ide (Founder), ajukan review (PIC), atau pindah tahap (Admin)
// @Tags Contents
// @Accept json
// @Produce json
// @Param id path string true "ID Konten"
// @Param body body map[string]string true "Status baru, dan alasan bila ditolak/dikembalikan"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/contents/{id}/status [patch]
func UpdateContentStatus(c *gin.Context) {
	var content models.ContentPlan
	if err := config.DB.Preload("PICs").First(&content, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Konten tidak ditemukan"})
		return
	}

	var req struct {
		Status string `json:"status" binding:"required"`
		Reason string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status diperlukan"})
		return
	}
	if code, msg := checkContentTransition(c, content, req.Status); code != 0 {
		c.JSON(code, gin.H{"error": msg})
		return
	}
	reason := strings.TrimSpace(req.Reason)
	oldStatus := content.Status
	if oldStatus == req.Status {
		c.JSON(http.StatusOK, gin.H{"message": "Status tidak berubah", "data": toContentResponse(content)})
		return
	}

	content.Notes = withStatusNote(content.Notes, req.Status, reason)
	content.Status = req.Status

	if err := config.DB.Model(&content).Select("status", "notes").Updates(&content).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memindahkan status"})
		return
	}

	uid := middleware.CurrentUserID(c)
	utils.LogActivity(uid, "Memindah kartu konten", content.Title+" ke "+content.Status)
	notifyContentStatus(content, oldStatus, uid, reason)
	// Alasan juga masuk ke komentar sebagai riwayat diskusi (notifikasinya sudah dikirim di atas).
	if reason != "" {
		prefix := "Ide ditolak: "
		if content.Status != contentRejected {
			prefix = "Minta revisi: "
		}
		if _, err := saveContentComment(content, uid, prefix+reason, false); err != nil {
			log.Println("⚠️  Gagal mencatat alasan sebagai komentar:", err)
		}
	}

	c.JSON(http.StatusOK, gin.H{"message": "Status konten berhasil dipindah", "data": toContentResponse(content)})
}

// @Summary Hapus rencana konten
// @Description Menghapus konten dari kalender pemasaran
// @Tags Contents
// @Produce json
// @Param id path string true "ID Konten"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/contents/{id} [delete]
func DeleteContent(c *gin.Context) {
	var content models.ContentPlan
	if err := config.DB.First(&content, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Konten tidak ditemukan"})
		return
	}

	if !isAdmin(c) {
		if !isContentOwner(content, middleware.CurrentUserID(c)) {
			c.JSON(http.StatusForbidden, gin.H{"error": "Anda hanya dapat menghapus konten milik Anda sendiri"})
			return
		}
		if !isContentUnapproved(content.Status) {
			c.JSON(http.StatusForbidden, gin.H{"error": "Konten yang sudah disetujui hanya dapat dihapus Admin"})
			return
		}
	}

	config.DB.Model(&content).Association("PICs").Clear()
	if err := config.DB.Delete(&content).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus konten"})
		return
	}
	config.DB.Where("content_id = ?", content.ID).Delete(&models.Notification{})
	config.DB.Where("content_id = ?", content.ID).Delete(&models.ContentComment{})
	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus rencana konten", content.Title)
	c.JSON(http.StatusOK, gin.H{"message": "Konten berhasil dihapus"})
}
