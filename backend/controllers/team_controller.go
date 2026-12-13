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
	"golang.org/x/crypto/bcrypt"
)

// GetTeamMembers godoc
// @Summary Mengambil semua data anggota tim
// @Description Mendapatkan daftar lengkap semua tim beserta role-nya
// @Tags Teams
// @Produce json
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/teams/ [get]
// Mengambil semua data anggota tim
func GetTeams(c *gin.Context) {
	var teams []models.TeamMember

	if err := config.DB.Find(&teams).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil data tim"})
		return
	}

	// Siapkan array kosong untuk DTO
	var teamResponses []dto.TeamMemberResponse

	// Looping untuk memindahkan data dari DB ke DTO
	for _, t := range teams {
		teamResponses = append(teamResponses, dto.TeamMemberResponse{
			ID:    t.ID,
			Name:  t.Name,
			Email: t.Email,
			Role:  t.Role,
		})
	}

	c.JSON(http.StatusOK, gin.H{"data": teamResponses})
}

// @Summary Menambahkan anggota tim baru
// @Description Mendaftarkan anggota tim baru ke dalam sistem
// @Tags Teams
// @Accept json
// @Produce json
// @Param body body dto.TeamMemberRequest true "Data Anggota Tim"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/teams [post]
func CreateTeamMember(c *gin.Context) {
	var req dto.TeamMemberRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if !canAssignRole(c, req.Role) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya Founder yang dapat menambahkan akun Admin atau Founder"})
		return
	}
	if len(req.Password) < minPasswordLength {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password minimal 8 karakter"})
		return
	}

	// Hash password sebelum simpan
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
		return
	}

	input := models.TeamMember{
		Name:     req.Name,
		Email:    req.Email,
		Password: string(hashedPassword),
		Role:     req.Role,
	}

	if err := config.DB.Create(&input).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Gagal menambahkan anggota (email mungkin sudah dipakai)"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Menambahkan anggota tim", input.Name+" ("+input.Role+")")
	input.Password = "" // Sembunyikan saat return JSON
	c.JSON(http.StatusCreated, gin.H{"message": "Anggota tim berhasil ditambahkan!", "data": input})
}

// @Summary Mengedit data anggota tim
// @Description Memperbarui nama, role, email, atau password anggota tim berdasarkan ID
// @Tags Teams
// @Accept json
// @Produce json
// @Param id path string true "ID Anggota Tim"
// @Param body body dto.TeamMemberRequest true "Data Update"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/teams/{id} [put]
func UpdateTeamMember(c *gin.Context) {
	id := c.Param("id")
	var team models.TeamMember

	if err := config.DB.First(&team, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Anggota tim tidak ditemukan"})
		return
	}

	var req dto.TeamMemberRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Input tidak valid"})
		return
	}

	// Admin hanya mengelola akun anggota biasa. Akunnya sendiri boleh diubah (nama, email,
	// password) asal role-nya tetap. Memberi/mencabut role Admin atau Founder hanya oleh Founder.
	isSelf := team.ID == middleware.CurrentUserID(c)
	roleChanged := !strings.EqualFold(strings.TrimSpace(team.Role), strings.TrimSpace(req.Role))
	if !canManageMember(c, team) && !(isSelf && !roleChanged) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya Founder yang dapat mengubah akun Admin atau Founder"})
		return
	}
	if roleChanged && (!canAssignRole(c, req.Role) || (isSelf && !isFounder(c))) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya Founder yang dapat memberi atau mengubah role Admin dan Founder"})
		return
	}
	// Jangan sampai sistem kehilangan Founder terakhir
	if roleChanged && team.Role == middleware.RoleFounder && countFounders() <= 1 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak bisa mengubah role Founder terakhir. Jadikan anggota lain Founder terlebih dahulu."})
		return
	}

	credentialsChanged := team.Role != req.Role
	oldRole := team.Role
	passwordChanged := req.Password != ""
	team.Name = req.Name
	team.Role = req.Role
	team.Email = req.Email

	if req.Password != "" {
		if len(req.Password) < minPasswordLength {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Password minimal 8 karakter"})
			return
		}
		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
			return
		}
		team.Password = string(hashedPassword)
		credentialsChanged = true
	}

	// Password/role berubah: paksa sesi lama anggota ini login ulang.
	if credentialsChanged {
		team.TokenVersion++
	}

	if err := config.DB.Save(&team).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Gagal memperbarui anggota (email mungkin sudah dipakai)"})
		return
	}
	actor := middleware.CurrentUserID(c)
	if roleChanged {
		utils.LogActivity(actor, "Mengubah role anggota", team.Name+": "+oldRole+" → "+team.Role)
	}
	if passwordChanged && !isSelf {
		utils.LogActivity(actor, "Mengganti password anggota", team.Name)
	}
	utils.LogActivity(actor, "Memperbarui data anggota", team.Name)
	team.Password = ""
	c.JSON(http.StatusOK, gin.H{"message": "Data anggota berhasil diperbarui", "data": team})
}

// @Summary Menghapus anggota tim
// @Description Menghapus data anggota tim secara permanen berdasarkan ID
// @Tags Teams
// @Produce json
// @Param id path string true "ID Anggota Tim"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/teams/{id} [delete]
func DeleteTeamMember(c *gin.Context) {
	id := c.Param("id")
	var team models.TeamMember

	// Cek apakah anggota tim ada
	if err := config.DB.First(&team, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Anggota tim tidak ditemukan"})
		return
	}

	if team.ID == middleware.CurrentUserID(c) {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Anda tidak dapat menghapus akun Anda sendiri"})
		return
	}
	if team.Role == middleware.RoleFounder && countFounders() <= 1 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tidak bisa menghapus Founder terakhir"})
		return
	}

	// Hapus data dari database
	if err := config.DB.Delete(&team).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus anggota tim"})
		return
	}

	utils.LogActivity(middleware.CurrentUserID(c), "Menghapus anggota tim", team.Name+" ("+team.Role+")")
	c.JSON(http.StatusOK, gin.H{"message": "Anggota tim berhasil dihapus"})
}

// @Summary Reset Password Tim
// @Description Mereset password anggota tim menjadi password sementara acak (Hanya Admin/Founder).
// @Description Password sementara hanya dikirim sekali di respons ini; sesi lama anggota ikut dikeluarkan.
// @Tags Teams
// @Produce json
// @Security BearerAuth
// @Router /api/teams/{id}/reset-password [put]
func ResetTeamPassword(c *gin.Context) {
	id := c.Param("id")
	var member models.TeamMember

	if err := config.DB.First(&member, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Anggota tidak ditemukan"})
		return
	}

	if !canManageMember(c, member) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya Founder yang dapat mereset password akun Admin atau Founder"})
		return
	}

	tempPassword, err := utils.GenerateTempPassword(12)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat password sementara"})
		return
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(tempPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
		return
	}

	member.Password = string(hashedPassword)
	member.TokenVersion++
	if err := config.DB.Save(&member).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan password baru"})
		return
	}

	utils.LogActivity(middleware.CurrentUserID(c), "Mereset password anggota", member.Name)
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{
		"message":            "Password berhasil direset",
		"temporary_password": tempPassword,
	})
}

const minPasswordLength = 8

func isFounder(c *gin.Context) bool {
	return middleware.CurrentRole(c) == middleware.RoleFounder
}

// canAssignRole: Founder boleh memberi role apa pun; Admin hanya jabatan anggota biasa
// (bukan Admin/Founder), agar akses pengelola tidak menyebar tanpa sepengetahuan Founder.
func canAssignRole(c *gin.Context, role string) bool {
	return isFounder(c) || !middleware.IsPrivilegedRole(role)
}

// canManageMember: Founder mengelola semua akun; Admin hanya akun anggota biasa.
func canManageMember(c *gin.Context, target models.TeamMember) bool {
	return isFounder(c) || !middleware.IsPrivilegedRole(target.Role)
}

func countFounders() int64 {
	var n int64
	config.DB.Model(&models.TeamMember{}).Where("role = ?", middleware.RoleFounder).Count(&n)
	return n
}
