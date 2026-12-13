package controllers

import (
	"jalcode-api/config"
	"jalcode-api/dto"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// --- FUNGSI BANTUAN UNTUK MEMBUAT 2 TOKEN ---
// sid adalah id sesi (satu per login, diwariskan saat refresh) agar logout bisa mencabut
// sesi perangkat ini saja.
func generateTokens(user models.TeamMember, sid string) (string, string, error) {
	//  Access Token (Umur Pendek: 15 Menit)
	accessToken := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"id":   user.ID,
		"role": user.Role,
		"ver":  user.TokenVersion, // dicek RequireAuth: token hangus begitu password/role berubah
		"sid":  sid,
		"exp":  time.Now().Add(time.Minute * 15).Unix(),
	})
	accessTokenString, err := accessToken.SignedString([]byte(os.Getenv("JWT_SECRET")))
	if err != nil {
		return "", "", err
	}

	// Buat Refresh Token (Umur Panjang: 7 Hari)
	refreshToken := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
		"id":  user.ID,
		"ver": user.TokenVersion, // refresh token hangus saat password/role berubah
		"sid": sid,
		"exp": time.Now().Add(middleware.SessionTTL).Unix(),
	})
	// Menggunakan Secret khusus untuk Refresh Token
	refreshTokenString, err := refreshToken.SignedString([]byte(os.Getenv("JWT_REFRESH_SECRET")))
	if err != nil {
		return "", "", err
	}

	return accessTokenString, refreshTokenString, nil
}

// @Summary Register member baru
// @Description Mendaftarkan anggota tim baru ke dalam sistem
// @Tags Auth
// @Accept json
// @Produce json
// @Param body body dto.RegisterRequest true "Data Registrasi"
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/auth/register [post]
// Hanya Founder (lihat auth_routes.go). Pendaftaran publik ditutup.
func Register(c *gin.Context) {
	var req dto.RegisterRequest

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Input tidak valid: " + err.Error()})
		return
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
		return
	}

	user := models.TeamMember{
		Name:     req.Name,
		Email:    req.Email,
		Password: string(hashedPassword),
		Role:     req.Role,
	}

	if err := config.DB.Create(&user).Error; err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Gagal mendaftarkan user (email mungkin sudah dipakai)"})
		return
	}

	utils.LogActivity(middleware.CurrentUserID(c), "Mendaftarkan akun", user.Name+" ("+user.Role+")")
	c.JSON(http.StatusOK, gin.H{"message": "Registrasi berhasil"})
}

// @Summary Login pengguna
// @Description Melakukan autentikasi menggunakan email dan password untuk mendapatkan Access dan Refresh Token
// @Tags Auth
// @Accept json
// @Produce json
// @Param body body dto.LoginRequest true "Data Login"
// @Success 200 {object} map[string]interface{} "Berhasil login & mendapat token"
// @Router /api/auth/login [post]
func Login(c *gin.Context) {
	var input dto.LoginRequest

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var user models.TeamMember
	if err := config.DB.Where("email = ?", input.Email).First(&user).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email atau password salah!"})
		return
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(input.Password)); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Email atau password salah!"})
		return
	}

	// Gunakan fungsi bantuan baru untuk mencetak 2 token
	accessToken, refreshToken, err := generateTokens(user, middleware.NewSessionID())
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat token"})
		return
	}

	// Kirim token dan data user ke frontend
	c.JSON(http.StatusOK, gin.H{
		"message":       "Login berhasil!",
		"token":         accessToken,
		"refresh_token": refreshToken,
		"user": gin.H{
			"id":   user.ID,
			"name": user.Name,
			"role": user.Role,
		},
	})
}

// @Summary Refresh Token
// @Description Mendapatkan token akses baru menggunakan refresh token
// @Tags Auth
// @Accept json
// @Produce json
// @Param body body map[string]string true "Format: {\"refresh_token\": \"string\"}"
// @Success 200 {object} map[string]interface{} "Berhasil mendapat token baru"
// @Router /api/auth/refresh [post]
func RefreshToken(c *gin.Context) {
	var input struct {
		RefreshToken string `json:"refresh_token" binding:"required"`
	}

	if err := c.ShouldBindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Refresh token diperlukan"})
		return
	}

	// Validasi Refresh Token
	token, err := jwt.Parse(input.RefreshToken, func(token *jwt.Token) (interface{}, error) {
		return []byte(os.Getenv("JWT_REFRESH_SECRET")), nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))

	if err != nil || !token.Valid {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Refresh token tidak valid atau kedaluwarsa"})
		return
	}

	// Ekstrak ID
	claims, _ := token.Claims.(jwt.MapClaims)
	userID, ok := claims["id"].(float64)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Refresh token tidak valid"})
		return
	}

	// Cek database untuk melihat apakah user masih ada dan ambil Role terbarunya
	var user models.TeamMember
	if err := config.DB.First(&user, uint(userID)).Error; err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "User tidak ditemukan di sistem"})
		return
	}

	// Token lama (sebelum password direset/diubah) ditolak. Token tanpa "ver" = versi 0.
	tokenVersion, _ := claims["ver"].(float64)
	if int(tokenVersion) != user.TokenVersion {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi sudah tidak berlaku, silakan login kembali"})
		return
	}

	// Sesi yang sudah logout tidak boleh dihidupkan lagi lewat refresh token lamanya.
	sid, _ := claims["sid"].(string)
	if middleware.IsSessionRevoked(sid) {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Sesi sudah berakhir, silakan login kembali"})
		return
	}
	if sid == "" {
		sid = middleware.NewSessionID() // token lama sebelum ada sid: mulai sesi baru
	}

	// Cetak token baru dengan Role yang mungkin sudah diperbarui
	newAccessToken, newRefreshToken, err := generateTokens(user, sid)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat ulang token"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"token":         newAccessToken,
		"refresh_token": newRefreshToken,
	})
}

// @Summary Update Password
// @Description Mengganti password pengguna yang sedang login
// @Tags Auth
// @Accept json
// @Produce json
// @Security BearerAuth
// @Router /api/auth/update-password [put]
func UpdatePassword(c *gin.Context) {
	userID := middleware.CurrentUserID(c)
	if userID == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Anda belum login"})
		return
	}

	var req struct {
		CurrentPassword string `json:"current_password" binding:"required"`
		NewPassword     string `json:"new_password" binding:"required,min=8"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format data salah atau password kurang dari 8 karakter"})
		return
	}

	var user models.TeamMember
	if err := config.DB.First(&user, userID).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Pengguna tidak ditemukan"})
		return
	}

	err := bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(req.CurrentPassword))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Password saat ini salah!"})
		return
	}

	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengenkripsi password"})
		return
	}

	// Naikkan versi token: sesi di perangkat lain otomatis keluar saat refresh berikutnya.
	user.Password = string(hashedPassword)
	user.TokenVersion++
	if err := config.DB.Save(&user).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan password baru"})
		return
	}

	// Sesi perangkat ini tetap aktif dengan token baru.
	accessToken, refreshToken, err := generateTokens(user, middleware.NewSessionID())
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"message": "Password berhasil diperbarui. Silakan login kembali."})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message":       "Password berhasil diperbarui! Sesi di perangkat lain telah dikeluarkan.",
		"token":         accessToken,
		"refresh_token": refreshToken,
	})
}

// sessionFromRefreshToken membaca id pengguna & sid dari refresh token. Tanda tangan tetap
// diperiksa, tetapi token yang sudah kedaluwarsa tetap diterima: logout harus selalu bisa.
func sessionFromRefreshToken(raw string) (uint, string, bool) {
	if raw == "" {
		return 0, "", false
	}
	token, err := jwt.Parse(raw, func(token *jwt.Token) (interface{}, error) {
		return []byte(os.Getenv("JWT_REFRESH_SECRET")), nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithoutClaimsValidation())
	if err != nil || !token.Valid {
		return 0, "", false
	}
	claims, _ := token.Claims.(jwt.MapClaims)
	id, ok := claims["id"].(float64)
	if !ok || id <= 0 {
		return 0, "", false
	}
	sid, _ := claims["sid"].(string)
	return uint(id), sid, true
}

// endAllSessions menaikkan versi token: semua sesi akun ini (di semua perangkat) berakhir.
func endAllSessions(userID uint) error {
	return config.DB.Model(&models.TeamMember{ID: userID}).
		Update("token_version", gorm.Expr("token_version + 1")).Error
}

// @Summary Logout
// @Description Mengakhiri sesi perangkat ini. Access & refresh token sesi ini langsung tidak berlaku; perangkat lain tetap login.
// @Tags Auth
// @Accept json
// @Produce json
// @Param body body map[string]string true "Format: {\"refresh_token\": \"string\"}"
// @Success 200 {object} map[string]interface{}
// @Router /api/auth/logout [post]
func Logout(c *gin.Context) {
	var input struct {
		RefreshToken string `json:"refresh_token"`
	}
	_ = c.ShouldBindJSON(&input)

	userID, sid, ok := sessionFromRefreshToken(input.RefreshToken)
	if !ok {
		// Token tidak dikenali: tidak ada sesi yang bisa diakhiri, anggap sudah keluar.
		c.JSON(http.StatusOK, gin.H{"message": "Berhasil keluar"})
		return
	}

	if err := middleware.RevokeSession(sid); err != nil {
		// Token lama tanpa sid, atau Redis tidak tersedia: akhiri semua sesi akun ini agar
		// token yang mungkin sudah bocor tetap mati.
		if err := endAllSessions(userID); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengakhiri sesi"})
			return
		}
	}
	c.JSON(http.StatusOK, gin.H{"message": "Berhasil keluar"})
}

// @Summary Logout dari semua perangkat
// @Description Mengakhiri semua sesi akun yang sedang login, termasuk perangkat ini.
// @Tags Auth
// @Produce json
// @Success 200 {object} map[string]interface{}
// @Security BearerAuth
// @Router /api/auth/logout-all [post]
func LogoutAll(c *gin.Context) {
	userID := middleware.CurrentUserID(c)
	if userID == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Anda belum login"})
		return
	}
	if err := endAllSessions(userID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengakhiri sesi"})
		return
	}
	utils.LogActivity(userID, "Keluar dari semua perangkat", "")
	c.JSON(http.StatusOK, gin.H{"message": "Semua sesi telah diakhiri"})
}
