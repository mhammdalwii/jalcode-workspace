package controllers

import (
	"fmt"
	"net/http"
	"time"

	"jalcode-api/config"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Tutup buku: bulan yang dikunci Founder tidak bisa lagi diubah transaksinya, sehingga laporan
// bulanan yang sudah dicetak atau dikirim ke konsultan pajak tetap sama dengan datanya.

func monthKey(t time.Time) string { return t.Format("2006-01") }

// lockedMonthMsg: pesan penolakan bila salah satu tanggal jatuh di bulan yang sudah tutup buku.
func lockedMonthMsg(db *gorm.DB, dates ...time.Time) string {
	months := make([]string, 0, len(dates))
	for _, d := range dates {
		if !d.IsZero() {
			months = append(months, monthKey(d))
		}
	}
	if len(months) == 0 {
		return ""
	}
	var lock models.FinancePeriodLock
	if err := db.Where("month IN ?", months).Order("month asc").First(&lock).Error; err != nil {
		return ""
	}
	return fmt.Sprintf("Buku %s sudah ditutup. Minta Founder membuka kuncinya bila perlu koreksi.", idMonthLabel(lock.Month))
}

func anyMonthLocked(db *gorm.DB) bool {
	var n int64
	db.Model(&models.FinancePeriodLock{}).Count(&n)
	return n > 0
}

func lockJSON(l models.FinancePeriodLock) gin.H {
	out := gin.H{"month": l.Month, "locked_at": l.LockedAt, "locked_by_id": l.LockedByID, "locked_by_name": ""}
	if l.LockedBy != nil {
		out["locked_by_name"] = l.LockedBy.Name
	}
	return out
}

// GetFinanceLocks: daftar bulan yang sudah tutup buku (terbaru dulu).
func GetFinanceLocks(c *gin.Context) {
	var locks []models.FinancePeriodLock
	if err := config.DB.Preload("LockedBy").Order("month desc").Find(&locks).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil status tutup buku"})
		return
	}
	data := make([]gin.H, 0, len(locks))
	for _, l := range locks {
		data = append(data, lockJSON(l))
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

// LockFinanceMonth (Founder): POST /api/finance/locks {"month":"YYYY-MM"}. Hanya bulan yang sudah lewat.
func LockFinanceMonth(c *gin.Context) {
	var req struct {
		Month string `json:"month"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak valid"})
		return
	}
	start, err := time.ParseInLocation("2006-01", req.Month, time.Local)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format bulan harus YYYY-MM"})
		return
	}
	now := time.Now()
	if !start.Before(time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tutup buku hanya untuk bulan yang sudah berakhir"})
		return
	}
	lock := models.FinancePeriodLock{Month: monthKey(start), LockedAt: now}
	if uid := middleware.CurrentUserID(c); uid != 0 {
		lock.LockedByID = &uid
	}
	res := config.DB.Where("month = ?", lock.Month).FirstOrCreate(&lock)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menutup buku"})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": fmt.Sprintf("Buku %s sudah ditutup", idMonthLabel(lock.Month))})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menutup buku", idMonthLabel(lock.Month))
	config.DB.Preload("LockedBy").First(&lock, "month = ?", lock.Month)
	c.JSON(http.StatusCreated, gin.H{"message": "Buku " + idMonthLabel(lock.Month) + " ditutup", "data": lockJSON(lock)})
}

// UnlockFinanceMonth (Founder): DELETE /api/finance/locks/:month untuk koreksi.
func UnlockFinanceMonth(c *gin.Context) {
	month := c.Param("month")
	res := config.DB.Where("month = ?", month).Delete(&models.FinancePeriodLock{})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuka kunci"})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Bulan ini belum ditutup"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Membuka kunci tutup buku", idMonthLabel(month))
	c.JSON(http.StatusOK, gin.H{"message": "Kunci " + idMonthLabel(month) + " dibuka"})
}
