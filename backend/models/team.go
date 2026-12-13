package models

import (
	"fmt"
	"jalcode-api/config"
	"time"

	"gorm.io/gorm"
)

type TeamMember struct {
	ID       uint   `gorm:"primaryKey" json:"id"`
	Name     string `gorm:"type:varchar(100);not null" json:"name" binding:"required"`
	Role     string `gorm:"type:varchar(50);not null" json:"role" binding:"required"`
	Email    string `gorm:"type:varchar(100);unique" json:"email" binding:"required,email"`
	Password string `gorm:"type:varchar(255);not null" json:"-"`
	// Dinaikkan setiap password/role berubah agar refresh token lama tidak bisa dipakai lagi.
	TokenVersion int       `gorm:"not null;default:0" json:"-"`
	Projects     []Project `gorm:"many2many:project_team_members;" json:"projects,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// AuthCacheKey: cache Redis berisi role & versi token anggota, dipakai RequireAuth.
// Dihapus setiap akun disimpan/dihapus agar perubahan role, password, atau penghapusan
// langsung berlaku di request berikutnya.
func AuthCacheKey(id uint) string { return fmt.Sprintf("auth:user:%d", id) }

func (i *TeamMember) AfterSave(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data", AuthCacheKey(i.ID))
	}
	return
}

func (i *TeamMember) AfterDelete(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data", AuthCacheKey(i.ID))
	}
	return
}
