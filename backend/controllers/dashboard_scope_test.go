package controllers

import "testing"

func TestScopeDashboardForMember(t *testing.T) {
	data := map[string]interface{}{
		"invoices": []interface{}{map[string]interface{}{"id": 1.0, "amount": 5000000.0}},
		"mentees": []interface{}{
			map[string]interface{}{"id": 1.0, "mentor_id": 7.0},
			map[string]interface{}{"id": 2.0, "mentor_id": 9.0},
		},
		"projects": []interface{}{map[string]interface{}{"id": 3.0}},
	}

	got := scopeDashboardForMember(data, 7)

	if inv := got["invoices"].([]interface{}); len(inv) != 0 {
		t.Fatalf("member must not receive invoices, got %v", inv)
	}
	if m := got["mentees"].([]interface{}); len(m) != 1 || m[0].(map[string]interface{})["id"] != 1.0 {
		t.Fatalf("member should only see own mentees, got %v", m)
	}
	if p := got["projects"].([]interface{}); len(p) != 1 {
		t.Fatalf("member should still see all projects, got %v", p)
	}
	// Data asli (yang juga disimpan di cache) tidak boleh ikut berubah
	if len(data["invoices"].([]interface{})) != 1 || len(data["mentees"].([]interface{})) != 2 {
		t.Fatal("original data was mutated")
	}
}
