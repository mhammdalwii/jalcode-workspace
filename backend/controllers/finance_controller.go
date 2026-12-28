package controllers

import (
	"errors"
	"fmt"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"jalcode-api/config"
	"jalcode-api/filesign"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Aturan akses keuangan: Founder & Admin boleh melihat dan mencatat.
// Mengubah/menghapus transaksi, mengelola rekening & saldo awal, dan membatalkan pembayaran komisi
// hanya Founder, agar catatan kas tidak bisa diubah diam-diam.

// Kategori transaksi. Business=false berarti uang pemilik (modal masuk / ambil pribadi):
// memengaruhi saldo, tetapi bukan pendapatan atau biaya usaha sehingga tidak dihitung ke untung.
type financeCategory struct {
	Key      string `json:"key"`
	Label    string `json:"label"`
	Type     string `json:"type"`
	Business bool   `json:"business"`
}

const (
	CatClientPayment = "client_payment"
	CatCommission    = "commission"
	CatTransfer      = "transfer"
)

var financeCategories = []financeCategory{
	{CatClientPayment, "Pembayaran klien", models.TxIncome, true},
	{"other_income", "Pemasukan lain", models.TxIncome, true},
	{"capital", "Setoran modal", models.TxIncome, false},
	{CatCommission, "Komisi tim", models.TxExpense, true},
	{"project_cost", "Biaya proyek", models.TxExpense, true},
	{"hosting", "Hosting & domain", models.TxExpense, true},
	{"software", "Software & langganan", models.TxExpense, true},
	{"marketing", "Iklan & marketing", models.TxExpense, true},
	{"salary", "Gaji & honor", models.TxExpense, true},
	{"equipment", "Peralatan", models.TxExpense, true},
	{"operational", "Operasional", models.TxExpense, true},
	{"tax_fee", "Pajak & biaya admin bank", models.TxExpense, true},
	{"other_expense", "Pengeluaran lain", models.TxExpense, true},
	{"owner_draw", "Ambil pribadi (prive)", models.TxExpense, false},
}

var accountTypes = map[string]string{models.AccountBank: "Bank", models.AccountEwallet: "E-wallet", models.AccountCash: "Tunai"}

const maxTxAmount = int64(1_000_000_000_000) // Rp 1 triliun: batas wajar untuk menangkap salah ketik

func findCategory(key string) (financeCategory, bool) {
	for _, c := range financeCategories {
		if c.Key == key {
			return c, true
		}
	}
	return financeCategory{}, false
}

func isBusinessCategory(key string) bool {
	c, ok := findCategory(key)
	return ok && c.Business
}

func categoryLabel(key string) string {
	if key == CatTransfer {
		return "Pindah saldo"
	}
	if c, ok := findCategory(key); ok {
		return c.Label
	}
	return key
}

// rupiah membulatkan nominal invoice (float) ke rupiah penuh.
func rupiah(v float64) int64 { return int64(math.Round(v)) }

func parseDay(s string) (time.Time, bool) {
	t, err := time.ParseInLocation("2006-01-02", strings.TrimSpace(s), time.Local)
	return t, err == nil
}

func todayLocal() time.Time {
	now := time.Now()
	return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.Local)
}

func clearDashboardCache() {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
}

// ---------------------------------------------------------------------------
// Meta & rekening
// ---------------------------------------------------------------------------

// GetFinanceMeta: daftar kategori & jenis rekening, satu sumber untuk frontend.
func GetFinanceMeta(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"categories": financeCategories, "account_types": accountTypes}})
}

// accountBalances = saldo awal + uang masuk − uang keluar − transfer keluar + transfer masuk.
func accountBalances(db *gorm.DB) (map[uint]int64, error) {
	var accounts []models.FinanceAccount
	if err := db.Find(&accounts).Error; err != nil {
		return nil, err
	}
	out := make(map[uint]int64, len(accounts))
	for _, a := range accounts {
		out[a.ID] = a.OpeningBalance
	}
	var rows []struct {
		AccountID uint
		Delta     int64
	}
	if err := db.Model(&models.FinanceTransaction{}).
		Select("account_id, SUM(CASE WHEN type = ? THEN amount ELSE -amount END) AS delta", models.TxIncome).
		Group("account_id").Scan(&rows).Error; err != nil {
		return nil, err
	}
	for _, r := range rows {
		out[r.AccountID] += r.Delta
	}
	var incoming []struct {
		ToAccountID uint
		Total       int64
	}
	if err := db.Model(&models.FinanceTransaction{}).
		Select("to_account_id, SUM(amount) AS total").
		Where("type = ? AND to_account_id IS NOT NULL", models.TxTransfer).
		Group("to_account_id").Scan(&incoming).Error; err != nil {
		return nil, err
	}
	for _, r := range incoming {
		out[r.ToAccountID] += r.Total
	}
	return out, nil
}

func accountJSON(a models.FinanceAccount, balance int64) gin.H {
	return gin.H{
		"id": a.ID, "name": a.Name, "type": a.Type, "type_label": accountTypes[a.Type],
		"opening_balance": a.OpeningBalance, "balance": balance, "archived": a.Archived,
		"created_at": a.CreatedAt,
	}
}

func GetFinanceAccounts(c *gin.Context) {
	var accounts []models.FinanceAccount
	if err := config.DB.Order("archived asc, id asc").Find(&accounts).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil rekening"})
		return
	}
	balances, err := accountBalances(config.DB)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghitung saldo"})
		return
	}
	data := make([]gin.H, 0, len(accounts))
	for _, a := range accounts {
		data = append(data, accountJSON(a, balances[a.ID]))
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

type accountInput struct {
	Name           string `json:"name"`
	Type           string `json:"type"`
	OpeningBalance int64  `json:"opening_balance"`
	Archived       bool   `json:"archived"`
}

func (in *accountInput) validate(excludeID uint) string {
	in.Name = strings.Join(strings.Fields(in.Name), " ")
	if in.Name == "" || len([]rune(in.Name)) > 80 {
		return "Nama rekening wajib diisi (maksimal 80 karakter)"
	}
	if _, ok := accountTypes[in.Type]; !ok {
		return "Jenis rekening tidak dikenal"
	}
	if in.OpeningBalance < -maxTxAmount || in.OpeningBalance > maxTxAmount {
		return "Saldo awal tidak wajar"
	}
	var n int64
	config.DB.Model(&models.FinanceAccount{}).Where("LOWER(name) = LOWER(?) AND id <> ?", in.Name, excludeID).Count(&n)
	if n > 0 {
		return "Nama rekening sudah dipakai"
	}
	return ""
}

func CreateFinanceAccount(c *gin.Context) {
	var in accountInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data rekening tidak valid"})
		return
	}
	if msg := in.validate(0); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	a := models.FinanceAccount{Name: in.Name, Type: in.Type, OpeningBalance: in.OpeningBalance}
	if err := config.DB.Create(&a).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan rekening"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menambah rekening kas", fmt.Sprintf("%s (saldo awal Rp%d)", a.Name, a.OpeningBalance))
	c.JSON(http.StatusCreated, gin.H{"message": "Rekening ditambahkan", "data": accountJSON(a, a.OpeningBalance)})
}

func UpdateFinanceAccount(c *gin.Context) {
	var a models.FinanceAccount
	if err := config.DB.First(&a, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Rekening tidak ditemukan"})
		return
	}
	var in accountInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data rekening tidak valid"})
		return
	}
	if msg := in.validate(a.ID); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	oldOpening := a.OpeningBalance
	// Saldo awal memengaruhi saldo semua bulan, termasuk yang sudah tutup buku.
	if in.OpeningBalance != oldOpening && anyMonthLocked(config.DB) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Saldo awal tidak bisa diubah karena sudah ada bulan yang tutup buku. Catat selisihnya sebagai transaksi di bulan berjalan."})
		return
	}
	a.Name, a.Type, a.OpeningBalance, a.Archived = in.Name, in.Type, in.OpeningBalance, in.Archived
	if err := config.DB.Save(&a).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan rekening"})
		return
	}
	detail := a.Name
	if oldOpening != a.OpeningBalance {
		detail = fmt.Sprintf("%s: saldo awal Rp%d → Rp%d", a.Name, oldOpening, a.OpeningBalance)
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Mengubah rekening kas", detail)
	balances, _ := accountBalances(config.DB)
	c.JSON(http.StatusOK, gin.H{"message": "Rekening diperbarui", "data": accountJSON(a, balances[a.ID])})
}

func DeleteFinanceAccount(c *gin.Context) {
	var a models.FinanceAccount
	if err := config.DB.First(&a, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Rekening tidak ditemukan"})
		return
	}
	var n int64
	config.DB.Model(&models.FinanceTransaction{}).Where("account_id = ? OR to_account_id = ?", a.ID, a.ID).Count(&n)
	if n > 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Rekening ini sudah punya transaksi. Arsipkan saja agar riwayat kas tetap utuh."})
		return
	}
	if err := config.DB.Delete(&a).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus rekening"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus rekening kas", a.Name)
	c.JSON(http.StatusOK, gin.H{"message": "Rekening dihapus"})
}

// ---------------------------------------------------------------------------
// Invoice: total pembayaran & status otomatis
// ---------------------------------------------------------------------------

// invoicePaidMap: total uang masuk yang tercatat per invoice.
func invoicePaidMap(db *gorm.DB, invoiceIDs ...uint) map[uint]int64 {
	q := db.Model(&models.FinanceTransaction{}).Select("invoice_id, SUM(amount) AS total").
		Where("type = ? AND category = ? AND invoice_id IS NOT NULL", models.TxIncome, CatClientPayment)
	if len(invoiceIDs) > 0 {
		q = q.Where("invoice_id IN ?", invoiceIDs)
	}
	var rows []struct {
		InvoiceID uint
		Total     int64
	}
	q.Group("invoice_id").Scan(&rows)
	out := make(map[uint]int64, len(rows))
	for _, r := range rows {
		out[r.InvoiceID] = r.Total
	}
	return out
}

func isPaidStatus(s string) bool { return strings.EqualFold(strings.TrimSpace(s), "Paid") }

// isDraftStatus: invoice belum diterbitkan (mis. termin SPK yang belum waktunya ditagih).
func isDraftStatus(s string) bool {
	return strings.EqualFold(strings.TrimSpace(s), models.InvoiceStatusDraft)
}

// invoiceRemaining: sisa yang belum dibayar. Invoice lama yang ditandai Lunas sebelum ada pencatatan
// kas (tanpa pembayaran tercatat) dianggap sudah lunas; uangnya sudah termasuk di saldo awal.
func invoiceRemaining(inv models.Invoice, paid int64) int64 {
	if isDraftStatus(inv.Status) {
		return 0 // belum ditagihkan: bukan piutang
	}
	if isPaidStatus(inv.Status) && paid == 0 {
		return 0
	}
	if r := rupiah(inv.Amount) - paid; r > 0 {
		return r
	}
	return 0
}

// recordableRemaining: batas nominal pembayaran yang boleh dicatat untuk invoice. Sama dengan
// invoiceRemaining, kecuali invoice lama yang ditandai Lunas tanpa pembayaran tercatat: pembayarannya
// tetap boleh dicatat (sampai nilai penuh) bila uangnya belum termasuk saldo awal rekening.
func recordableRemaining(inv models.Invoice, paid int64) int64 {
	if isPaidStatus(inv.Status) && paid == 0 {
		return rupiah(inv.Amount)
	}
	return invoiceRemaining(inv, paid)
}

// syncInvoiceStatus menyesuaikan status invoice setelah pembayarannya berubah:
// lunas bila total pembayaran ≥ nilai invoice; kembali Unpaid/Overdue bila pembayaran dihapus.
func syncInvoiceStatus(db *gorm.DB, invoiceID uint) error {
	var inv models.Invoice
	if err := db.First(&inv, invoiceID).Error; err != nil {
		return nil // invoice sudah dihapus: tidak ada yang perlu disesuaikan
	}
	paid := invoicePaidMap(db, invoiceID)[invoiceID]
	status := inv.Status
	switch {
	case rupiah(inv.Amount) > 0 && paid >= rupiah(inv.Amount):
		status = "Paid"
	case isPaidStatus(inv.Status):
		status = "Unpaid"
		if inv.DueDate.Before(todayLocal()) {
			status = "Overdue"
		}
	}
	if status == inv.Status {
		return nil
	}
	if err := db.Model(&models.Invoice{}).Where("id = ?", inv.ID).Update("status", status).Error; err != nil {
		return err
	}
	clearDashboardCache()
	return nil
}

// ---------------------------------------------------------------------------
// Transaksi
// ---------------------------------------------------------------------------

type txInput struct {
	Type        string `json:"type"`
	Date        string `json:"date"`
	Amount      int64  `json:"amount"`
	AccountID   uint   `json:"account_id"`
	ToAccountID *uint  `json:"to_account_id"`
	Category    string `json:"category"`
	Description string `json:"description"`
	ProjectID   *uint  `json:"project_id"`
	InvoiceID   *uint  `json:"invoice_id"`
	MemberID    *uint  `json:"member_id"`
}

func zeroToNil(p *uint) *uint {
	if p == nil || *p == 0 {
		return nil
	}
	return p
}

func sameAccount(a *uint, b uint) bool { return a != nil && *a == b }

// buildTransaction memvalidasi input dan mengisi tx. existing = transaksi lama saat mengubah (nil saat membuat).
// Mengembalikan pesan error untuk pengguna (kosong bila valid).
func buildTransaction(db *gorm.DB, in txInput, tx *models.FinanceTransaction, existing *models.FinanceTransaction) string {
	in.ToAccountID, in.ProjectID, in.InvoiceID, in.MemberID = zeroToNil(in.ToAccountID), zeroToNil(in.ProjectID), zeroToNil(in.InvoiceID), zeroToNil(in.MemberID)
	in.Description = strings.TrimSpace(in.Description)
	if len([]rune(in.Description)) > 255 {
		return "Keterangan maksimal 255 karakter"
	}
	if in.Type != models.TxIncome && in.Type != models.TxExpense && in.Type != models.TxTransfer {
		return "Jenis transaksi tidak dikenal"
	}
	if in.Amount <= 0 || in.Amount > maxTxAmount {
		return "Nominal harus lebih dari 0"
	}
	date, ok := parseDay(in.Date)
	if !ok {
		return "Tanggal tidak valid"
	}
	if date.After(todayLocal()) {
		return "Tanggal tidak boleh melewati hari ini"
	}
	// Tutup buku: tanggal baru maupun tanggal lama transaksi tidak boleh di bulan yang terkunci.
	if existing != nil {
		if msg := lockedMonthMsg(db, existing.Date); msg != "" {
			return msg
		}
	}
	if msg := lockedMonthMsg(db, date); msg != "" {
		return msg
	}

	// Rekening arsip tidak dipakai untuk transaksi baru, tapi transaksi lamanya tetap bisa diubah.
	checkAccount := func(id uint, keep bool) string {
		var a models.FinanceAccount
		if id == 0 || db.First(&a, id).Error != nil {
			return "Rekening tidak ditemukan"
		}
		if a.Archived && !keep {
			return fmt.Sprintf("Rekening %s sudah diarsipkan", a.Name)
		}
		return ""
	}
	if msg := checkAccount(in.AccountID, existing != nil && existing.AccountID == in.AccountID); msg != "" {
		return msg
	}

	*tx = models.FinanceTransaction{Type: in.Type, Date: date, Amount: in.Amount, AccountID: in.AccountID, Description: in.Description}
	if existing != nil {
		tx.ID, tx.ReceiptURL, tx.CreatedByID, tx.CreatedAt = existing.ID, existing.ReceiptURL, existing.CreatedByID, existing.CreatedAt
	}

	if in.Type == models.TxTransfer {
		if in.ToAccountID == nil || *in.ToAccountID == in.AccountID {
			return "Pilih rekening tujuan yang berbeda"
		}
		if msg := checkAccount(*in.ToAccountID, existing != nil && sameAccount(existing.ToAccountID, *in.ToAccountID)); msg != "" {
			return "Rekening tujuan: " + msg
		}
		tx.ToAccountID, tx.Category = in.ToAccountID, CatTransfer
		return ""
	}

	cat, ok := findCategory(in.Category)
	if !ok || cat.Type != in.Type {
		return "Pilih kategori yang sesuai"
	}
	tx.Category = cat.Key

	switch cat.Key {
	case CatClientPayment:
		if in.InvoiceID == nil {
			return "Pilih invoice yang dibayar"
		}
		var inv models.Invoice
		if db.First(&inv, *in.InvoiceID).Error != nil {
			return "Invoice tidak ditemukan"
		}
		if isDraftStatus(inv.Status) {
			return fmt.Sprintf("Invoice %s masih draf. Terbitkan dulu di Data Tagihan", inv.InvoiceNumber)
		}
		recorded := invoicePaidMap(db, inv.ID)[inv.ID]
		remaining := recordableRemaining(inv, recorded)
		if existing != nil && existing.Category == CatClientPayment && equalPtr(existing.InvoiceID, &inv.ID) {
			remaining += existing.Amount // nominal lama transaksi ini tidak dihitung dua kali
		}
		if remaining <= 0 {
			return fmt.Sprintf("Invoice %s sudah lunas", inv.InvoiceNumber)
		}
		if in.Amount > remaining {
			return fmt.Sprintf("Nominal melebihi sisa tagihan %s (Rp%s)", inv.InvoiceNumber, formatThousands(remaining))
		}
		pid := inv.ProjectID
		tx.InvoiceID, tx.ProjectID = &inv.ID, &pid
	case CatCommission:
		tx.InvoiceID = in.InvoiceID
		if in.InvoiceID != nil {
			var inv models.Invoice
			if db.First(&inv, *in.InvoiceID).Error != nil {
				return "Invoice tidak ditemukan"
			}
			pid := inv.ProjectID
			tx.ProjectID = &pid
		}
	default:
		if in.InvoiceID != nil {
			return "Invoice hanya bisa dikaitkan ke pembayaran klien atau komisi"
		}
	}

	if tx.ProjectID == nil && in.ProjectID != nil {
		var n int64
		db.Model(&models.Project{}).Where("id = ?", *in.ProjectID).Count(&n)
		if n == 0 {
			return "Proyek tidak ditemukan"
		}
		tx.ProjectID = in.ProjectID
	}
	if in.MemberID != nil {
		if cat.Key != CatCommission && cat.Key != "salary" {
			return "Anggota hanya bisa dipilih untuk komisi atau gaji"
		}
		var n int64
		db.Model(&models.TeamMember{}).Where("id = ?", *in.MemberID).Count(&n)
		if n == 0 {
			return "Anggota tidak ditemukan"
		}
		tx.MemberID = in.MemberID
	}
	return ""
}

// formatThousands: 1500000 → "1.500.000".
func formatThousands(n int64) string {
	neg := n < 0
	if neg {
		n = -n
	}
	s := strconv.FormatInt(n, 10)
	var b strings.Builder
	for i, ch := range s {
		if i > 0 && (len(s)-i)%3 == 0 {
			b.WriteByte('.')
		}
		b.WriteRune(ch)
	}
	if neg {
		return "-" + b.String()
	}
	return b.String()
}

func transactionJSON(t models.FinanceTransaction) gin.H {
	out := gin.H{
		"id": t.ID, "type": t.Type, "date": t.Date.Format("2006-01-02"), "amount": t.Amount,
		"account_id": t.AccountID, "to_account_id": t.ToAccountID,
		"category": t.Category, "category_label": categoryLabel(t.Category), "business": isBusinessCategory(t.Category),
		"description": t.Description, "project_id": t.ProjectID, "invoice_id": t.InvoiceID, "member_id": t.MemberID,
		"receipt_url": "", "created_by_id": t.CreatedByID, "created_at": t.CreatedAt,
	}
	if t.ReceiptURL != "" {
		out["receipt_url"] = filesign.SignUploadURL(t.ReceiptURL, time.Now())
	}
	if t.Account != nil {
		out["account_name"] = t.Account.Name
	}
	if t.ToAccount != nil {
		out["to_account_name"] = t.ToAccount.Name
	}
	if t.Project != nil {
		out["project_title"] = t.Project.Title
	}
	if t.Invoice != nil {
		out["invoice_number"] = t.Invoice.InvoiceNumber
	}
	if t.Member != nil {
		out["member_name"] = t.Member.Name
	}
	if t.CreatedBy != nil {
		out["created_by_name"] = t.CreatedBy.Name
	}
	return out
}

func preloadTx(db *gorm.DB) *gorm.DB {
	return db.Preload("Account").Preload("ToAccount").Preload("Project").Preload("Invoice").Preload("Member").Preload("CreatedBy")
}

// GetFinanceTransactions: filter from/to (YYYY-MM-DD), type, account_id, category, project_id, invoice_id, q.
func GetFinanceTransactions(c *gin.Context) {
	q := preloadTx(config.DB.Model(&models.FinanceTransaction{}))
	if d, ok := parseDay(c.Query("from")); ok {
		q = q.Where("date >= ?", d)
	}
	if d, ok := parseDay(c.Query("to")); ok {
		q = q.Where("date <= ?", d)
	}
	if t := c.Query("type"); t != "" {
		q = q.Where("type = ?", t)
	}
	if v, err := strconv.ParseUint(c.Query("account_id"), 10, 32); err == nil {
		q = q.Where("account_id = ? OR to_account_id = ?", v, v)
	}
	if cat := c.Query("category"); cat != "" {
		q = q.Where("category = ?", cat)
	}
	if v, err := strconv.ParseUint(c.Query("project_id"), 10, 32); err == nil {
		q = q.Where("project_id = ?", v)
	}
	if v, err := strconv.ParseUint(c.Query("invoice_id"), 10, 32); err == nil {
		q = q.Where("invoice_id = ?", v)
	}
	if s := strings.TrimSpace(c.Query("q")); s != "" {
		q = q.Where("description ILIKE ?", "%"+strings.NewReplacer("%", `\%`, "_", `\_`).Replace(s)+"%")
	}
	var txs []models.FinanceTransaction
	if err := q.Order("date desc, id desc").Limit(2000).Find(&txs).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil transaksi"})
		return
	}
	data := make([]gin.H, 0, len(txs))
	for _, t := range txs {
		data = append(data, transactionJSON(t))
	}
	c.JSON(http.StatusOK, gin.H{"data": data})
}

func loadTransaction(c *gin.Context) (models.FinanceTransaction, bool) {
	var t models.FinanceTransaction
	if err := config.DB.First(&t, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Transaksi tidak ditemukan"})
		return t, false
	}
	return t, true
}

func txLogTarget(t models.FinanceTransaction) string {
	return fmt.Sprintf("%s Rp%s (%s, %s)", categoryLabel(t.Category), formatThousands(t.Amount), t.Date.Format("02-01-2006"), t.Description)
}

func CreateFinanceTransaction(c *gin.Context) {
	var in txInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data transaksi tidak valid"})
		return
	}
	var t models.FinanceTransaction
	err := config.DB.Transaction(func(db *gorm.DB) error {
		// Kunci invoice agar dua pembayaran bersamaan tidak melebihi sisa tagihan
		if in.Category == CatClientPayment && in.InvoiceID != nil {
			db.Exec("SELECT id FROM invoices WHERE id = ? FOR UPDATE", *in.InvoiceID)
		}
		if msg := buildTransaction(db, in, &t, nil); msg != "" {
			return validationError(msg)
		}
		uid := middleware.CurrentUserID(c)
		if uid != 0 {
			t.CreatedByID = &uid
		}
		if err := db.Create(&t).Error; err != nil {
			return err
		}
		if t.InvoiceID != nil && t.Category == CatClientPayment {
			return syncInvoiceStatus(db, *t.InvoiceID)
		}
		return nil
	})
	if writeTxError(c, err) {
		return
	}
	clearDashboardCache()
	utils.LogActivity(middleware.CurrentUserID(c), "Mencatat transaksi kas", txLogTarget(t))
	preloadTx(config.DB).First(&t, t.ID)
	c.JSON(http.StatusCreated, gin.H{"message": "Transaksi dicatat", "data": transactionJSON(t)})
}

type validationError string

func (e validationError) Error() string { return string(e) }

func writeTxError(c *gin.Context, err error) bool {
	if err == nil {
		return false
	}
	var ve validationError
	if errors.As(err, &ve) {
		c.JSON(http.StatusBadRequest, gin.H{"error": string(ve)})
		return true
	}
	c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan transaksi"})
	return true
}

func UpdateFinanceTransaction(c *gin.Context) {
	existing, ok := loadTransaction(c)
	if !ok {
		return
	}
	var in txInput
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data transaksi tidak valid"})
		return
	}
	// Transaksi pembayaran komisi tetap terikat ke catatan komisinya
	var linked int64
	config.DB.Model(&models.ProfitSharing{}).Where("transaction_id = ?", existing.ID).Count(&linked)
	if linked > 0 && (in.Type != existing.Type || in.Category != existing.Category || !equalPtr(zeroToNil(in.MemberID), existing.MemberID)) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Ini pembayaran komisi: jenis, kategori, dan anggotanya tidak bisa diubah. Batalkan dari tab Komisi bila salah."})
		return
	}
	if linked > 0 {
		in.InvoiceID = existing.InvoiceID
	}

	var t models.FinanceTransaction
	err := config.DB.Transaction(func(db *gorm.DB) error {
		if in.Category == CatClientPayment && in.InvoiceID != nil {
			db.Exec("SELECT id FROM invoices WHERE id = ? FOR UPDATE", *in.InvoiceID)
		}
		if msg := buildTransaction(db, in, &t, &existing); msg != "" {
			return validationError(msg)
		}
		if err := db.Select("*").Omit("CreatedAt").Save(&t).Error; err != nil {
			return err
		}
		for _, id := range []*uint{existing.InvoiceID, t.InvoiceID} {
			if id != nil {
				if err := syncInvoiceStatus(db, *id); err != nil {
					return err
				}
			}
		}
		return nil
	})
	if writeTxError(c, err) {
		return
	}
	clearDashboardCache()
	utils.LogActivity(middleware.CurrentUserID(c), "Mengubah transaksi kas", txLogTarget(existing)+" → Rp"+formatThousands(t.Amount))
	preloadTx(config.DB).First(&t, t.ID)
	c.JSON(http.StatusOK, gin.H{"message": "Transaksi diperbarui", "data": transactionJSON(t)})
}

func equalPtr(a, b *uint) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}

func removeReceiptFile(url string) {
	if name := filesign.FileName(url); name != "" {
		_ = os.Remove(filepath.Join("uploads", name))
	}
}

// deleteTransaction menghapus transaksi beserta dampaknya: status invoice dihitung ulang
// dan komisi yang dibayar lewat transaksi ini kembali berstatus belum dibayar.
func deleteTransaction(db *gorm.DB, t models.FinanceTransaction) error {
	if err := db.Model(&models.ProfitSharing{}).Where("transaction_id = ?", t.ID).
		Updates(map[string]interface{}{"paid_at": nil, "transaction_id": nil}).Error; err != nil {
		return err
	}
	if err := db.Delete(&models.FinanceTransaction{}, t.ID).Error; err != nil {
		return err
	}
	if t.InvoiceID != nil {
		return syncInvoiceStatus(db, *t.InvoiceID)
	}
	return nil
}

func DeleteFinanceTransaction(c *gin.Context) {
	t, ok := loadTransaction(c)
	if !ok {
		return
	}
	if msg := lockedMonthMsg(config.DB, t.Date); msg != "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": msg})
		return
	}
	if err := config.DB.Transaction(func(db *gorm.DB) error { return deleteTransaction(db, t) }); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus transaksi"})
		return
	}
	removeReceiptFile(t.ReceiptURL)
	clearDashboardCache()
	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus transaksi kas", txLogTarget(t))
	c.JSON(http.StatusOK, gin.H{"message": "Transaksi dihapus"})
}

// UploadTransactionReceipt: foto/PDF bukti transfer atau nota (maks 5 MB).
// Admin boleh menambahkan bukti; mengganti bukti yang sudah ada hanya Founder.
func UploadTransactionReceipt(c *gin.Context) {
	t, ok := loadTransaction(c)
	if !ok {
		return
	}
	if t.ReceiptURL != "" && !isFounder(c) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Bukti sudah ada. Hanya Founder yang bisa menggantinya."})
		return
	}
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File bukti tidak ditemukan"})
		return
	}
	if file.Size > 5<<20 {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "Ukuran bukti maksimal 5 MB"})
		return
	}
	if !middleware.IsInlineSafeUpload(file.Filename) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Bukti harus berupa foto (JPG/PNG/WebP) atau PDF"})
		return
	}
	ext := strings.ToLower(filepath.Ext(file.Filename))
	name := fmt.Sprintf("kas-%d-%d%s", t.ID, time.Now().UnixNano(), ext)
	if err := c.SaveUploadedFile(file, filepath.Join("uploads", name)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan bukti"})
		return
	}
	baseURL := os.Getenv("BASE_URL")
	if baseURL == "" {
		baseURL = "http://localhost:8080"
	}
	old := t.ReceiptURL
	url := baseURL + "/uploads/" + name
	if err := config.DB.Model(&models.FinanceTransaction{}).Where("id = ?", t.ID).Update("receipt_url", url).Error; err != nil {
		_ = os.Remove(filepath.Join("uploads", name))
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan bukti"})
		return
	}
	if old != "" {
		removeReceiptFile(old)
	}
	c.JSON(http.StatusOK, gin.H{"message": "Bukti disimpan", "data": gin.H{"receipt_url": filesign.SignUploadURL(url, time.Now())}})
}

func DeleteTransactionReceipt(c *gin.Context) {
	t, ok := loadTransaction(c)
	if !ok {
		return
	}
	if t.ReceiptURL == "" {
		c.JSON(http.StatusOK, gin.H{"message": "Tidak ada bukti"})
		return
	}
	if err := config.DB.Model(&models.FinanceTransaction{}).Where("id = ?", t.ID).Update("receipt_url", "").Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus bukti"})
		return
	}
	removeReceiptFile(t.ReceiptURL)
	c.JSON(http.StatusOK, gin.H{"message": "Bukti dihapus"})
}
