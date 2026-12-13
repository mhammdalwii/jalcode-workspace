package controllers

import "testing"

func TestWithStatusNote(t *testing.T) {
	cases := []struct {
		name, notes, status, reason, want string
	}{
		{"tolak tanpa brief", "", "Ditolak", "kurang relevan", "❌ ALASAN DITOLAK: kurang relevan"},
		{"tolak dengan brief", "Brief: warna brand", "Ditolak", "kurang relevan", "❌ ALASAN DITOLAK: kurang relevan\n\nBrief: warna brand"},
		{"revisi mengganti alasan lama", "❌ ALASAN DITOLAK: lama\n\nBrief", "Drafting", "logo kecil", "✏️ CATATAN REVISI: logo kecil\n\nBrief"},
		{"pindah tanpa alasan membuang penanda", "✏️ CATATAN REVISI: logo kecil\n\nBrief", "Review", "", "Brief"},
		{"penanda tanpa brief", "✏️ CATATAN REVISI: logo kecil", "Review", "", ""},
		{"alasan multi-baris jadi satu baris", "Brief", "Ditolak", "baris satu\n\nbaris dua", "❌ ALASAN DITOLAK: baris satu baris dua\n\nBrief"},
		{"brief biasa tidak diubah", "Brief biasa", "Terjadwal", "", "Brief biasa"},
	}
	for _, tc := range cases {
		if got := withStatusNote(tc.notes, tc.status, tc.reason); got != tc.want {
			t.Errorf("%s: got %q, want %q", tc.name, got, tc.want)
		}
	}
}
