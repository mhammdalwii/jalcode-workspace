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

func TestSplitTermin(t *testing.T) {
	plans := splitTermin(10_000_001, 40, 40)
	if len(plans) != 3 {
		t.Fatalf("want 3 termin, got %d", len(plans))
	}
	var sum int64
	for _, p := range plans {
		sum += p.Amount
	}
	if sum != 10_000_001 {
		t.Errorf("jumlah termin %d, want 10000001", sum)
	}
	if plans[0].Amount != 4_000_000 || plans[2].Percent != 20 {
		t.Errorf("unexpected split: %+v", plans)
	}
	if got := splitTermin(5_000_000, 50, 0); len(got) != 2 || got[1].Amount != 2_500_000 {
		t.Errorf("tanpa termin 2: %+v", got)
	}
}

func TestDraftInvoiceNotReceivable(t *testing.T) {
	inv := models.Invoice{Status: "Draft", Amount: 1_000_000}
	if invoiceRemaining(inv, 0) != 0 || recordableRemaining(inv, 0) != 0 {
		t.Error("invoice draf tidak boleh dihitung piutang / bisa dibayar")
	}
}
