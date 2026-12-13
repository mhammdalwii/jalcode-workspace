package utils

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"os"
)

// legacyFallbackKey adalah kunci bawaan lama yang dulu dipakai diam-diam saat
// ENCRYPTION_KEY tidak di-set. Sekarang hanya dipakai untuk MEMBUKA data lama
// agar bisa dienkripsi ulang dengan kunci dari .env (lihat ReencryptLegacy).
// Tidak pernah dipakai untuk mengenkripsi data baru.
const legacyFallbackKey = "JalcodeRahasiaSuperAman32Karaktr"

// CheckEncryptionKey memastikan ENCRYPTION_KEY valid. Dipanggil saat start;
// server tidak boleh jalan tanpa kunci yang benar.
func CheckEncryptionKey() error {
	key := os.Getenv("ENCRYPTION_KEY")
	if len(key) != 32 {
		return fmt.Errorf("ENCRYPTION_KEY harus tepat 32 karakter (sekarang %d)", len(key))
	}
	return nil
}

// IsLegacyEncryptionKey bernilai true jika ENCRYPTION_KEY sama dengan kunci bawaan lama
// (kunci itu tertulis di kode sumber, jadi tidak rahasia).
func IsLegacyEncryptionKey() bool {
	return os.Getenv("ENCRYPTION_KEY") == legacyFallbackKey
}

func getSecretKey() ([]byte, error) {
	if err := CheckEncryptionKey(); err != nil {
		return nil, err
	}
	return []byte(os.Getenv("ENCRYPTION_KEY")), nil
}

// Encrypt mengunci teks menjadi kode acak (AES-GCM)
func Encrypt(plainText string) (string, error) {
	key, err := getSecretKey()
	if err != nil {
		return "", err
	}
	return encryptWithKey(plainText, key)
}

// Decrypt membuka kode acak kembali menjadi teks asli
func Decrypt(encryptedText string) (string, error) {
	key, err := getSecretKey()
	if err != nil {
		return "", err
	}
	return decryptWithKey(encryptedText, key)
}

// ReencryptLegacy mengecek satu nilai terenkripsi. Jika nilainya masih memakai kunci
// bawaan lama, nilai itu dienkripsi ulang dengan kunci dari .env dan dikembalikan
// dengan migrated = true. Jika sudah memakai kunci sekarang, migrated = false.
// Error berarti nilai tidak bisa dibuka dengan kunci mana pun.
func ReencryptLegacy(encryptedText string) (newText string, migrated bool, err error) {
	key, err := getSecretKey()
	if err != nil {
		return "", false, err
	}
	if _, err := decryptWithKey(encryptedText, key); err == nil {
		return encryptedText, false, nil
	}
	plain, err := decryptWithKey(encryptedText, []byte(legacyFallbackKey))
	if err != nil {
		return "", false, errors.New("tidak bisa dibuka dengan kunci sekarang maupun kunci lama")
	}
	newText, err = encryptWithKey(plain, key)
	if err != nil {
		return "", false, err
	}
	return newText, true, nil
}

func encryptWithKey(plainText string, key []byte) (string, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}

	aesGCM, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}

	nonce := make([]byte, aesGCM.NonceSize())
	if _, err = io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}

	cipherText := aesGCM.Seal(nonce, nonce, []byte(plainText), nil)
	return base64.URLEncoding.EncodeToString(cipherText), nil
}

func decryptWithKey(encryptedText string, key []byte) (string, error) {
	data, err := base64.URLEncoding.DecodeString(encryptedText)
	if err != nil {
		return "", err
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}

	aesGCM, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}

	nonceSize := aesGCM.NonceSize()
	if len(data) < nonceSize {
		return "", errors.New("kode terenkripsi terlalu pendek")
	}

	nonce, cipherText := data[:nonceSize], data[nonceSize:]
	plainText, err := aesGCM.Open(nil, nonce, cipherText, nil)
	if err != nil {
		return "", err
	}

	return string(plainText), nil
}
