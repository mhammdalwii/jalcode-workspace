package filesign

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"os"
	"strconv"
	"strings"
	"time"
)

// Link file lampiran (/uploads/...) diberi tanda tangan HMAC dan tanggal kedaluwarsa,
// sehingga file hanya bisa dibuka lewat link yang baru diberikan API kepada pengguna yang login.
// Link yang bocor / disimpan anggota yang sudah keluar berhenti berlaku setelah kedaluwarsa.

const uploadPathPrefix = "/uploads/"

// uploadKey diturunkan dari JWT_SECRET (bukan kunci JWT itu sendiri).
func uploadKey() []byte {
	mac := hmac.New(sha256.New, []byte(os.Getenv("JWT_SECRET")))
	mac.Write([]byte("jalcode-uploads-v1"))
	return mac.Sum(nil)
}

func uploadSignature(name string, exp int64) string {
	mac := hmac.New(sha256.New, uploadKey())
	mac.Write([]byte(name + "|" + strconv.FormatInt(exp, 10)))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

// uploadExpiry: tengah malam UTC berikutnya + 1 hari (berlaku 24–48 jam). Dibulatkan per hari
// agar URL yang sama tetap stabil sepanjang hari (ramah cache browser).
func uploadExpiry(now time.Time) int64 {
	u := now.UTC()
	midnight := time.Date(u.Year(), u.Month(), u.Day(), 0, 0, 0, 0, time.UTC)
	return midnight.AddDate(0, 0, 2).Unix()
}

// SignUploadURL menambahkan exp & sig ke URL file lampiran. URL lain dikembalikan apa adanya.
func SignUploadURL(raw string, now time.Time) string {
	i := strings.Index(raw, uploadPathPrefix)
	if i < 0 {
		return raw
	}
	base := raw
	if q := strings.IndexByte(base, '?'); q >= 0 {
		base = base[:q]
	}
	name := base[i+len(uploadPathPrefix):]
	if name == "" || strings.Contains(name, "/") {
		return raw
	}
	exp := uploadExpiry(now)
	return base + "?exp=" + strconv.FormatInt(exp, 10) + "&sig=" + uploadSignature(name, exp)
}

// VerifyUpload mengecek tanda tangan & masa berlaku untuk nama file tertentu.
func VerifyUpload(name, expStr, sig string, now time.Time) bool {
	exp, err := strconv.ParseInt(expStr, 10, 64)
	if err != nil || sig == "" || now.Unix() > exp {
		return false
	}
	return hmac.Equal([]byte(sig), []byte(uploadSignature(name, exp)))
}

// FileName mengambil nama file dari URL lampiran (tanpa query). "" jika bukan URL lampiran.
func FileName(raw string) string {
	i := strings.Index(raw, uploadPathPrefix)
	if i < 0 {
		return ""
	}
	name := raw[i+len(uploadPathPrefix):]
	if q := strings.IndexByte(name, '?'); q >= 0 {
		name = name[:q]
	}
	if name == "" || strings.ContainsAny(name, `/\`) || strings.Contains(name, "..") {
		return ""
	}
	return name
}
