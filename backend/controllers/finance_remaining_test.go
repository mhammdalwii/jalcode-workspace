package controllers

import (
	"jalcode-api/models"
	"testing"
)

func TestRecordableRemaining(t *testing.T) {
	cases := []struct {
		name           string
		status         string
		paid           int64
		wantRemaining  int64 // sisa tagihan (laporan piutang)
		wantRecordable int64 // batas nominal yang boleh dicatat
	}{
		{"belum dibayar", "Unpaid", 0, 1_000_000, 1_000_000},
		{"cicilan", "Unpaid", 400_000, 600_000, 600_000},
		{"lunas lama tanpa catatan kas", "Paid", 0, 0, 1_000_000},
		{"lunas lewat kas", "Paid", 1_000_000, 0, 0},
	}
	for _, c := range cases {
		inv := models.Invoice{Status: c.status, Amount: 1_000_000}
		if got := invoiceRemaining(inv, c.paid); got != c.wantRemaining {
			t.Errorf("%s: invoiceRemaining = %d, want %d", c.name, got, c.wantRemaining)
		}
		if got := recordableRemaining(inv, c.paid); got != c.wantRecordable {
			t.Errorf("%s: recordableRemaining = %d, want %d", c.name, got, c.wantRecordable)
		}
	}
}
