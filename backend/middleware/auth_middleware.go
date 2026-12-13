package middleware

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"jalcode-api/config"
	"jalcode-api/models"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"gorm.io/gorm"
)

var errAccountGone = errors.New("akun tidak ditemukan")

// authState: role & versi token terbaru sebuah akun (sumber kebenaran: database).
type authState struct {
	Role string
	Ver  int
}

// loadAuthState membaca role & versi token akun, dengan cache Redis 5 menit. Cache dihapus
// oleh hook TeamMember setiap akun diubah/dihapus, jadi perubahan tetap berlaku seketika.
func loadAuthState(id uint) (authState, error) {
	key := models.AuthCacheKey(id)
	if config.RDB != nil {
		if v, err := config.RDB.Get(config.Ctx, key).Result(); err == nil {
			if verStr, role, ok := strings.Cut(v, "|"); ok {
				if ver, err := strconv.Atoi(verStr); err == nil {
					return authState{Role: role, Ver: ver}, nil
				}
			}
		}
	}
	if config.DB == nil {
		return authState{}, errors.New("database belum siap")
	}
	var m models.TeamMember
	if err := config.DB.Select("id", "role", "token_version").First(&m, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return authState{}, errAccountGone
		}
		return authState{}, err
	}
	if config.RDB != nil {
		config.RDB.Set(config.Ctx, key, fmt.Sprintf("%d|%s", m.TokenVersion, m.Role), 5*time.Minute)
	}
	return authState{Role: m.Role, Ver: m.TokenVersion}, nil
}

// RequireAuth adalah fungsi penengah (middleware) untuk mengecek token
func RequireAuth(c *gin.Context) {
	// Ambil header Authorization dari request frontend/Postman
	authHeader := c.GetHeader("Authorization")

	if authHeader == "" {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Akses ditolak! Token tidak ditemukan."})
		return
	}

	// Pisahkan kata "Bearer " untuk mengambil token aslinya saja
	tokenString := strings.TrimSpace(strings.TrimPrefix(authHeader, "Bearer "))

	// Validasi keaslian token menggunakan kunci rahasia dari .env
	token, err := jwt.Parse(tokenString, func(token *jwt.Token) (interface{}, error) {
		if _, ok := token.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("metode enkripsi tidak valid")
		}
		return []byte(os.Getenv("JWT_SECRET")), nil
	}, jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}))

	// Jika token rusak, palsu, atau kedaluwarsa
	if err != nil || !token.Valid {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Token tidak valid atau sudah kedaluwarsa!"})
		return
	}

	claims, ok := token.Claims.(jwt.MapClaims)
	idFloat, idOK := claims["id"].(float64)
	if !ok || !idOK || idFloat <= 0 {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Gagal membaca isi token"})
		return
	}

	// Token sah belum tentu masih berlaku: akun bisa sudah dihapus, atau password/role-nya
	// berubah sejak token dibuat. Cek ke kondisi terbaru agar perubahan berlaku seketika.
	state, err := loadAuthState(uint(idFloat))
	if errors.Is(err, errAccountGone) {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Akun sudah tidak aktif"})
		return
	}
	if err != nil {
		c.AbortWithStatusJSON(http.StatusServiceUnavailable, gin.H{"error": "Server sedang sibuk, coba lagi sebentar"})
		return
	}
	tokenVer, _ := claims["ver"].(float64) // token tanpa "ver" = versi 0
	if int(tokenVer) != state.Ver {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Sesi sudah berakhir, silakan login ulang"})
		return
	}
	// Sesi yang sudah di-logout ditolak walau access token-nya belum kedaluwarsa.
	sid, _ := claims["sid"].(string)
	if IsSessionRevoked(sid) {
		c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"error": "Sesi sudah berakhir, silakan login ulang"})
		return
	}

	// Role diambil dari database, bukan dari token: penurunan/kenaikan role langsung berlaku.
	c.Set("id", idFloat)
	c.Set("role", state.Role)
	c.Set("sid", sid)

	// Jika token sah dan data berhasil disimpan, persilakan masuk ke Controller
	c.Next()
}
