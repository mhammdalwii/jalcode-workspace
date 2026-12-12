package models

import "testing"

func TestTaskSetStatusKeepsLegacyFieldsInSync(t *testing.T) {
	var task Task
	task.SetStatus(TaskReview)
	if task.IsDone || task.CompletedAt != nil {
		t.Fatal("review must not be done")
	}
	task.SetStatus(TaskDone)
	if !task.IsDone || task.CompletedAt == nil {
		t.Fatal("done must set is_done and completed_at")
	}
	first := *task.CompletedAt
	task.SetStatus(TaskDone)
	if !task.CompletedAt.Equal(first) {
		t.Fatal("completed_at must not move when re-set to done")
	}
	task.SetStatus(TaskInProgress)
	if task.IsDone || task.CompletedAt != nil {
		t.Fatal("reopening must clear is_done and completed_at")
	}
	if IsValidTaskStatus("selesai") || !IsValidTaskStatus(TaskDone) {
		t.Fatal("status validation wrong")
	}
}
