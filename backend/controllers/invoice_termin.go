package controllers

import (
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"jalcode-api/config"
	"jalcode-api/dto"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const defaultInvoiceDueDays = 7

// nextInvoiceNumber: nomor INV-YYYYMMDD-NNN berikutnya yang belum terpakai pada tanggal itu.
func nextInvoiceNumber(db *gorm.DB, at time.Time) string {
	day := at.Format("20060102")
	var count int64
	db.Model(&models.Invoice{}).Where("invoice_number LIKE ?", "INV-"+day+"%").Count(&count)
	for n := int(count) + 1; ; n++ {
		num := fmt.Sprintf("INV-%s-%03d", day, n)
		var exists int64
		db.Model(&models.Invoice{}).Where("invoice_number = ?", num).Count(&exists)
		if exists == 0 {
			return num
		}
	}
}

// invoiceDate: tanggal hari ini (zona server) disimpan sebagai tengah malam UTC, sama seperti tanggal dari form.
func invoiceDate(now time.Time) time.Time {
	return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
}

func percentLabel(p float64) string { return strconv.FormatFloat(p, 'f', -1, 64) + "%" }

type terminPlan struct {
	Label   string
	Percent float64
	Amount  int64
}

// splitTermin membagi nilai kontrak menjadi termin DP, termin 2 (bila ada), dan pelunasan.
// Pelunasan menampung selisih pembulatan agar jumlah seluruh termin sama persis dengan nilai kontrak.
func splitTermin(total int64, dp, t2 float64) []terminPlan {
	dpAmount := int64(math.Round(float64(total) * dp / 100))
	plans := []terminPlan{{Label: "DP", Percent: dp, Amount: dpAmount}}
	used := dpAmount
	if t2 > 0 {
		t2Amount := int64(math.Round(float64(total) * t2 / 100))
		plans = append(plans, terminPlan{Label: "Termin 2 · progres 80%", Percent: t2, Amount: t2Amount})
		used += t2Amount
	}
	return append(plans, terminPlan{Label: "Pelunasan · sebelum go-live", Percent: 100 - dp - t2, Amount: total - used})
}

// @Summary Buat invoice termin dari SPK
// @Description Membuat invoice DP (langsung terbit) dan termin berikutnya sebagai draf, sesuai nilai & persentase SPK
// @Tags Invoices
// @Accept json
// @Produce json
// @Param body body dto.TerminInvoiceRequest true "Nilai kontrak & termin"
// @Success 201 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/invoices/termin [post]
func CreateTerminInvoices(c *gin.Context) {
	var req dto.TerminInvoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data termin tidak valid: isi nilai kontrak dan persentase DP"})
		return
	}
	if req.DPPercent+req.T2Percent >= 100 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Jumlah DP dan termin 2 harus di bawah 100% agar ada pelunasan"})
		return
	}
	total := rupiah(req.Cost)
	plans := splitTermin(total, req.DPPercent, req.T2Percent)
	for _, p := range plans {
		if p.Amount <= 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Nilai setiap termin harus lebih dari Rp0"})
			return
		}
	}

	var project models.Project
	if err := config.DB.First(&project, req.ProjectID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Proyek tidak ditemukan"})
		return
	}
	dueDays := req.DueDays
	if dueDays == 0 {
		dueDays = defaultInvoiceDueDays
	}
	issue := invoiceDate(time.Now())
	notes := ""
	if spk := strings.TrimSpace(req.SPKNumber); spk != "" {
		notes = "Sesuai SPK " + spk
	}

	errExists := errors.New("exists")
	var created []models.Invoice
	err := config.DB.Transaction(func(tx *gorm.DB) error {
		// Kunci baris proyek agar dua klik bersamaan tidak membuat termin ganda
		if err := tx.Exec("SELECT id FROM projects WHERE id = ? FOR UPDATE", project.ID).Error; err != nil {
			return err
		}
		var existing int64
		tx.Model(&models.Invoice{}).Where("project_id = ? AND termin_total > 0", project.ID).Count(&existing)
		if existing > 0 {
			return errExists
		}
		for i, p := range plans {
			inv := models.Invoice{
				InvoiceNumber: nextInvoiceNumber(tx, issue),
				ProjectID:     project.ID,
				Amount:        float64(p.Amount),
				Status:        models.InvoiceStatusDraft,
				IssueDate:     issue,
				DueDate:       issue,
				ServiceType:   project.Category,
				Notes:         notes,
				TerminNo:      i + 1,
				TerminTotal:   len(plans),
				TerminLabel:   fmt.Sprintf("%s %s", p.Label, percentLabel(p.Percent)),
				Items: []models.InvoiceItem{{
					Description: fmt.Sprintf("Termin %d dari %d — %s (%s) · %s", i+1, len(plans), p.Label, percentLabel(p.Percent), project.Title),
					Quantity:    1,
					Price:       float64(p.Amount),
					Total:       float64(p.Amount),
				}},
			}
			if i == 0 { // DP langsung diterbitkan
				inv.Status = "Unpaid"
				inv.DueDate = issue.AddDate(0, 0, dueDays)
			}
			if err := tx.Create(&inv).Error; err != nil {
				return err
			}
			created = append(created, inv)
		}
		return nil
	})
	if errors.Is(err, errExists) {
		c.JSON(http.StatusConflict, gin.H{"error": "Invoice termin untuk proyek ini sudah dibuat. Lihat di Data Tagihan."})
		return
	}
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat invoice termin"})
		return
	}

	utils.LogActivity(middleware.CurrentUserID(c), "Membuat invoice termin dari SPK", fmt.Sprintf("%s (%d termin)", project.Title, len(created)))
	clearDashboardCache()
	c.JSON(http.StatusCreated, gin.H{"message": "Invoice termin dibuat", "data": created})
}

// @Summary Terbitkan invoice draf
// @Description Mengubah invoice draf menjadi Unpaid dengan tanggal terbit hari ini
// @Tags Invoices
// @Accept json
// @Produce json
// @Param id path string true "ID Invoice"
// @Param body body dto.IssueInvoiceRequest false "Jatuh tempo (hari), bawaan 7"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/invoices/{id}/issue [post]
func IssueInvoice(c *gin.Context) {
	var req dto.IssueInvoiceRequest
	if err := c.ShouldBindJSON(&req); err != nil && !errors.Is(err, io.EOF) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Jatuh tempo harus 0–90 hari"})
		return
	}
	var inv models.Invoice
	if err := config.DB.First(&inv, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Tagihan tidak ditemukan"})
		return
	}
	if !isDraftStatus(inv.Status) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invoice ini sudah diterbitkan"})
		return
	}
	dueDays := req.DueDays
	if dueDays == 0 {
		dueDays = defaultInvoiceDueDays
	}
	issue := invoiceDate(time.Now())
	if err := config.DB.Model(&inv).Updates(map[string]interface{}{
		"status": "Unpaid", "issue_date": issue, "due_date": issue.AddDate(0, 0, dueDays),
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menerbitkan invoice"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menerbitkan tagihan", inv.InvoiceNumber)
	clearDashboardCache()
	c.JSON(http.StatusOK, gin.H{"message": "Invoice diterbitkan"})
}

// ---------------------------------------------------------------------------
// Pengingat tagihan (dijalankan tiap jam oleh StartTaskReminders)
// ---------------------------------------------------------------------------

func invoiceClientLabel(inv models.Invoice) string {
	if inv.Project.ClientID != nil {
		if name := strings.TrimSpace(inv.Project.Client.Company); name != "" {
			return name
		}
		if name := strings.TrimSpace(inv.Project.Client.Name); name != "" {
			return name
		}
	}
	return inv.Project.Title
}

// notifyInvoiceOnce mengirim notifikasi tagihan ke penerima yang belum menerima jenis yang sama
// untuk invoice ini sejak `since`.
func notifyInvoiceOnce(recipients []uint, inv models.Invoice, kind, title, body string, since time.Time) {
	rows := make([]models.Notification, 0, len(recipients))
	for _, uid := range recipients {
		var n int64
		config.DB.Model(&models.Notification{}).
			Where("user_id = ? AND invoice_id = ? AND type = ? AND created_at >= ?", uid, inv.ID, kind, since).
			Count(&n)
		if n > 0 {
			continue
		}
		invID, projectID := inv.ID, inv.ProjectID
		rows = append(rows, models.Notification{UserID: uid, Type: kind, Title: title, Body: body, InvoiceID: &invID, ProjectID: &projectID})
	}
	if len(rows) == 0 {
		return
	}
	if err := config.DB.Create(&rows).Error; err != nil {
		log.Println("⚠️  Gagal membuat notifikasi tagihan:", err)
	}
}

func dayStart(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, t.Location())
}

// RunInvoiceReminders mengingatkan Founder & Admin tentang invoice yang belum lunas:
// sekali saat jatuh tempo tinggal ≤3 hari, lalu saat lewat jatuh tempo dan diulang tiap 7 hari
// (maks. 60 hari ke belakang). Invoice Unpaid yang lewat jatuh tempo ditandai Overdue.
func RunInvoiceReminders(now time.Time) {
	recipients := managerIDs(0)
	today := dayStart(now)

	var invoices []models.Invoice
	config.DB.Preload("Project").Preload("Project.Client").
		Where("LOWER(status) IN ?", []string{"unpaid", "overdue"}).
		Where("due_date < ? AND due_date >= ?", today.AddDate(0, 0, 5), today.AddDate(0, 0, -61)).
		Find(&invoices)
	if len(invoices) == 0 {
		return
	}
	paid := invoicePaidMap(config.DB)
	changed := false
	for _, inv := range invoices {
		remaining := invoiceRemaining(inv, paid[inv.ID])
		if remaining <= 0 {
			continue
		}
		due := dayStart(inv.DueDate.In(now.Location()))
		days := int(math.Round(due.Sub(today).Hours() / 24))
		body := fmt.Sprintf("%s · %s · sisa Rp%s", inv.InvoiceNumber, invoiceClientLabel(inv), formatThousands(remaining))

		switch {
		case days >= 0 && days <= 3:
			title := fmt.Sprintf("Tagihan jatuh tempo %d hari lagi", days)
			switch days {
			case 0:
				title = "Tagihan jatuh tempo hari ini"
			case 1:
				title = "Tagihan jatuh tempo besok"
			}
			notifyInvoiceOnce(recipients, inv, models.NotifInvoiceDueSoon, title, body, due.AddDate(0, 0, -4))
		case days < 0 && days >= -60:
			if strings.EqualFold(strings.TrimSpace(inv.Status), "Unpaid") {
				if err := config.DB.Model(&models.Invoice{}).Where("id = ?", inv.ID).Update("status", "Overdue").Error; err == nil {
					changed = true
				}
			}
			since := today.AddDate(0, 0, -6) // ulangi tiap 7 hari selama belum lunas
			if due.After(since) {
				since = due
			}
			notifyInvoiceOnce(recipients, inv, models.NotifInvoiceOverdue, fmt.Sprintf("Tagihan lewat jatuh tempo %d hari", -days), body, since)
		}
	}
	if changed {
		clearDashboardCache()
	}
}
