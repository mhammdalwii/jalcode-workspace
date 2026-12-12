package utils

import (
	"crypto/rand"
	"math/big"
)

// Tanpa karakter yang mudah tertukar saat dibaca/diketik ulang (0/O, 1/l/I).
const tempPasswordAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"

// GenerateTempPassword membuat password acak yang aman secara kriptografis.
// Dipakai untuk reset password dan akun awal, menggantikan password tetap.
func GenerateTempPassword(length int) (string, error) {
	if length < 12 {
		length = 12
	}
	max := big.NewInt(int64(len(tempPasswordAlphabet)))
	buf := make([]byte, length)
	for i := range buf {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		buf[i] = tempPasswordAlphabet[n.Int64()]
	}
	return string(buf), nil
}
