package middleware

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"log"
	"time"

	"jalcode-api/config"

	"github.com/redis/go-redis/v9"
)

// Setiap login membuat satu sesi (klaim "sid" di access & refresh token). Refresh token mewarisi
// sid yang sama, jadi logout cukup mencabut sid itu: perangkat lain tetap login.

// SessionTTL sama dengan umur refresh token; setelah itu token sesi tersebut sudah mati sendiri.
const SessionTTL = 7 * 24 * time.Hour

// ErrSessionStoreUnavailable: Redis tidak tersedia, sesi tidak bisa dicabut satu per satu.
var ErrSessionStoreUnavailable = errors.New("penyimpanan sesi tidak tersedia")

func sessionRevokedKey(sid string) string { return "auth:revoked:" + sid }

// NewSessionID membuat id sesi acak (128 bit).
func NewSessionID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		// crypto/rand praktis tidak pernah gagal; tetap buat id unik berbasis waktu sebagai cadangan.
		return hex.EncodeToString([]byte(time.Now().Format(time.RFC3339Nano)))
	}
	return hex.EncodeToString(b)
}

// RevokeSession mencabut satu sesi sampai token-tokennya kedaluwarsa.
func RevokeSession(sid string) error {
	if sid == "" {
		return errors.New("sesi tanpa id")
	}
	if config.RDB == nil {
		return ErrSessionStoreUnavailable
	}
	return config.RDB.Set(config.Ctx, sessionRevokedKey(sid), "1", SessionTTL).Err()
}

// IsSessionRevoked: true jika sesi sudah di-logout. Token lama tanpa sid tidak pernah dicabut di sini
// (masih bisa diakhiri lewat versi token). Jika Redis bermasalah, request tetap dilayani agar
// aplikasi tidak mati karena cache; kejadian ini dicatat di log.
func IsSessionRevoked(sid string) bool {
	if sid == "" || config.RDB == nil {
		return false
	}
	n, err := config.RDB.Exists(config.Ctx, sessionRevokedKey(sid)).Result()
	if err != nil && !errors.Is(err, redis.Nil) {
		log.Println("⚠️  Gagal memeriksa status sesi:", err)
		return false
	}
	return n > 0
}
