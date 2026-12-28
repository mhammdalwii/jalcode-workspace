package controllers

import (
	"fmt"
	"math"
	"net/http"
	"sort"
	"time"

	"jalcode-api/config"
	"jalcode-api/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Laporan keuangan bulanan: laba-rugi, arus kas per rekening, pendapatan per proyek,
// piutang akhir bulan, estimasi PPh Final UMKM, dan rincian transaksi.

// pphFinalRate: PPh Final UMKM (PP 55/2022) 0,5% dari omzet bruto. Hanya estimasi.
const pphFinalRate = 0.005

type reportAccount struct {
	ID      uint   `json:"id"`
	Name    string `json:"name"`
	Type    string `json:"type"`
	Opening int64  `json:"opening"` // saldo awal bulan
	In      int64  `json:"in"`      // pemasukan + transfer masuk
	Out     int64  `json:"out"`     // pengeluaran + transfer keluar
	Closing int64  `json:"closing"` // saldo akhir bulan
}

type reportProject struct {
	ProjectID *uint  `json:"project_id"`
	Title     string `json:"title"`
	Client    string `json:"client"`
	Amount    int64  `json:"amount"`
}

type reportReceivable struct {
	InvoiceID     uint   `json:"invoice_id"`
	InvoiceNumber string `json:"invoice_number"`
	ProjectTitle  string `json:"project_title"`
	Client        string `json:"client"`
	DueDate       string `json:"due_date"`
	Amount        int64  `json:"amount"`
	Remaining     int64  `json:"remaining"`
	Overdue       bool   `json:"overdue"` // sudah lewat jatuh tempo per akhir bulan
}

type reportTransaction struct {
	ID            uint   `json:"id"`
	Date          string `json:"date"`
	Type          string `json:"type"`
	Category      string `json:"category"`
	CategoryLabel string `json:"category_label"`
	Business      bool   `json:"business"`
	Description   string `json:"description"`
	Account       string `json:"account"`
	ToAccount     string `json:"to_account,omitempty"`
	Project       string `json:"project,omitempty"`
	Invoice       string `json:"invoice,omitempty"`
	Member        string `json:"member,omitempty"`
	Amount        int64  `json:"amount"`
}

type monthlyReport struct {
	Month       string              `json:"month"`
	Start       string              `json:"start"`
	End         string              `json:"end"` // hari terakhir bulan
	GeneratedAt time.Time           `json:"generated_at"`
	Totals      monthTotals         `json:"totals"`
	Previous    monthTotals         `json:"previous"`
	Income      []categoryTotal     `json:"income_by_category"`
	Expense     []categoryTotal     `json:"expense_by_category"`
	Accounts    []reportAccount     `json:"accounts"`
	Projects    []reportProject     `json:"income_by_project"`
	Receivables []reportReceivable  `json:"receivables"`
	Invoiced    gin.H               `json:"invoiced"` // invoice diterbitkan bulan ini
	Tax         gin.H               `json:"tax"`
	Commissions gin.H               `json:"commissions"`
	Txs         []reportTransaction `json:"transactions"`
	// Lock: data tutup buku bila bulan ini sudah dikunci (laporan final), nil bila masih sementara.
	Lock gin.H `json:"lock"`
}

func monthTotalsBetween(db *gorm.DB, start, end time.Time) (monthTotals, []categoryTotal) {
	var rows []struct {
		Type     string
		Category string
		Total    int64
	}
	db.Model(&models.FinanceTransaction{}).Select("type, category, SUM(amount) AS total").
		Where("date >= ? AND date < ? AND type <> ?", start, end, models.TxTransfer).
		Group("type, category").Scan(&rows)
	m := monthTotals{Month: start.Format("2006-01")}
	cats := make([]categoryTotal, 0, len(rows))
	for _, r := range rows {
		m.add(r.Type, r.Category, r.Total)
		cats = append(cats, categoryTotal{r.Category, categoryLabel(r.Category), r.Type, isBusinessCategory(r.Category), r.Total})
	}
	sort.Slice(cats, func(i, j int) bool { return cats[i].Amount > cats[j].Amount })
	return m, cats
}

// accountFlows: saldo awal, arus masuk/keluar, dan saldo akhir per rekening untuk periode [start, end).
func accountFlows(db *gorm.DB, start, end time.Time) ([]reportAccount, error) {
	var accounts []models.FinanceAccount
	if err := db.Order("archived asc, id asc").Find(&accounts).Error; err != nil {
		return nil, err
	}
	type flow struct{ before, in, out int64 }
	flows := map[uint]*flow{}
	get := func(id uint) *flow {
		if flows[id] == nil {
			flows[id] = &flow{}
		}
		return flows[id]
	}
	var rows []struct {
		AccountID   uint
		ToAccountID *uint
		Type        string
		IsBefore    bool
		Total       int64
	}
	if err := db.Model(&models.FinanceTransaction{}).
		Select("account_id, to_account_id, type, date < ? AS is_before, SUM(amount) AS total", start).
		Where("date < ?", end).
		Group("account_id, to_account_id, type, is_before").Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		from := get(r.AccountID)
		switch {
		case r.Type == models.TxIncome && r.IsBefore:
			from.before += r.Total
		case r.Type == models.TxIncome:
			from.in += r.Total
		case r.IsBefore:
			from.before -= r.Total
		default:
			from.out += r.Total
		}
		if r.Type == models.TxTransfer && r.ToAccountID != nil {
			to := get(*r.ToAccountID)
			if r.IsBefore {
				to.before += r.Total
			} else {
				to.in += r.Total
			}
		}
	}
	out := make([]reportAccount, 0, len(accounts))
	for _, a := range accounts {
		f := get(a.ID)
		ra := reportAccount{ID: a.ID, Name: a.Name, Type: a.Type, Opening: a.OpeningBalance + f.before, In: f.in, Out: f.out}
		ra.Closing = ra.Opening + ra.In - ra.Out
		// Rekening yang diarsipkan dan tidak bersaldo/bergerak tidak perlu muncul.
		if a.Archived && ra.Opening == 0 && ra.In == 0 && ra.Out == 0 {
			continue
		}
		out = append(out, ra)
	}
	return out, nil
}

// receivablesAt: sisa invoice yang belum dibayar per akhir periode (uang yang tercatat sebelum end).
func receivablesAt(db *gorm.DB, end time.Time) []reportReceivable {
	var invoices []models.Invoice
	db.Preload("Project.Client").Where("issue_date < ?", end).Order("due_date asc, id asc").Find(&invoices)
	if len(invoices) == 0 {
		return []reportReceivable{}
	}
	paidAll := invoicePaidMap(db)
	var rows []struct {
		InvoiceID uint
		Total     int64
	}
	db.Model(&models.FinanceTransaction{}).Select("invoice_id, SUM(amount) AS total").
		Where("type = ? AND category = ? AND invoice_id IS NOT NULL AND date < ?", models.TxIncome, CatClientPayment, end).
		Group("invoice_id").Scan(&rows)
	paidBefore := map[uint]int64{}
	for _, r := range rows {
		paidBefore[r.InvoiceID] = r.Total
	}
	out := []reportReceivable{}
	lastDay := end.AddDate(0, 0, -1)
	for _, inv := range invoices {
		if isDraftStatus(inv.Status) {
			continue
		}
		// Invoice lama yang ditandai lunas tanpa pembayaran tercatat: tanggal lunasnya tidak diketahui,
		// uangnya sudah termasuk saldo awal rekening. Tidak dihitung piutang.
		if isPaidStatus(inv.Status) && paidAll[inv.ID] == 0 {
			continue
		}
		remaining := rupiah(inv.Amount) - paidBefore[inv.ID]
		if remaining <= 0 {
			continue
		}
		r := reportReceivable{
			InvoiceID: inv.ID, InvoiceNumber: inv.InvoiceNumber, ProjectTitle: inv.Project.Title,
			DueDate: inv.DueDate.Format("2006-01-02"), Amount: rupiah(inv.Amount), Remaining: remaining,
			Overdue: !inv.DueDate.IsZero() && inv.DueDate.Before(lastDay),
		}
		if c := inv.Project.Client; c != nil {
			r.Client = c.Company
			if r.Client == "" {
				r.Client = c.Name
			}
		}
		out = append(out, r)
	}
	return out
}

func buildMonthlyReport(db *gorm.DB, start time.Time) (monthlyReport, error) {
	end := start.AddDate(0, 1, 0)
	rep := monthlyReport{
		Month: start.Format("2006-01"), Start: start.Format("2006-01-02"), End: end.AddDate(0, 0, -1).Format("2006-01-02"),
		GeneratedAt: time.Now(), Income: []categoryTotal{}, Expense: []categoryTotal{},
	}
	var cats []categoryTotal
	rep.Totals, cats = monthTotalsBetween(db, start, end)
	rep.Previous, _ = monthTotalsBetween(db, start.AddDate(0, -1, 0), start)
	for _, c := range cats {
		if c.Type == models.TxIncome {
			rep.Income = append(rep.Income, c)
		} else {
			rep.Expense = append(rep.Expense, c)
		}
	}

	var lock models.FinancePeriodLock
	if db.Preload("LockedBy").Where("month = ?", rep.Month).First(&lock).Error == nil {
		rep.Lock = lockJSON(lock)
	}

	accounts, err := accountFlows(db, start, end)
	if err != nil {
		return rep, err
	}
	rep.Accounts = accounts

	// Pendapatan usaha per proyek
	var projRows []struct {
		ProjectID *uint
		Total     int64
	}
	businessIncome := []string{}
	for _, c := range financeCategories {
		if c.Type == models.TxIncome && c.Business {
			businessIncome = append(businessIncome, c.Key)
		}
	}
	db.Model(&models.FinanceTransaction{}).Select("project_id, SUM(amount) AS total").
		Where("date >= ? AND date < ? AND type = ? AND category IN ?", start, end, models.TxIncome, businessIncome).
		Group("project_id").Scan(&projRows)
	ids := []uint{}
	for _, r := range projRows {
		if r.ProjectID != nil {
			ids = append(ids, *r.ProjectID)
		}
	}
	projects := map[uint]models.Project{}
	if len(ids) > 0 {
		var ps []models.Project
		db.Preload("Client").Select("id, title, client_id").Where("id IN ?", ids).Find(&ps)
		for _, p := range ps {
			projects[p.ID] = p
		}
	}
	rep.Projects = make([]reportProject, 0, len(projRows))
	for _, r := range projRows {
		rp := reportProject{ProjectID: r.ProjectID, Amount: r.Total, Title: "Tanpa proyek"}
		if r.ProjectID != nil {
			if p, ok := projects[*r.ProjectID]; ok {
				rp.Title = p.Title
				if p.Client != nil {
					rp.Client = p.Client.Company
					if rp.Client == "" {
						rp.Client = p.Client.Name
					}
				}
			} else {
				rp.Title = "Proyek terhapus"
			}
		}
		rep.Projects = append(rep.Projects, rp)
	}
	sort.Slice(rep.Projects, func(i, j int) bool { return rep.Projects[i].Amount > rep.Projects[j].Amount })

	rep.Receivables = receivablesAt(db, end)

	var invoiced struct {
		Count int64
		Total float64
	}
	db.Model(&models.Invoice{}).Select("COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total").
		Where("issue_date >= ? AND issue_date < ? AND status <> ?", start, end, models.InvoiceStatusDraft).Scan(&invoiced)
	rep.Invoiced = gin.H{"count": invoiced.Count, "amount": rupiah(invoiced.Total)}

	omzet := rep.Totals.Income
	rep.Tax = gin.H{
		"omzet":     omzet,
		"rate":      pphFinalRate,
		"pph_final": int64(math.Round(float64(omzet) * pphFinalRate)),
		"due_date":  end.AddDate(0, 0, 14).Format("2006-01-02"), // disetor paling lambat tanggal 15 bulan berikutnya
	}

	var commission struct {
		Count int64
		Total int64
	}
	db.Model(&models.FinanceTransaction{}).Select("COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total").
		Where("date >= ? AND date < ? AND type = ? AND category = ?", start, end, models.TxExpense, CatCommission).Scan(&commission)
	rep.Commissions = gin.H{"paid_count": commission.Count, "paid_amount": commission.Total}

	var txs []models.FinanceTransaction
	if err := preloadTx(db.Model(&models.FinanceTransaction{})).
		Where("date >= ? AND date < ?", start, end).Order("date asc, id asc").Find(&txs).Error; err != nil {
		return rep, err
	}
	rep.Txs = make([]reportTransaction, 0, len(txs))
	for _, t := range txs {
		rt := reportTransaction{
			ID: t.ID, Date: t.Date.Format("2006-01-02"), Type: t.Type, Category: t.Category,
			CategoryLabel: categoryLabel(t.Category), Business: isBusinessCategory(t.Category),
			Description: t.Description, Amount: t.Amount,
		}
		if t.Account != nil {
			rt.Account = t.Account.Name
		}
		if t.ToAccount != nil {
			rt.ToAccount = t.ToAccount.Name
		}
		if t.Project != nil {
			rt.Project = t.Project.Title
		}
		if t.Invoice != nil {
			rt.Invoice = t.Invoice.InvoiceNumber
		}
		if t.Member != nil {
			rt.Member = t.Member.Name
		}
		rep.Txs = append(rep.Txs, rt)
	}
	return rep, nil
}

// reportMonth: ?month=YYYY-MM wajib valid dan bukan bulan yang akan datang.
func reportMonth(c *gin.Context) (time.Time, bool) {
	start, err := time.ParseInLocation("2006-01", c.Query("month"), time.Local)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format bulan harus YYYY-MM"})
		return time.Time{}, false
	}
	now := time.Now()
	if start.After(time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Laporan untuk bulan yang akan datang belum tersedia"})
		return time.Time{}, false
	}
	return start, true
}

// GetMonthlyReport: GET /api/finance/report?month=YYYY-MM
func GetMonthlyReport(c *gin.Context) {
	start, ok := reportMonth(c)
	if !ok {
		return
	}
	rep, err := buildMonthlyReport(config.DB, start)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyusun laporan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": rep})
}

// ExportMonthlyReport: GET /api/finance/report/export?month=YYYY-MM → file Excel (.xlsx).
func ExportMonthlyReport(c *gin.Context) {
	start, ok := reportMonth(c)
	if !ok {
		return
	}
	rep, err := buildMonthlyReport(config.DB, start)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyusun laporan"})
		return
	}
	file, err := monthlyReportXLSX(rep)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat file Excel"})
		return
	}
	name := fmt.Sprintf("Laporan-Keuangan-%s.xlsx", rep.Month)
	c.Header("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, name))
	c.Data(http.StatusOK, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", file)
}
