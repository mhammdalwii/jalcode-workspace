package filesign

import (
	"net/url"
	"strings"
	"testing"
	"time"
)

func TestSignAndVerifyUpload(t *testing.T) {
	t.Setenv("JWT_SECRET", "rahasia-uji-rahasia-uji-rahasia-uji")
	now := time.Date(2026, 12, 13, 10, 0, 0, 0, time.UTC)

	signed := SignUploadURL("https://api.jalcode.id/uploads/123.pdf", now)
	u, err := url.Parse(signed)
	if err != nil || u.Path != "/uploads/123.pdf" {
		t.Fatalf("URL bertanda tangan tidak valid: %s", signed)
	}
	exp, sig := u.Query().Get("exp"), u.Query().Get("sig")

	if !VerifyUpload("123.pdf", exp, sig, now) {
		t.Fatal("tanda tangan sah harus diterima")
	}
	if !VerifyUpload("123.pdf", exp, sig, now.Add(30*time.Hour)) {
		t.Fatal("masih berlaku esok harinya")
	}
	if VerifyUpload("123.pdf", exp, sig, now.Add(49*time.Hour)) {
		t.Fatal("harus kedaluwarsa setelah ~2 hari")
	}
	if VerifyUpload("456.pdf", exp, sig, now) {
		t.Fatal("tanda tangan tidak boleh berlaku untuk file lain")
	}
	if VerifyUpload("123.pdf", exp, "", now) || VerifyUpload("123.pdf", "abc", sig, now) {
		t.Fatal("sig kosong / exp rusak harus ditolak")
	}
	if VerifyUpload("123.pdf", "9999999999", sig, now) {
		t.Fatal("mengganti exp harus membatalkan tanda tangan")
	}

	// URL yang sama sepanjang hari (stabil untuk cache) & URL lama ditandatangani ulang dengan benar
	if SignUploadURL("https://api.jalcode.id/uploads/123.pdf", now.Add(5*time.Hour)) != signed {
		t.Fatal("URL harus stabil dalam hari yang sama")
	}
	if SignUploadURL(signed, now) != signed {
		t.Fatal("menandatangani ulang URL bertanda tangan harus menghasilkan URL yang sama")
	}

	// Kunci berbeda → tanda tangan lama tidak berlaku
	t.Setenv("JWT_SECRET", "kunci-lain-kunci-lain-kunci-lain-xx")
	if VerifyUpload("123.pdf", exp, sig, now) {
		t.Fatal("tanda tangan harus terikat ke JWT_SECRET")
	}
}

func TestSignUploadURLIgnoresOtherURLs(t *testing.T) {
	for _, raw := range []string{"", "https://example.com/logo.png", "data:image/png;base64,AAA", "https://api.jalcode.id/uploads/"} {
		if got := SignUploadURL(raw, time.Now()); got != raw {
			t.Errorf("URL non-lampiran harus tetap: %q → %q", raw, got)
		}
	}
	if got := SignUploadURL("https://api.jalcode.id/uploads/a.pdf", time.Now()); !strings.Contains(got, "sig=") {
		t.Errorf("lampiran harus ditandatangani: %q", got)
	}
}

func TestFileName(t *testing.T) {
	cases := map[string]string{
		"https://api.jalcode.id/uploads/1.pdf":             "1.pdf",
		"https://api.jalcode.id/uploads/1.pdf?exp=1&sig=x": "1.pdf",
		"https://api.jalcode.id/uploads/../main.go":        "",
		"https://api.jalcode.id/uploads/a/b.pdf":           "",
		"https://example.com/x.pdf":                        "",
	}
	for in, want := range cases {
		if got := FileName(in); got != want {
			t.Errorf("FileName(%q) = %q, want %q", in, got, want)
		}
	}
}
