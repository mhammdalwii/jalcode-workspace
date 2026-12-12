package models

import (
	"jalcode-api/config"
	"time"

	"gorm.io/gorm"
)

// Status tugas. Alur: todo → in_progress → review (perlu dicek pemberi tugas) → done.
const (
	TaskTodo       = "todo"
	TaskInProgress = "in_progress"
	TaskReview     = "review"
	TaskDone       = "done"
)

// IsValidTaskStatus mengecek nilai status yang dikenal.
func IsValidTaskStatus(s string) bool {
	switch s {
	case TaskTodo, TaskInProgress, TaskReview, TaskDone:
		return true
	}
	return false
}

// Task merepresentasikan pekerjaan di dalam sebuah proyek yang ditugaskan ke anggota tim.
type Task struct {
	ID          uint        `json:"id" gorm:"primaryKey"`
	ProjectID   uint        `json:"project_id" gorm:"index"`
	Title       string      `json:"title"`
	Description string      `json:"description" gorm:"type:text"`
	Status      string      `json:"status" gorm:"type:varchar(20);not null;default:'todo';index"`
	// IsDone dipertahankan agar data & klien lama tetap kompatibel; selalu = (Status == done).
	IsDone      bool        `json:"is_done" gorm:"default:false"`
	AssigneeID  *uint       `json:"assignee_id" gorm:"index"`
	Assignee    *TeamMember `json:"assignee,omitempty" gorm:"foreignKey:AssigneeID;constraint:OnDelete:SET NULL"`
	CreatedByID *uint       `json:"created_by_id" gorm:"index"`
	CreatedBy   *TeamMember `json:"created_by,omitempty" gorm:"foreignKey:CreatedByID;constraint:OnDelete:SET NULL"`
	DueDate     *time.Time  `json:"due_date"`
	CompletedAt *time.Time  `json:"completed_at"`
	CreatedAt   time.Time   `json:"created_at"`
	UpdatedAt   time.Time   `json:"updated_at"`
}

// SetStatus mengubah status sekaligus menjaga IsDone & CompletedAt tetap konsisten.
func (t *Task) SetStatus(status string) {
	t.Status = status
	t.IsDone = status == TaskDone
	if t.IsDone {
		if t.CompletedAt == nil {
			now := time.Now()
			t.CompletedAt = &now
		}
	} else {
		t.CompletedAt = nil
	}
}

func (i *Task) AfterSave(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}

func (i *Task) AfterDelete(tx *gorm.DB) (err error) {
	if config.RDB != nil {
		config.RDB.Del(config.Ctx, "dashboard_utama_data")
	}
	return
}
