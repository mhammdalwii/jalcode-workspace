package controllers

import (
	"log"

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
