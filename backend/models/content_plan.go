package models

import (
	"jalcode-api/config"
	"time"

	"gorm.io/gorm"
)

type ContentPlan struct {
	ID          uint         `json:"id" gorm:"primaryKey"`
	Title       string       `json:"title"`    // Contoh: "Cara Kerja Atomic Design di Next.js"
	Platform    string       `json:"platform"` // Contoh: "Instagram", "Blog SEO", "LinkedIn"
	Status      string       `json:"status"`   // Contoh: "Ide", "Drafting", "Review", "Terjadwal", "Publish"
	Pillar      string       `json:"pillar"`
	Format      string       `json:"format"`                   // Contoh: "Carousel", "Reels / Video", "Artikel"
	Caption     string       `json:"caption" gorm:"type:text"` // Caption / naskah final untuk diunggah
	Priority    string       `json:"priority"`
	AssetURL    string       `json:"asset_url"`
	StartDate   *time.Time   `json:"start_date"`
	PublishDate *time.Time   `json:"publish_date"`
	PICs        []TeamMember `json:"pics" gorm:"many2many:content_plan_pics;"`
	Notes       string       `json:"notes" gorm:"type:text"` // Brief untuk desainer/penulis & catatan review
	// Pembuat konten; nil untuk data lama (kepemilikan lalu dilihat dari PIC).
	CreatedByID *uint     `json:"created_by_id" gorm:"index"`
	CreatedAt   time.Time `json:"created_at"`
}

func (p *ContentPlan) AfterSave(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}

func (p *ContentPlan) AfterDelete(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}
