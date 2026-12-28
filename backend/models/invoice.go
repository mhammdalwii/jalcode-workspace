package models

import (
	"jalcode-api/config"
	"time"

	"gorm.io/gorm"
)

// 🚀 TABEL BARU: Rincian per baris tagihan
type InvoiceItem struct {
	ID          uint    `json:"id" gorm:"primaryKey"`
	InvoiceID   uint    `json:"invoice_id"` // Foreign key
	Description string  `json:"description"`
	Quantity    int     `json:"quantity"`
	Price       float64 `json:"price"`
	Total       float64 `json:"total"`
}

type ProfitSharing struct {
	ID        uint       `json:"id" gorm:"primaryKey"`
	InvoiceID uint       `json:"invoice_id"`
	MemberID  uint       `json:"member_id"` // ID Anggota Tim
	Member    TeamMember `json:"member" gorm:"foreignKey:MemberID"`
	Amount    float64    `json:"amount"`
	CreatedAt time.Time  `json:"created_at"`
	// Pembayaran komisi ke anggota. TransactionID terisi bila pembayarannya dicatat di kas;
	// kosong bila ditandai lunas tanpa catatan kas (mis. dibayar sebelum fitur keuangan ada).
	PaidAt        *time.Time `json:"paid_at"`
	TransactionID *uint      `json:"transaction_id" gorm:"index"`
}

type Invoice struct {
	ID            uint          `json:"id" gorm:"primaryKey"`
	InvoiceNumber string        `json:"invoice_number" gorm:"unique"`
	ProjectID     uint          `json:"project_id"`
	Project       Project       `json:"project" gorm:"foreignKey:ProjectID"`
	Amount        float64       `json:"amount"`
	Status        string        `json:"status"`
	IssueDate     time.Time     `json:"issue_date"`
	DueDate       time.Time     `json:"due_date"`
	ServiceType   string        `json:"service_type"`
	Notes         string        `json:"notes"`
	Items         []InvoiceItem `json:"items" gorm:"foreignKey:InvoiceID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;"`
	CreatedAt     time.Time     `json:"created_at"`
	// Invoice termin yang dibuat dari SPK (0 = invoice biasa). Termin yang belum waktunya ditagih
	// berstatus Draft: tidak dihitung piutang dan tidak diingatkan sampai diterbitkan.
	TerminNo    int    `json:"termin_no"`
	TerminTotal int    `json:"termin_total"`
	TerminLabel string `json:"termin_label" gorm:"size:120"`
}

// InvoiceStatusDraft: invoice belum diterbitkan ke klien.
const InvoiceStatusDraft = "Draft"

func (i *Invoice) AfterSave(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}

func (i *Invoice) AfterDelete(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}
