package controllers

import (
	"jalcode-api/config"
	"jalcode-api/dto"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
)

// @Summary Ambil profil agensi
// @Description Mengambil data profil perusahaan, logo, dan kontak utama
// @Tags Agency
// @Produce json
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/agency/ [get]
func GetAgencyProfile(c *gin.Context) {
	var profile models.AgencyProfile

	if err := config.DB.First(&profile).Error; err != nil {
		// Jika belum ada data di database, kirim data default via DTO
		defaultProfile := dto.AgencyProfileResponse{
			Name:      "Muhammad Alwi",
			Company:   "PT Jalcode Solusi Digital",
			Email:     "jalcodeid@gmail.com",
			Phone:     "0888-0420-7761",
			Title:     "Direktur",
			Address:   "Jl. Mannuruki No.13B Blok D3, Tamalate, Makassar 90223",
			Website:   "jalcode.id",
			Instagram: "@jalcode.id",
		}
		c.JSON(http.StatusOK, gin.H{"data": defaultProfile})
		return
	}

	c.JSON(http.StatusOK, gin.H{"data": agencyResponse(profile)})
}

// @Summary Update profil agensi
// @Description Memperbarui nama, email, logo, dan detail perusahaan
// @Tags Agency
// @Accept json
// @Produce json
// @Param body body dto.AgencyProfileRequest true "Data Agensi"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/agency/ [put]
func UpdateAgencyProfile(c *gin.Context) {
	var req dto.AgencyProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var profile models.AgencyProfile
	result := config.DB.First(&profile)

	// Update data dari Request
	profile.Name = strings.TrimSpace(req.Name)
	profile.Company = strings.TrimSpace(req.Company)
	profile.Email = strings.TrimSpace(req.Email)
	profile.Phone = strings.TrimSpace(req.Phone)
	profile.Logo = req.Logo
	profile.Title = strings.TrimSpace(req.Title)
	profile.Address = strings.TrimSpace(req.Address)
	profile.Website = strings.TrimSpace(req.Website)
	profile.Instagram = strings.TrimSpace(req.Instagram)
	profile.NIB = strings.TrimSpace(req.NIB)
	profile.NPWP = strings.TrimSpace(req.NPWP)
	profile.AHU = strings.TrimSpace(req.AHU)
	profile.BankName = strings.TrimSpace(req.BankName)
	profile.BankAccountName = strings.TrimSpace(req.BankAccountName)
	profile.BankAccountNumber = strings.TrimSpace(req.BankAccountNumber)

	var saveErr error
	if result.Error != nil {
		// Buat baru jika belum ada record sama sekali
		saveErr = config.DB.Create(&profile).Error
	} else {
		// Simpan perubahan jika sudah ada
		saveErr = config.DB.Save(&profile).Error
	}
	if saveErr != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan profil agensi"})
		return
	}
	response := agencyResponse(profile)

	utils.LogActivity(middleware.CurrentUserID(c), "Mengubah profil agensi", "Nama, kontak, atau logo di dokumen")
	c.JSON(http.StatusOK, gin.H{"message": "Profil agensi berhasil diperbarui", "data": response})
}

func agencyResponse(p models.AgencyProfile) dto.AgencyProfileResponse {
	return dto.AgencyProfileResponse{
		ID:                p.ID,
		Name:              p.Name,
		Company:           p.Company,
		Email:             p.Email,
		Phone:             p.Phone,
		Logo:              p.Logo,
		Title:             p.Title,
		Address:           p.Address,
		Website:           p.Website,
		Instagram:         p.Instagram,
		NIB:               p.NIB,
		NPWP:              p.NPWP,
		AHU:               p.AHU,
		BankName:          p.BankName,
		BankAccountName:   p.BankAccountName,
		BankAccountNumber: p.BankAccountNumber,
	}
}
