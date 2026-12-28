package controllers

import (
	"fmt"
	"log"
	"math"
	"time"

	"jalcode-api/config"
	"jalcode-api/models"
)

// Pengingat setor PPh Final UMKM: mulai tanggal 10 setiap bulan, Founder diingatkan sekali
// tentang estimasi PPh bulan lalu (0,5% dari pendapatan usaha yang diterima), yang harus
// disetor paling lambat tanggal 15. Dilewati bila omzet bulan lalu nol atau setoran PPh
// bulan ini sudah tercatat di kas (kategori "Pajak & biaya admin bank" dengan keterangan PPh).

const (
	taxReminderStartDay = 10
	taxDueDay           = 15
	taxCategory         = "tax_fee"
)

// taxEstimateFor: omzet dan estimasi PPh Final untuk bulan yang dimulai pada `start`.
func taxEstimateFor(start time.Time) (omzet, pph int64) {
	totals, _ := monthTotalsBetween(config.DB, start, start.AddDate(0, 1, 0))
	return totals.Income, int64(math.Round(float64(totals.Income) * pphFinalRate))
}

// taxAlreadyPaid: sudah ada setoran PPh yang tercatat sejak awal bulan ini.
func taxAlreadyPaid(monthStart time.Time) bool {
	var n int64
	config.DB.Model(&models.FinanceTransaction{}).
		Where("type = ? AND category = ? AND date >= ? AND description ILIKE ?", models.TxExpense, taxCategory, monthStart, "%pph%").
		Count(&n)
	return n > 0
}

// RunTaxReminders dijalankan setiap jam bersama pengingat lain; aman dipanggil berulang.
func RunTaxReminders(now time.Time) {
	if now.Day() < taxReminderStartDay || now.Day() > taxDueDay {
		return
	}
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	prev := monthStart.AddDate(0, -1, 0)
	omzet, pph := taxEstimateFor(prev)
	if omzet <= 0 || pph <= 0 || taxAlreadyPaid(monthStart) {
		return
	}
	title := fmt.Sprintf("Setor PPh Final %s", idMonthLabel(prev.Format("2006-01")))
	body := fmt.Sprintf("Estimasi Rp%s (0,5%% dari omzet Rp%s). Batas setor %d %s. Catat setorannya di Kas & Laba dengan kategori Pajak dan keterangan \"PPh\".",
		formatThousands(pph), formatThousands(omzet), taxDueDay, idMonthLabel(monthStart.Format("2006-01")))

	rows := []models.Notification{}
	for _, uid := range founderIDs(0) {
		// Satu pengingat per bulan pajak: judul memuat bulan yang dimaksud.
		var n int64
		config.DB.Model(&models.Notification{}).
			Where("user_id = ? AND type = ? AND title = ?", uid, models.NotifTaxReminder, title).
			Count(&n)
		if n == 0 {
			rows = append(rows, models.Notification{UserID: uid, Type: models.NotifTaxReminder, Title: title, Body: body})
		}
	}
	if len(rows) == 0 {
		return
	}
	if err := config.DB.Create(&rows).Error; err != nil {
		log.Println("⚠️  Gagal membuat pengingat pajak:", err)
	}
}
