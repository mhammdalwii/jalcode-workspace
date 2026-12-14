package models

import "time"

// Status permintaan tanda tangan dokumen.
const (
	SignaturePending   = "pending"   // menunggu klien
	SignatureSigned    = "signed"    // klien sudah menandatangani
	SignatureCancelled = "cancelled" // dibatalkan Admin
)

// SignatureRequest adalah satu dokumen proyek (SPK/BAST) yang dikirim ke klien untuk ditandatangani
// lewat link. Isi dokumen dibekukan di Payload saat link dibuat, sehingga klien menandatangani persis
// dokumen yang dikirim. Token link hanya disimpan sebagai hash (untuk mencari) dan terenkripsi
// (agar Admin bisa menyalin link lagi).
type SignatureRequest struct {
	ID        uint      `json:"id" gorm:"primaryKey"`
	ProjectID uint      `json:"project_id" gorm:"not null;index"`
	Project   *Project  `json:"-" gorm:"foreignKey:ProjectID;constraint:OnDelete:CASCADE"`
	DocType   string    `json:"doc_type" gorm:"type:varchar(20);not null"`
	Payload   string    `json:"payload" gorm:"type:text;not null"` // JSON isi dokumen
	TokenHash string    `json:"-" gorm:"type:varchar(64);uniqueIndex;not null"`
	TokenEnc  string    `json:"-" gorm:"type:text;not null"`
	Status    string    `json:"status" gorm:"type:varchar(20);not null;default:pending;index"`
	ExpiresAt time.Time `json:"expires_at"`

	// Penanda tangan dari pihak Jalcode (Founder atau penanggung jawab SPK).
	IssuerID        *uint      `json:"issuer_id" gorm:"index"`
	IssuerName      string     `json:"issuer_name" gorm:"type:varchar(120)"`
	IssuerSignature string     `json:"issuer_signature" gorm:"type:text"`
	IssuerSignedAt  *time.Time `json:"issuer_signed_at"`

	// Klien. IP & perangkat disimpan sebagai jejak bukti penandatanganan.
	SignerName      string     `json:"signer_name" gorm:"type:varchar(120)"`
	SignerSignature string     `json:"signer_signature" gorm:"type:text"`
	SignedAt        *time.Time `json:"signed_at"`
	SignerIP        string     `json:"signer_ip" gorm:"type:varchar(64)"`
	SignerUserAgent string     `json:"signer_user_agent" gorm:"type:varchar(255)"`

	CreatedByID *uint     `json:"created_by_id"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}
