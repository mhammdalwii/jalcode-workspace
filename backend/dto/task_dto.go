package dto

// TaskResponse mengatur data tugas yang dikirim ke Frontend
type TaskResponse struct {
	ID        uint   `json:"id"`
	ProjectID uint   `json:"project_id"`
	Title     string `json:"title"`
	IsDone    bool   `json:"is_done"`
}

// TaskRequest dipakai saat membuat & mengedit tugas.
// due_date format YYYY-MM-DD; kosong = tanpa tenggat. assignee_id null = belum ditugaskan.
type TaskRequest struct {
	ProjectID   uint   `json:"project_id" binding:"required"`
	Title       string `json:"title" binding:"required,max=200"`
	Description string `json:"description"`
	AssigneeID  *uint  `json:"assignee_id"`
	DueDate     string `json:"due_date"`
}

// TaskStatusRequest: kirim "status" (todo|in_progress|review|done).
// "is_done" tetap diterima untuk klien lama (true = done, false = todo).
// "note" opsional: alasan/catatan (mis. kenapa dikembalikan), disimpan sebagai komentar tugas.
type TaskStatusRequest struct {
	Status string `json:"status"`
	IsDone *bool  `json:"is_done"`
	Note   string `json:"note" binding:"max=2000"`
}

// TaskCommentRequest dipakai saat menulis komentar di tugas.
type TaskCommentRequest struct {
	Body string `json:"body" binding:"required,max=2000"`
}
