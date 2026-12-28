package models

import "time"

// Status quotation (penawaran harga). Alur: draft → sent → negotiation → accepted / rejected.
const (
	QuotationDraft       = "draft"
	QuotationSent        = "sent"
	QuotationNegotiation = "negotiation"
	QuotationAccepted    = "accepted"
	QuotationRejected    = "rejected"
)

// IsOpenQuotation: penawaran yang masih menunggu keputusan klien.
func IsOpenQuotation(status string) bool {
	return status == QuotationSent || status == QuotationNegotiation
}

// QuotationItem adalah satu baris rincian biaya di quotation.
type QuotationItem struct {
	Description string `json:"description"`
	Features    string `json:"features"`
	Duration    string `json:"duration"` // hari
	Cost        int64  `json:"cost"`
}

// Quotation menyimpan penawaran harga untuk sebuah proyek beserta status pipeline-nya.
type Quotation struct {
	ID                    uint            `json:"id" gorm:"primaryKey"`
	Number                string          `json:"number" gorm:"type:varchar(40);index"`
	ProjectID             uint            `json:"project_id" gorm:"not null;index"`
	Project               *Project        `json:"-" gorm:"foreignKey:ProjectID;constraint:OnDelete:CASCADE"`
	Status                string          `json:"status" gorm:"type:varchar(20);not null;default:draft;index"`
	Service               string          `json:"service" gorm:"type:varchar(120)"`
	Description           string          `json:"description" gorm:"type:text"`
	Tech                  string          `json:"tech" gorm:"type:varchar(255)"`
	Maintenance           int             `json:"maintenance"` // masa garansi (bulan)
	IncludesDomainHosting bool            `json:"includes_domain_hosting"`
	Items                 []QuotationItem `json:"items" gorm:"serializer:json;type:text"`
	Total                 int64           `json:"total"`
	IssueDate             time.Time       `json:"issue_date" gorm:"type:date"`
	SentAt                *time.Time      `json:"sent_at"`
	DecidedAt             *time.Time      `json:"decided_at"`
	Note                  string          `json:"note" gorm:"type:varchar(255)"` // alasan ditolak / catatan negosiasi
	CreatedByID           *uint           `json:"created_by_id"`
	CreatedBy             *TeamMember     `json:"-" gorm:"foreignKey:CreatedByID;constraint:OnDelete:SET NULL"`
	CreatedAt             time.Time       `json:"created_at"`
	UpdatedAt             time.Time       `json:"updated_at"`
}

// TaskTemplateItem: satu tugas di template. DueDays = tenggat N hari setelah tanggal mulai (0 = tanpa tenggat).
type TaskTemplateItem struct {
	Title       string `json:"title"`
	Description string `json:"description"`
	DueDays     int    `json:"due_days"`
}

// TaskTemplate adalah daftar tugas standar untuk jenis proyek tertentu (mis. "Website company profile").
type TaskTemplate struct {
	ID          uint               `json:"id" gorm:"primaryKey"`
	Name        string             `json:"name" gorm:"type:varchar(100);not null"`
	Description string             `json:"description" gorm:"type:varchar(255)"`
	Items       []TaskTemplateItem `json:"items" gorm:"serializer:json;type:text"`
	CreatedByID *uint              `json:"created_by_id"`
	CreatedBy   *TeamMember        `json:"-" gorm:"foreignKey:CreatedByID;constraint:OnDelete:SET NULL"`
	CreatedAt   time.Time          `json:"created_at"`
	UpdatedAt   time.Time          `json:"updated_at"`
}
