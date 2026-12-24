package dto

type AgencyProfileRequest struct {
	Name              string `json:"name" binding:"required,max=120"`
	Company           string `json:"company" binding:"required,max=160"`
	Email             string `json:"email" binding:"required,email"`
	Phone             string `json:"phone" binding:"max=40"`
	Logo              string `json:"logo"`
	Title             string `json:"title" binding:"max=80"`
	Address           string `json:"address" binding:"max=255"`
	Website           string `json:"website" binding:"max=120"`
	Instagram         string `json:"instagram" binding:"max=80"`
	NIB               string `json:"nib" binding:"max=40"`
	NPWP              string `json:"npwp" binding:"max=40"`
	AHU               string `json:"ahu" binding:"max=80"`
	BankName          string `json:"bank_name" binding:"max=80"`
	BankAccountName   string `json:"bank_account_name" binding:"max=120"`
	BankAccountNumber string `json:"bank_account_number" binding:"max=40"`
}

type AgencyProfileResponse struct {
	ID                uint   `json:"id"`
	Name              string `json:"name"`
	Company           string `json:"company"`
	Email             string `json:"email"`
	Phone             string `json:"phone"`
	Logo              string `json:"logo"`
	Title             string `json:"title"`
	Address           string `json:"address"`
	Website           string `json:"website"`
	Instagram         string `json:"instagram"`
	NIB               string `json:"nib"`
	NPWP              string `json:"npwp"`
	AHU               string `json:"ahu"`
	BankName          string `json:"bank_name"`
	BankAccountName   string `json:"bank_account_name"`
	BankAccountNumber string `json:"bank_account_number"`
}
