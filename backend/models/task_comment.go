package models

import "time"

// TaskComment adalah percakapan di dalam satu tugas (pertanyaan, progres, alasan dikembalikan).
// Ikut terhapus saat tugasnya dihapus.
type TaskComment struct {
	ID        uint        `json:"id" gorm:"primaryKey"`
	TaskID    uint        `json:"task_id" gorm:"not null;index"`
	Task      *Task       `json:"-" gorm:"foreignKey:TaskID;constraint:OnDelete:CASCADE"`
	AuthorID  *uint       `json:"author_id" gorm:"index"`
	Author    *TeamMember `json:"-" gorm:"foreignKey:AuthorID;constraint:OnDelete:SET NULL"`
	Body      string      `json:"body" gorm:"type:text;not null"`
	CreatedAt time.Time   `json:"created_at"`
}
