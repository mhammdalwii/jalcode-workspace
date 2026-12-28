package models

import "time"

// Jenis transaksi kas.
const (
	TxIncome   = "income"   // uang masuk
	TxExpense  = "expense"  // uang keluar
	TxTransfer = "transfer" // pindah saldo antar rekening (tidak memengaruhi untung)
)

// Jenis rekening kas.
const (
	AccountBank    = "bank"
	AccountEwallet = "ewallet"
	AccountCash    = "cash"
)

// FinanceAccount adalah tempat uang agensi disimpan (rekening bank, e-wallet, atau kas tunai).
// OpeningBalance = saldo saat mulai dicatat; saldo berjalan = saldo awal + semua transaksinya.
type FinanceAccount struct {
	ID             uint      `json:"id" gorm:"primaryKey"`
	Name           string    `json:"name" gorm:"type:varchar(80);not null"`
	Type           string    `json:"type" gorm:"type:varchar(20);not null;default:bank"`
	OpeningBalance int64     `json:"opening_balance" gorm:"not null;default:0"`
	Archived       bool      `json:"archived" gorm:"not null;default:false"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// FinanceTransaction adalah satu catatan uang masuk, keluar, atau pindah saldo.
// Nominal selalu positif dalam rupiah penuh; arahnya ditentukan Type.
type FinanceTransaction struct {
	ID          uint            `json:"id" gorm:"primaryKey"`
	Type        string          `json:"type" gorm:"type:varchar(20);not null;index"`
	Date        time.Time       `json:"date" gorm:"type:date;not null;index"`
	Amount      int64           `json:"amount" gorm:"not null"`
	AccountID   uint            `json:"account_id" gorm:"not null;index"`
	Account     *FinanceAccount `json:"-" gorm:"foreignKey:AccountID;constraint:OnDelete:RESTRICT"`
	ToAccountID *uint           `json:"to_account_id" gorm:"index"` // hanya untuk transfer
	ToAccount   *FinanceAccount `json:"-" gorm:"foreignKey:ToAccountID;constraint:OnDelete:RESTRICT"`
	Category    string          `json:"category" gorm:"type:varchar(40);not null;index"`
	Description string          `json:"description" gorm:"type:varchar(255)"`

	// Keterkaitan (opsional): pembayaran invoice, biaya proyek, atau komisi anggota.
	ProjectID *uint       `json:"project_id" gorm:"index"`
	Project   *Project    `json:"-" gorm:"foreignKey:ProjectID;constraint:OnDelete:SET NULL"`
	InvoiceID *uint       `json:"invoice_id" gorm:"index"`
	Invoice   *Invoice    `json:"-" gorm:"foreignKey:InvoiceID;constraint:OnDelete:SET NULL"`
	MemberID  *uint       `json:"member_id" gorm:"index"`
	Member    *TeamMember `json:"-" gorm:"foreignKey:MemberID;constraint:OnDelete:SET NULL"`

	// Bukti transfer/nota (path file di folder uploads; disajikan lewat link bertanda tangan).
	ReceiptURL string `json:"-" gorm:"type:varchar(500)"`

	CreatedByID *uint       `json:"created_by_id"`
	CreatedBy   *TeamMember `json:"-" gorm:"foreignKey:CreatedByID;constraint:OnDelete:SET NULL"`
	CreatedAt   time.Time   `json:"created_at"`
	UpdatedAt   time.Time   `json:"updated_at"`
}

// FinancePeriodLock menandai bulan yang sudah "tutup buku": transaksinya tidak bisa
// ditambah, diubah, atau dihapus sampai Founder membuka kuncinya.
type FinancePeriodLock struct {
	Month      string      `json:"month" gorm:"primaryKey;type:varchar(7)"` // YYYY-MM
	LockedByID *uint       `json:"locked_by_id"`
	LockedBy   *TeamMember `json:"-" gorm:"foreignKey:LockedByID;constraint:OnDelete:SET NULL"`
	LockedAt   time.Time   `json:"locked_at"`
}
