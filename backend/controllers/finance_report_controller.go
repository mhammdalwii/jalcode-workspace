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

// parseMonth: "2026-12" → awal bulan (zona waktu server). Kosong/tidak valid = bulan ini.
func parseMonth(s string) time.Time {
	if t, err := time.ParseInLocation("2006-01", strings.TrimSpace(s), time.Local); err == nil {
		return t
	}
	now := time.Now()
	return time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local)
}

type categoryTotal struct {
	Category string `json:"category"`
	Label    string `json:"label"`
	Type     string `json:"type"`
	Business bool   `json:"business"`
	Amount   int64  `json:"amount"`
}

type monthTotals struct {
	Month     string `json:"month"`
	Income    int64  `json:"income"`  // pendapatan usaha
	Expense   int64  `json:"expense"` // biaya usaha
	Profit    int64  `json:"profit"`
	CapitalIn int64  `json:"capital_in"` // setoran modal (bukan pendapatan)
	OwnerDraw int64  `json:"owner_draw"` // ambil pribadi (bukan biaya)
}

func (m *monthTotals) add(txType, category string, amount int64) {
	business := isBusinessCategory(category)
	switch {
	case txType == models.TxIncome && business:
		m.Income += amount
	case txType == models.TxIncome:
		m.CapitalIn += amount
	case txType == models.TxExpense && business:
		m.Expense += amount
	case txType == models.TxExpense:
		m.OwnerDraw += amount
	}
	m.Profit = m.Income - m.Expense
}

type unpaidCommission struct {
	Amount      int64 `json:"amount"`
	Count       int64 `json:"count"`
	ReadyAmount int64 `json:"ready_amount"` // klien sudah melunasi invoice-nya: siap dibayarkan
}

func unpaidCommissions(db *gorm.DB) unpaidCommission {
	var rows []struct {
		Amount float64
		Status string
	}
	db.Table("profit_sharings ps").Select("ps.amount, i.status").
		Joins("JOIN invoices i ON i.id = ps.invoice_id").
		Where("ps.paid_at IS NULL AND ps.amount > 0").Scan(&rows)
	var out unpaidCommission
	for _, r := range rows {
		a := rupiah(r.Amount)
		out.Amount += a
		out.Count++
		if isPaidStatus(r.Status) {
			out.ReadyAmount += a
		}
	}
	return out
}

// GetFinanceSummary: saldo per rekening, untung bulan terpilih, piutang, komisi terutang, dan tren 6 bulan.
func GetFinanceSummary(c *gin.Context) {
	start := parseMonth(c.Query("month"))
	end := start.AddDate(0, 1, 0)
	db := config.DB

	var accounts []models.FinanceAccount
	db.Order("archived asc, id asc").Find(&accounts)
	balances, err := accountBalances(db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung saldo"})
		return
	}
	var total int64
	accountRows := make([]gin.H, 0, len(accounts))
	for _, a := range accounts {
		total += balances[a.ID]
		if a.Archived && balances[a.ID] == 0 {
			continue
		}
		accountRows = append(accountRows, accountJSON(a, balances[a.ID]))
	}

	// Rekap per kategori bulan ini
	var catRows []struct {
		Type     string
		Category string
		Total    int64
	}
	db.Model(&models.FinanceTransaction{}).Select("type, category, SUM(amount) AS total").
		Where("date >= ? AND date < ? AND type <> ?", start, end, models.TxTransfer).
		Group("type, category").Scan(&catRows)
	month := monthTotals{Month: start.Format("2006-01")}
	byCategory := make([]categoryTotal, 0, len(catRows))
	for _, r := range catRows {
		month.add(r.Type, r.Category, r.Total)
		byCategory = append(byCategory, categoryTotal{r.Category, categoryLabel(r.Category), r.Type, isBusinessCategory(r.Category), r.Total})
	}
	sort.Slice(byCategory, func(i, j int) bool { return byCategory[i].Amount > byCategory[j].Amount })

	// Tren 6 bulan sampai bulan terpilih
	trendStart := start.AddDate(0, -5, 0)
	var trendRows []struct {
		Month    string
		Type     string
		Category string
		Total    int64
	}
	db.Model(&models.FinanceTransaction{}).Select("to_char(date, 'YYYY-MM') AS month, type, category, SUM(amount) AS total").
		Where("date >= ? AND date < ? AND type <> ?", trendStart, end, models.TxTransfer).
		Group("month, type, category").Scan(&trendRows)
	trend := make([]monthTotals, 6)
	index := map[string]int{}
	for i := range trend {
		m := trendStart.AddDate(0, i, 0).Format("2006-01")
		trend[i].Month = m
		index[m] = i
	}
	for _, r := range trendRows {
		if i, ok := index[r.Month]; ok {
			trend[i].add(r.Type, r.Category, r.Total)
		}
	}

	// Piutang: sisa invoice yang belum dibayar klien
	var invoices []models.Invoice
	db.Select("id, amount, status, invoice_number").Find(&invoices)
	paid := invoicePaidMap(db)
	var receivable, receivableCount int64
	for _, inv := range invoices {
		if r := invoiceRemaining(inv, paid[inv.ID]); r > 0 {
			receivable += r
			receivableCount++
		}
	}

	commissions := unpaidCommissions(db)
	c.JSON(http.StatusOK, gin.H{"data": gin.H{
		"month":         month,
		"total_balance": total,
		// Saldo dikurangi komisi tim yang belum dibayar: uang yang benar-benar bebas dipakai
		"safe_balance":       total - commissions.Amount,
		"accounts":           accountRows,
		"by_category":        byCategory,
		"trend":              trend,
		"receivables":        gin.H{"amount": receivable, "count": receivableCount},
		"commissions_unpaid": commissions,
	}})
}

// GetFinanceProjects: untung per proyek dari uang yang benar-benar tercatat di kas.
func GetFinanceProjects(c *gin.Context) {
	db := config.DB
	type row struct {
		ProjectID        uint   `json:"project_id"`
		Title            string `json:"title"`
		Client           string `json:"client"`
		Invoiced         int64  `json:"invoiced"`
		Received         int64  `json:"received"`
		CommissionPaid   int64  `json:"commission_paid"`
		OtherCost        int64  `json:"other_cost"`
		Profit           int64  `json:"profit"`
		CommissionUnpaid int64  `json:"commission_unpaid"`
		Receivable       int64  `json:"receivable"`
	}
	rows := map[uint]*row{}
	get := func(id uint) *row {
		if rows[id] == nil {
			rows[id] = &row{ProjectID: id}
		}
		return rows[id]
	}

	var txRows []struct {
		ProjectID uint
		Type      string
		Category  string
		Total     int64
	}
	db.Model(&models.FinanceTransaction{}).Select("project_id, type, category, SUM(amount) AS total").
		Where("project_id IS NOT NULL AND type <> ?", models.TxTransfer).
		Group("project_id, type, category").Scan(&txRows)
	for _, t := range txRows {
		if !isBusinessCategory(t.Category) {
			continue
		}
		r := get(t.ProjectID)
		switch {
		case t.Type == models.TxIncome:
			r.Received += t.Total
		case t.Category == CatCommission:
			r.CommissionPaid += t.Total
		default:
			r.OtherCost += t.Total
		}
	}

	var invoices []models.Invoice
	db.Select("id, project_id, amount, status").Find(&invoices)
	paid := invoicePaidMap(db)
	for _, inv := range invoices {
		if isDraftStatus(inv.Status) {
			continue // termin yang belum diterbitkan belum dihitung sebagai tagihan
		}
		r := get(inv.ProjectID)
		r.Invoiced += rupiah(inv.Amount)
		r.Receivable += invoiceRemaining(inv, paid[inv.ID])
	}

	var unpaid []struct {
		ProjectID uint
		Amount    float64
	}
	db.Table("profit_sharings ps").Select("i.project_id, ps.amount").
		Joins("JOIN invoices i ON i.id = ps.invoice_id").Where("ps.paid_at IS NULL").Scan(&unpaid)
	for _, u := range unpaid {
		get(u.ProjectID).CommissionUnpaid += rupiah(u.Amount)
	}

	ids := make([]uint, 0, len(rows))
	for id := range rows {
		ids = append(ids, id)
	}
	var projects []models.Project
	if len(ids) > 0 {
		db.Preload("Client").Select("id, title, client_id").Where("id IN ?", ids).Find(&projects)
	}
	data := make([]row, 0, len(projects))
	for _, p := range projects {
		r := rows[p.ID]
		r.Title = p.Title
		if p.Client != nil {
			r.Client = p.Client.Company
		}
		r.Profit = r.Received - r.CommissionPaid - r.OtherCost
		data = append(data, *r)
	}
	sort.Slice(data, func(i, j int) bool {
		if data[i].Received != data[j].Received {
			return data[i].Received > data[j].Received
		}
		return data[i].Invoiced > data[j].Invoiced
	})
	c.JSON(http.StatusOK, gin.H{"data": data})
}

// ---------------------------------------------------------------------------
// Komisi tim (dari kalkulator bagi hasil)
// ---------------------------------------------------------------------------

type commissionRow struct {
	ID            uint       `json:"id"`
	InvoiceID     uint       `json:"invoice_id"`
	InvoiceNumber string     `json:"invoice_number"`
	InvoiceStatus string     `json:"invoice_status"`
	ProjectID     uint       `json:"project_id"`
	ProjectTitle  string     `json:"project_title"`
	MemberID      uint       `json:"member_id"`
	MemberName    string     `json:"member_name"`
	Amount        int64      `json:"amount"`
	PaidAt        *time.Time `json:"paid_at"`
	TransactionID *uint      `json:"transaction_id"`
	ClientPaid    bool       `json:"client_paid"`
}

// GetFinanceCommissions: status=unpaid (default) | paid | all.
func GetFinanceCommissions(c *gin.Context) {
	var raw []struct {
		ID            uint
		InvoiceID     uint
		InvoiceNumber string
		InvoiceStatus string
		ProjectID     uint
		ProjectTitle  string
		MemberID      uint
		MemberName    string
		Amount        float64
		PaidAt        *time.Time
		TransactionID *uint
	}
	q := config.DB.Table("profit_sharings ps").
		Select("ps.id, ps.invoice_id, i.invoice_number, i.status AS invoice_status, i.project_id, p.title AS project_title, ps.member_id, m.name AS member_name, ps.amount, ps.paid_at, ps.transaction_id").
		Joins("JOIN invoices i ON i.id = ps.invoice_id").
		Joins("LEFT JOIN projects p ON p.id = i.project_id").
		Joins("LEFT JOIN team_members m ON m.id = ps.member_id").
		Where("ps.amount > 0")
	switch c.DefaultQuery("status", "unpaid") {
	case "unpaid":
		q = q.Where("ps.paid_at IS NULL").Order("i.status = 'Paid' DESC, ps.id ASC")
	case "paid":
		q = q.Where("ps.paid_at IS NOT NULL").Order("ps.paid_at DESC")
	default:
		q = q.Order("ps.id DESC")
	}
	if err := q.Limit(1000).Scan(&raw).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil komisi"})
		return
	}
	data := make([]commissionRow, 0, len(raw))
	for _, r := range raw {
		data = append(data, commissionRow{r.ID, r.InvoiceID, r.InvoiceNumber, r.InvoiceStatus, r.ProjectID, r.ProjectTitle, r.MemberID, r.MemberName, rupiah(r.Amount), r.PaidAt, r.TransactionID, isPaidStatus(r.InvoiceStatus)})
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

// PayCommission menandai komisi sudah dibayar. record=true mencatat pengeluaran kas
// (rekening & tanggal wajib); record=false untuk komisi yang dulu dibayar di luar catatan kas.
func PayCommission(c *gin.Context) {
	var req struct {
		Record    bool   `json:"record"`
		AccountID uint   `json:"account_id"`
		Date      string `json:"date"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak valid"})
		return
	}
	var ps models.ProfitSharing
	if err := config.DB.Preload("Member").First(&ps, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Komisi tidak ditemukan"})
		return
	}
	var inv models.Invoice
	if err := config.DB.First(&inv, ps.InvoiceID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Invoice komisi ini sudah dihapus"})
		return
	}
	amount := rupiah(ps.Amount)
	if amount <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nominal komisi kosong"})
		return
	}

	var tx models.FinanceTransaction
	err := config.DB.Transaction(func(db *gorm.DB) error {
		now := time.Now()
		var txID *uint
		if req.Record {
			memberID := ps.MemberID
			in := txInput{
				Type: models.TxExpense, Date: req.Date, Amount: amount, AccountID: req.AccountID, Category: CatCommission,
				Description: fmt.Sprintf("Komisi %s · %s", ps.Member.Name, inv.InvoiceNumber), InvoiceID: &inv.ID, MemberID: &memberID,
			}
			if msg := buildTransaction(db, in, &tx, nil); msg != "" {
				return validationError(msg)
			}
			if uid := middleware.CurrentUserID(c); uid != 0 {
				tx.CreatedByID = &uid
			}
			if err := db.Create(&tx).Error; err != nil {
				return err
			}
			txID = &tx.ID
		}
		// Bersyarat agar dua klik bersamaan tidak mencatat pengeluaran dua kali
		res := db.Model(&models.ProfitSharing{}).Where("id = ? AND paid_at IS NULL", ps.ID).
			Updates(map[string]interface{}{"paid_at": now, "transaction_id": txID})
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return errAlreadyPaid
		}
		return nil
	})
	if err == errAlreadyPaid {
		c.JSON(http.StatusConflict, gin.H{"error": "Komisi ini sudah ditandai dibayar"})
		return
	}
	if writeTxError(c, err) {
		return
	}
	detail := fmt.Sprintf("%s Rp%s (%s)", ps.Member.Name, formatThousands(amount), inv.InvoiceNumber)
	if !req.Record {
		detail += " tanpa catatan kas"
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Membayar komisi tim", detail)
	c.JSON(http.StatusOK, gin.H{"message": "Komisi ditandai sudah dibayar"})
}

var errAlreadyPaid = validationError("already paid")

// UnpayCommission (Founder): batalkan tanda dibayar; pengeluaran kas terkait ikut dihapus.
func UnpayCommission(c *gin.Context) {
	var ps models.ProfitSharing
	if err := config.DB.Preload("Member").First(&ps, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Komisi tidak ditemukan"})
		return
	}
	if ps.PaidAt == nil {
		c.JSON(http.StatusConflict, gin.H{"error": "Komisi ini belum dibayar"})
		return
	}
	if ps.TransactionID != nil {
		var t models.FinanceTransaction
		if config.DB.Select("id, date").First(&t, *ps.TransactionID).Error == nil {
			if msg := lockedMonthMsg(config.DB, t.Date); msg != "" {
				c.JSON(http.StatusBadRequest, gin.H{"error": msg})
				return
			}
		}
	}
	var receipt string
	err := config.DB.Transaction(func(db *gorm.DB) error {
		if ps.TransactionID != nil {
			var t models.FinanceTransaction
			if db.First(&t, *ps.TransactionID).Error == nil {
				receipt = t.ReceiptURL
				return deleteTransaction(db, t) // sekaligus mengosongkan paid_at
			}
		}
		return db.Model(&models.ProfitSharing{}).Where("id = ?", ps.ID).
			Updates(map[string]interface{}{"paid_at": nil, "transaction_id": nil}).Error
	})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan pembayaran komisi"})
		return
	}
	removeReceiptFile(receipt)
	utils.LogActivity(middleware.CurrentUserID(c), "Membatalkan pembayaran komisi", fmt.Sprintf("%s Rp%s", ps.Member.Name, formatThousands(rupiah(ps.Amount))))
	c.JSON(http.StatusOK, gin.H{"message": "Pembayaran komisi dibatalkan"})
}
