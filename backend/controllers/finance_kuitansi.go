package controllers

import (
	"fmt"
	"net/http"

	"jalcode-api/config"
	"jalcode-api/models"

	"github.com/gin-gonic/gin"
)

// kuitansiNumber: nomor kuitansi tetap per transaksi, mis. KW/JC/2026/00042.
func kuitansiNumber(t models.FinanceTransaction) string {
	return fmt.Sprintf("KW/JC/%d/%05d", t.Date.Year(), t.ID)
}

// @Summary Data kuitansi pembayaran klien
// @Description Data untuk mencetak kuitansi dari satu pembayaran klien: penerima, nominal, invoice, dan sisa tagihan setelah pembayaran ini
// @Tags Finance
// @Produce json
// @Param id path int true "ID transaksi"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/finance/transactions/{id}/kuitansi [get]
func GetTransactionKuitansi(c *gin.Context) {
	db := config.DB
	var t models.FinanceTransaction
	if err := db.Preload("Account").First(&t, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi tidak ditemukan"})
		return
	}
	if t.Type != models.TxIncome || t.Category != CatClientPayment || t.InvoiceID == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Kuitansi hanya tersedia untuk pembayaran klien atas invoice"})
		return
	}
	var inv models.Invoice
	if err := db.Preload("Project").Preload("Project.Client").First(&inv, *t.InvoiceID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Invoice pembayaran ini sudah dihapus"})
		return
	}

	// Total dibayar sampai pembayaran ini (urut tanggal, lalu urutan pencatatan), agar kuitansi
	// yang dicetak ulang belakangan tetap menunjukkan sisa tagihan pada saat pembayaran itu.
	var paidToDate int64
	db.Model(&models.FinanceTransaction{}).
		Where("type = ? AND category = ? AND invoice_id = ?", models.TxIncome, CatClientPayment, inv.ID).
		Where("date < ? OR (date = ? AND id <= ?)", t.Date, t.Date, t.ID).
		Select("COALESCE(SUM(amount), 0)").Scan(&paidToDate)
	remaining := rupiah(inv.Amount) - paidToDate
	if remaining < 0 {
		remaining = 0
	}

	account := gin.H{}
	if t.Account != nil {
		account = gin.H{"name": t.Account.Name, "type": t.Account.Type}
	}
	client := gin.H{}
	if inv.Project.ClientID != nil {
		cl := inv.Project.Client
		client = gin.H{"name": cl.Name, "company": cl.Company, "address": cl.Address}
	}

	c.JSON(http.StatusOK, gin.H{"data": gin.H{
		"number":      kuitansiNumber(t),
		"date":        t.Date.Format("2006-01-02"),
		"amount":      t.Amount,
		"description": t.Description,
		"account":     account,
		"invoice": gin.H{
			"id": inv.ID, "number": inv.InvoiceNumber, "amount": rupiah(inv.Amount),
			"termin_no": inv.TerminNo, "termin_total": inv.TerminTotal, "termin_label": inv.TerminLabel,
		},
		"project":         gin.H{"id": inv.Project.ID, "title": inv.Project.Title},
		"client":          client,
		"paid_to_date":    paidToDate,
		"remaining_after": remaining,
	}})
}
