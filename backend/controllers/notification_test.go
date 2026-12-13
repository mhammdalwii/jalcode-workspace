package controllers

import (
	"reflect"
	"testing"
)

func ptr(v uint) *uint { return &v }

func TestRecipientsExcept(t *testing.T) {
	got := recipientsExcept(5, ptr(5), nil, ptr(0), ptr(7), ptr(9), ptr(7))
	want := []uint{7, 9}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("recipientsExcept = %v, want %v (tanpa pelaku, nil, 0, dan duplikat)", got, want)
	}
	if got := recipientsExcept(3, ptr(3)); len(got) != 0 {
		t.Fatalf("pelaku tidak boleh menerima notifikasi atas tindakannya sendiri: %v", got)
	}
}
