package models

import (
	"jalcode-api/config"
	"time"

	"gorm.io/gorm"
)

type AgencyProfile struct {
	ID      uint   `json:"id" gorm:"primaryKey"`
	Name    string `json:"name"`
	Company string `json:"company"`
	Email   string `json:"email"`
	Phone   string `json:"phone"`
	Logo    string `json:"logo" gorm:"type:text"`
	// Data badan usaha untuk kop surat, kontrak, dan invoice (kosong = baris disembunyikan / pakai bawaan)
	Title             string    `json:"title" gorm:"size:80"`
	Address           string    `json:"address" gorm:"size:255"`
	Website           string    `json:"website" gorm:"size:120"`
	Instagram         string    `json:"instagram" gorm:"size:80"`
	NIB               string    `json:"nib" gorm:"size:40"`
	NPWP              string    `json:"npwp" gorm:"size:40"`
	AHU               string    `json:"ahu" gorm:"size:80"`
	BankName          string    `json:"bank_name" gorm:"size:80"`
	BankAccountName   string    `json:"bank_account_name" gorm:"size:120"`
	BankAccountNumber string    `json:"bank_account_number" gorm:"size:40"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

func (p *AgencyProfile) AfterSave(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}

func (p *AgencyProfile) AfterDelete(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}
