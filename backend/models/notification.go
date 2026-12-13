package models

import "time"

// Jenis notifikasi tugas.
const (
	NotifTaskAssigned = "task_assigned" // ditugaskan ke kamu
	NotifTaskReview   = "task_review"   // tugas yang kamu berikan siap dicek
	NotifTaskDone     = "task_done"     // tugasmu dikonfirmasi selesai
	NotifTaskReturned = "task_returned" // tugasmu dikembalikan untuk diperbaiki
	NotifTaskComment  = "task_comment"  // komentar baru di tugas yang kamu ikuti
	NotifTaskDueSoon  = "task_due_soon" // tenggat besok
	NotifTaskOverdue  = "task_overdue"  // lewat tenggat
)

// Notification adalah pemberitahuan untuk satu penerima.
// TaskID/ProjectID sengaja tanpa foreign key: notifikasi tugas dihapus manual saat tugasnya dihapus.
type Notification struct {
	ID        uint        `json:"id" gorm:"primaryKey"`
	UserID    uint        `json:"user_id" gorm:"not null;index:idx_notif_user_created,priority:1"`
	User      *TeamMember `json:"-" gorm:"foreignKey:UserID;constraint:OnDelete:CASCADE"`
	ActorID   *uint       `json:"actor_id"`
	Actor     *TeamMember `json:"-" gorm:"foreignKey:ActorID;constraint:OnDelete:SET NULL"`
	Type      string      `json:"type" gorm:"type:varchar(30);not null"`
	Title     string      `json:"title" gorm:"type:varchar(200)"`
	Body      string      `json:"body" gorm:"type:text"`
	TaskID    *uint       `json:"task_id" gorm:"index"`
	ProjectID *uint       `json:"project_id"`
	ReadAt    *time.Time  `json:"read_at"`
	CreatedAt time.Time   `json:"created_at" gorm:"index:idx_notif_user_created,priority:2"`
}
