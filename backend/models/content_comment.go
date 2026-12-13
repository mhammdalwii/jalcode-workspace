package models

import "time"

// ContentComment adalah diskusi di satu konten (masukan desain, revisi, pertanyaan brief).
// Ikut terhapus saat kontennya dihapus.
type ContentComment struct {
	ID        uint         `json:"id" gorm:"primaryKey"`
	ContentID uint         `json:"content_id" gorm:"not null;index"`
	Content   *ContentPlan `json:"-" gorm:"foreignKey:ContentID;constraint:OnDelete:CASCADE"`
	AuthorID  *uint        `json:"author_id" gorm:"index"`
	Author    *TeamMember  `json:"-" gorm:"foreignKey:AuthorID;constraint:OnDelete:SET NULL"`
	Body      string       `json:"body" gorm:"type:text;not null"`
	CreatedAt time.Time    `json:"created_at"`
}
