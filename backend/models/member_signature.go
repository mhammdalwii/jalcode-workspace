package models

import "time"

// MemberSignature adalah tanda tangan tersimpan milik satu anggota (gambar PNG berupa data URL),
// dipasang otomatis di dokumen yang ia tanda tangani. Tabel terpisah agar gambar tidak ikut termuat
// setiap kali data anggota diambil.
type MemberSignature struct {
	MemberID  uint        `json:"member_id" gorm:"primaryKey"`
	Member    *TeamMember `json:"-" gorm:"foreignKey:MemberID;constraint:OnDelete:CASCADE"`
	Image     string      `json:"image" gorm:"type:text;not null"`
	UpdatedAt time.Time   `json:"updated_at"`
}
