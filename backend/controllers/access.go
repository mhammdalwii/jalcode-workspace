package controllers

import (
	"jalcode-api/config"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"net/http"

	"github.com/gin-gonic/gin"
)

// Aturan akses Member (selain Founder/Admin):
//   - Proyek: boleh melihat semua; hanya boleh mengubah status, task, lampiran, dan requirement
//     proyek tempat ia ditugaskan.
//   - Konten: boleh membuat (selalu sebagai "Ide"), mengedit konten miliknya (pembuat atau PIC),
//     dan menghapusnya selama belum disetujui (status Ide/Ditolak).
//   - Rapat: boleh mencentang action item yang PIC-nya dia sendiri.
//   - Mentee: hanya melihat mentee bimbingannya.
//   - Keuangan (invoice, profit sharing) dan riwayat aktivitas: tidak ada akses.

func isAdmin(c *gin.Context) bool {
	role := middleware.CurrentRole(c)
	return role == middleware.RoleFounder || role == middleware.RoleAdmin
}

func isAssignedToProject(projectID, userID uint) bool {
	if projectID == 0 || userID == 0 {
		return false
	}
	var n int64
	config.DB.Table("project_team_members").Where("project_id = ? AND team_member_id = ?", projectID, userID).Count(&n)
	return n > 0
}

// ensureProjectAccess menulis 403 dan mengembalikan false jika pengguna bukan admin
// dan tidak ditugaskan di proyek ini.
func ensureProjectAccess(c *gin.Context, projectID uint) bool {
	if isAdmin(c) || isAssignedToProject(projectID, middleware.CurrentUserID(c)) {
		return true
	}
	c.JSON(http.StatusForbidden, gin.H{"error": "Akses ditolak: Anda tidak ditugaskan di proyek ini"})
	return false
}

// isContentOwner: pembuat konten atau salah satu PIC-nya.
func isContentOwner(content models.ContentPlan, userID uint) bool {
	if userID == 0 {
		return false
	}
	if content.CreatedByID != nil && *content.CreatedByID == userID {
		return true
	}
	var n int64
	config.DB.Table("content_plan_pics").Where("content_plan_id = ? AND team_member_id = ?", content.ID, userID).Count(&n)
	return n > 0
}

func isActionItemPIC(actionItemID, userID uint) bool {
	if userID == 0 {
		return false
	}
	var n int64
	config.DB.Table("action_item_pics").Where("meeting_action_item_id = ? AND team_member_id = ?", actionItemID, userID).Count(&n)
	return n > 0
}

// Konten yang belum disetujui Founder masih boleh dihapus pemiliknya.
func isContentUnapproved(status string) bool {
	return status == "Ide" || status == "Ditolak"
}
