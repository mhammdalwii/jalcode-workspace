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

// Jenis notifikasi kalender konten.
const (
	NotifContentIdea     = "content_idea"     // ide baru / diajukan ulang, menunggu persetujuan Founder
	NotifContentApproved = "content_approved" // ide kamu disetujui
	NotifContentRejected = "content_rejected" // ide kamu ditolak
	NotifContentReview   = "content_review"   // konten siap direview
	NotifContentRevision = "content_revision" // konten dikembalikan untuk direvisi
	NotifContentAssigned = "content_assigned" // kamu menjadi PIC konten
	NotifContentComment  = "content_comment"  // komentar baru di konten yang kamu ikuti
	NotifContentDueSoon  = "content_due_soon" // jadwal tayang besok, konten belum siap / perlu diunggah
	NotifContentOverdue  = "content_overdue"  // lewat jadwal tayang tapi belum Published
)

// Jenis notifikasi dokumen proyek.
const (
	NotifDocumentSignNeeded = "document_sign_needed" // dokumen atas namamu menunggu tanda tanganmu
	NotifDocumentSigned     = "document_signed"      // klien sudah menandatangani dokumen
)

// Jenis notifikasi tagihan (untuk Founder & Admin).
const (
	NotifInvoiceDueSoon = "invoice_due_soon" // jatuh tempo dalam 3 hari
	NotifInvoiceOverdue = "invoice_overdue"  // lewat jatuh tempo, belum lunas
)

// Jenis notifikasi penawaran (quotation) dan pajak (untuk Founder & Admin).
const (
	NotifQuotationFollowUp = "quotation_followup" // terkirim ≥7 hari tanpa keputusan klien
	NotifQuotationAccepted = "quotation_accepted" // klien menyetujui penawaran
	NotifQuotationRejected = "quotation_rejected" // klien menolak penawaran
	NotifTaxReminder       = "tax_reminder"       // pengingat setor PPh Final bulan lalu
)

// Notification adalah pemberitahuan untuk satu penerima.
// TaskID/ProjectID/ContentID sengaja tanpa foreign key: notifikasinya dihapus manual saat tugas/konten dihapus.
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
	ContentID *uint       `json:"content_id" gorm:"index"`
	InvoiceID *uint       `json:"invoice_id" gorm:"index"`
	// QuotationID: penawaran terkait (tanpa foreign key; dihapus manual bersama quotation-nya).
	QuotationID *uint      `json:"quotation_id" gorm:"index"`
	ReadAt      *time.Time `json:"read_at"`
	CreatedAt   time.Time  `json:"created_at" gorm:"index:idx_notif_user_created,priority:2"`
}
