package controllers

import (
	"log"
	"time"

	"jalcode-api/config"
	"jalcode-api/models"
)

// notifyContent membuat notifikasi kalender konten. Kegagalan hanya dicatat di log.
func notifyContent(recipients []uint, actorID uint, kind, title, body string, contentID uint) {
	if len(recipients) == 0 {
		return
	}
	var actor *uint
	if actorID != 0 {
		actor = &actorID
	}
	rows := make([]models.Notification, 0, len(recipients))
	for _, uid := range recipients {
		id := contentID
		rows = append(rows, models.Notification{
			UserID: uid, ActorID: actor, Type: kind, Title: title, Body: body, ContentID: &id,
		})
	}
	if err := config.DB.Create(&rows).Error; err != nil {
		log.Println("⚠️  Gagal membuat notifikasi konten:", err)
	}
}

// membersWithRoles: id anggota dengan salah satu role (tanpa membedakan huruf besar/kecil), kecuali pelaku.
func membersWithRoles(actorID uint, roles ...string) []uint {
	var ids []uint
	config.DB.Model(&models.TeamMember{}).Where("LOWER(role) IN ?", roles).Pluck("id", &ids)
	out := make([]uint, 0, len(ids))
	for _, id := range ids {
		if id != actorID {
			out = append(out, id)
		}
	}
	return out
}

func founderIDs(actorID uint) []uint { return membersWithRoles(actorID, "founder") }

func managerIDs(actorID uint) []uint { return membersWithRoles(actorID, "founder", "admin") }

// contentOwnerIDs: pembuat + PIC konten, tanpa pelaku.
func contentOwnerIDs(content models.ContentPlan, actorID uint) []uint {
	ids := []*uint{content.CreatedByID}
	for i := range content.PICs {
		ids = append(ids, &content.PICs[i].ID)
	}
	return recipientsExcept(actorID, ids...)
}

// notifyContentAssigned memberi tahu PIC yang baru ditambahkan (oldPICs nil = konten baru).
func notifyContentAssigned(content models.ContentPlan, actorID uint, oldPICs map[uint]bool) {
	ids := []*uint{}
	for i := range content.PICs {
		if !oldPICs[content.PICs[i].ID] {
			ids = append(ids, &content.PICs[i].ID)
		}
	}
	notifyContent(recipientsExcept(actorID, ids...), actorID, models.NotifContentAssigned,
		memberName(actorID)+" menjadikanmu PIC konten", content.Title, content.ID)
}

// notifyContentStatus memberi tahu pihak yang perlu bertindak setelah status konten berubah.
func notifyContentStatus(content models.ContentPlan, from string, actorID uint, reason string) {
	actor := memberName(actorID)
	body := content.Title
	if reason != "" {
		body += " — " + reason
	}

	switch {
	case from == contentIdea && content.Status == contentRejected:
		notifyContent(contentOwnerIDs(content, actorID), actorID, models.NotifContentRejected,
			actor+" menolak ide kontenmu", body, content.ID)
	case from == contentIdea:
		notifyContent(contentOwnerIDs(content, actorID), actorID, models.NotifContentApproved,
			actor+" menyetujui ide kontenmu", content.Title+" · masuk tahap "+content.Status, content.ID)
	case content.Status == contentIdea:
		notifyContent(founderIDs(actorID), actorID, models.NotifContentIdea,
			actor+" mengajukan ulang ide konten", content.Title, content.ID)
	case content.Status == contentReview:
		notifyContent(managerIDs(actorID), actorID, models.NotifContentReview,
			actor+" mengajukan konten untuk direview", content.Title, content.ID)
	case from == contentReview && content.Status == contentDrafting:
		notifyContent(contentOwnerIDs(content, actorID), actorID, models.NotifContentRevision,
			actor+" meminta revisi konten", body, content.ID)
	case content.Status == contentScheduled:
		notifyContent(contentOwnerIDs(content, actorID), actorID, models.NotifContentApproved,
			actor+" menyetujui & menjadwalkan konten", content.Title, content.ID)
	}
}

// ---------------------------------------------------------------------------
// Pengingat jadwal tayang (dipanggil tiap jam bersama pengingat tugas)
// ---------------------------------------------------------------------------

func uniqueIDs(lists ...[]uint) []uint {
	seen := map[uint]bool{}
	out := []uint{}
	for _, list := range lists {
		for _, id := range list {
			if id != 0 && !seen[id] {
				seen[id] = true
				out = append(out, id)
			}
		}
	}
	return out
}

// notifyContentOnce mengirim notifikasi hanya ke penerima yang belum menerima jenis yang sama untuk
// konten ini sejak `since`. Patokannya tanggal tayang, jadi konten yang dijadwal ulang akan
// diingatkan lagi untuk jadwal barunya.
func notifyContentOnce(recipients []uint, kind, title, body string, contentID uint, since time.Time) {
	pending := make([]uint, 0, len(recipients))
	for _, uid := range recipients {
		var n int64
		config.DB.Model(&models.Notification{}).
			Where("user_id = ? AND content_id = ? AND type = ? AND created_at >= ?", uid, contentID, kind, since).
			Count(&n)
		if n == 0 {
			pending = append(pending, uid)
		}
	}
	notifyContent(pending, 0, kind, title, body, contentID)
}

// RunContentReminders mengingatkan konten yang tayang besok tapi belum siap (atau perlu diunggah),
// dan konten yang lewat jadwal tayang tapi belum Published (maks. 7 hari ke belakang).
func RunContentReminders(now time.Time) {
	today := now.Format("2006-01-02")
	tomorrow := now.AddDate(0, 0, 1).Format("2006-01-02")
	weekAgo := now.AddDate(0, 0, -7).Format("2006-01-02")

	var soon []models.ContentPlan
	config.DB.Preload("PICs").
		Where("status IN ? AND DATE(publish_date) = ?", []string{contentIdea, contentDrafting, contentReview, contentScheduled}, tomorrow).
		Find(&soon)
	for _, c := range soon {
		owners := contentOwnerIDs(c, 0)
		var recipients []uint
		var title string
		switch c.Status {
		case contentScheduled:
			recipients, title = owners, "Konten tayang besok, siapkan unggahannya"
		case contentIdea:
			recipients, title = uniqueIDs(founderIDs(0), owners), "Tayang besok, tapi idenya belum disetujui"
		case contentReview:
			recipients, title = uniqueIDs(managerIDs(0), owners), "Tayang besok, masih menunggu review"
		default:
			recipients, title = owners, "Tayang besok, masih tahap produksi"
		}
		notifyContentOnce(recipients, models.NotifContentDueSoon, title, c.Title, c.ID, c.PublishDate.AddDate(0, 0, -2))
	}

	var overdue []models.ContentPlan
	config.DB.Preload("PICs").
		Where("status NOT IN ? AND DATE(publish_date) < ? AND DATE(publish_date) >= ?", []string{contentPublished, contentRejected}, today, weekAgo).
		Find(&overdue)
	for _, c := range overdue {
		recipients := uniqueIDs(managerIDs(0), contentOwnerIDs(c, 0))
		notifyContentOnce(recipients, models.NotifContentOverdue, "Konten melewati jadwal tayang", c.Title+" · masih tahap "+c.Status, c.ID, *c.PublishDate)
	}
}
