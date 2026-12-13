package controllers

import (
	"net/http/httptest"
	"testing"

	"jalcode-api/models"

	"github.com/gin-gonic/gin"
)

func ctxWithRole(role string) *gin.Context {
	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Set("role", role)
	return c
}

func TestCanAssignRole(t *testing.T) {
	cases := []struct {
		actor, role string
		want        bool
	}{
		{"Founder", "Founder", true},
		{"Founder", "Admin", true},
		{"Founder", "Visual Designer", true},
		{"Admin", "Visual Designer", true},
		{"Admin", "Admin", false},
		{"Admin", " admin ", false},
		{"Admin", "Founder", false},
	}
	for _, tc := range cases {
		if got := canAssignRole(ctxWithRole(tc.actor), tc.role); got != tc.want {
			t.Errorf("%s memberi role %q: got %v, want %v", tc.actor, tc.role, got, tc.want)
		}
	}
}

func TestCanManageMember(t *testing.T) {
	cases := []struct {
		actor, target string
		want          bool
	}{
		{"Founder", "Founder", true},
		{"Founder", "Admin", true},
		{"Admin", "Web Engineer Backend", true},
		{"Admin", "Admin", false},
		{"Admin", "Founder", false},
	}
	for _, tc := range cases {
		if got := canManageMember(ctxWithRole(tc.actor), models.TeamMember{Role: tc.target}); got != tc.want {
			t.Errorf("%s mengelola akun %s: got %v, want %v", tc.actor, tc.target, got, tc.want)
		}
	}
}
