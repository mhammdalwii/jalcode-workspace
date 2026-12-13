package utils

import "testing"

const testKey = "0123456789abcdef0123456789abcdef"

func TestCheckEncryptionKey(t *testing.T) {
	cases := map[string]bool{"": false, "pendek": false, testKey: true, testKey + "x": false}
	for key, ok := range cases {
		t.Setenv("ENCRYPTION_KEY", key)
		if err := CheckEncryptionKey(); (err == nil) != ok {
			t.Errorf("key len %d: err = %v, want ok=%v", len(key), err, ok)
		}
	}
}

func TestEncryptFailsWithoutKey(t *testing.T) {
	t.Setenv("ENCRYPTION_KEY", "")
	if _, err := Encrypt("rahasia"); err == nil {
		t.Fatal("Encrypt harus gagal tanpa ENCRYPTION_KEY, bukan memakai kunci bawaan")
	}
}

func TestEncryptDecryptRoundTrip(t *testing.T) {
	t.Setenv("ENCRYPTION_KEY", testKey)
	enc, err := Encrypt("password-klien")
	if err != nil {
		t.Fatal(err)
	}
	got, err := Decrypt(enc)
	if err != nil || got != "password-klien" {
		t.Fatalf("Decrypt = %q, %v", got, err)
	}
}

func TestReencryptLegacy(t *testing.T) {
	legacy, err := encryptWithKey("password-lama", []byte(legacyFallbackKey))
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("ENCRYPTION_KEY", testKey)

	newText, migrated, err := ReencryptLegacy(legacy)
	if err != nil || !migrated {
		t.Fatalf("data lama harus dimigrasi: migrated=%v err=%v", migrated, err)
	}
	if got, err := Decrypt(newText); err != nil || got != "password-lama" {
		t.Fatalf("hasil migrasi tidak bisa dibuka dengan kunci baru: %q, %v", got, err)
	}

	// Nilai yang sudah memakai kunci sekarang tidak diubah.
	same, migrated, err := ReencryptLegacy(newText)
	if err != nil || migrated || same != newText {
		t.Fatalf("data baru tidak boleh dimigrasi ulang: migrated=%v err=%v", migrated, err)
	}

	// Data yang tidak bisa dibuka dengan kunci mana pun menghasilkan error.
	other, _ := encryptWithKey("x", []byte("ffffffffffffffffffffffffffffffff"))
	if _, _, err := ReencryptLegacy(other); err == nil {
		t.Fatal("data dengan kunci tak dikenal harus error")
	}
}
