package controllers

import (
	"bytes"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"jalcode-api/config"
	"jalcode-api/middleware"
	"jalcode-api/models"
	"jalcode-api/utils"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

const (
	signatureLinkTTL   = 7 * 24 * time.Hour
	maxSignatureChars  = 400_000 // ±300 KB PNG dalam base64
	maxDocPayloadBytes = 100_000
	pngDataURLPrefix   = "data:image/png;base64,"
)

var docLabels = map[string]string{"spk": "SPK", "bast": "BAST"}

var pngMagic = []byte{0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'}

// validateSignatureImage memastikan tanda tangan berupa data URL PNG yang sah dan tidak terlalu besar.
func validateSignatureImage(s string) error {
	if !strings.HasPrefix(s, pngDataURLPrefix) {
		return errors.New("tanda tangan harus berupa gambar PNG")
	}
	if len(s) > maxSignatureChars {
		return errors.New("gambar tanda tangan terlalu besar (maks. ±300 KB)")
	}
	raw, err := base64.StdEncoding.DecodeString(s[len(pngDataURLPrefix):])
	if err != nil || !bytes.HasPrefix(raw, pngMagic) {
		return errors.New("gambar tanda tangan tidak valid")
	}
	return nil
}

func hashSignatureToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func newSignatureToken() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}

// signatureStatus: status yang ditampilkan; link yang belum ditandatangani dan sudah lewat waktunya = "expired".
func signatureStatus(r models.SignatureRequest, now time.Time) string {
	if r.Status == models.SignaturePending && now.After(r.ExpiresAt) {
		return "expired"
	}
	return r.Status
}

func loadMemberSignature(memberID uint) string {
	var sig models.MemberSignature
	if err := config.DB.First(&sig, "member_id = ?", memberID).Error; err != nil {
		return ""
	}
	return sig.Image
}

// defaultIssuer: Founder pertama, dipakai bila dokumen tidak menyebut penanda tangan Jalcode.
func defaultIssuer() (models.TeamMember, error) {
	var m models.TeamMember
	err := config.DB.Select("id", "name", "role").Where("LOWER(role) = ?", "founder").Order("id asc").First(&m).Error
	return m, err
}

func notifyProject(recipients []uint, actorID uint, kind, title, body string, projectID uint) {
	if len(recipients) == 0 {
		return
	}
	var actor *uint
	if actorID != 0 {
		actor = &actorID
	}
	rows := make([]models.Notification, 0, len(recipients))
	for _, uid := range recipients {
		pid := projectID
		rows = append(rows, models.Notification{UserID: uid, ActorID: actor, Type: kind, Title: title, Body: body, ProjectID: &pid})
	}
	if err := config.DB.Create(&rows).Error; err != nil {
		log.Println("⚠️  Gagal membuat notifikasi dokumen:", err)
	}
}

func signatureRequestJSON(r models.SignatureRequest, token string) gin.H {
	out := gin.H{
		"id": r.ID, "project_id": r.ProjectID, "doc_type": r.DocType, "payload": json.RawMessage(r.Payload),
		"status": signatureStatus(r, time.Now()), "expires_at": r.ExpiresAt,
		"issuer_id": r.IssuerID, "issuer_name": r.IssuerName, "issuer_signature": r.IssuerSignature, "issuer_signed_at": r.IssuerSignedAt,
		"signer_name": r.SignerName, "signer_signature": r.SignerSignature, "signed_at": r.SignedAt,
		"signer_ip": r.SignerIP, "signer_user_agent": r.SignerUserAgent,
		"created_by_id": r.CreatedByID, "created_at": r.CreatedAt,
	}
	if token != "" {
		out["token"] = token
	}
	return out
}

// ---------------------------------------------------------------------------
// Tanda tangan tersimpan milik pengguna
// ---------------------------------------------------------------------------

// @Summary Tanda tangan tersimpan saya
// @Tags Signatures
// @Produce json
// @Security BearerAuth
// @Router /api/me/signature [get]
func GetMySignature(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"data": gin.H{"image": loadMemberSignature(middleware.CurrentUserID(c))}})
}

// @Summary Simpan tanda tangan saya
// @Tags Signatures
// @Accept json
// @Produce json
// @Param body body map[string]string true "Format: {\"image\": \"data:image/png;base64,...\"}"
// @Security BearerAuth
// @Router /api/me/signature [put]
func SaveMySignature(c *gin.Context) {
	var req struct {
		Image string `json:"image" binding:"required"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Gambar tanda tangan wajib diisi"})
		return
	}
	if err := validateSignatureImage(req.Image); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	uid := middleware.CurrentUserID(c)
	sig := models.MemberSignature{MemberID: uid, Image: req.Image}
	if err := config.DB.Save(&sig).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan tanda tangan"})
		return
	}
	utils.LogActivity(uid, "Memperbarui tanda tangan tersimpan", "")
	c.JSON(http.StatusOK, gin.H{"message": "Tanda tangan disimpan", "data": gin.H{"image": sig.Image}})
}

// @Summary Hapus tanda tangan saya
// @Tags Signatures
// @Produce json
// @Security BearerAuth
// @Router /api/me/signature [delete]
func DeleteMySignature(c *gin.Context) {
	uid := middleware.CurrentUserID(c)
	if err := config.DB.Delete(&models.MemberSignature{}, "member_id = ?", uid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus tanda tangan"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Tanda tangan dihapus"})
}

// ---------------------------------------------------------------------------
// Permintaan tanda tangan dokumen (dashboard)
// ---------------------------------------------------------------------------

// @Summary Buat link tanda tangan dokumen
// @Description Membekukan isi dokumen (SPK/BAST) dan membuat link sekali pakai untuk klien (berlaku 7 hari)
// @Tags Signatures
// @Accept json
// @Produce json
// @Param id path int true "ID Proyek"
// @Security BearerAuth
// @Router /api/projects/{id}/signature-requests [post]
func CreateSignatureRequest(c *gin.Context) {
	var project models.Project
	if err := config.DB.Select("id", "title").First(&project, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Proyek tidak ditemukan"})
		return
	}
	var req struct {
		DocType  string          `json:"doc_type" binding:"required"`
		Payload  json.RawMessage `json:"payload" binding:"required"`
		IssuerID uint            `json:"issuer_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data dokumen tidak lengkap"})
		return
	}
	label, ok := docLabels[req.DocType]
	if !ok {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Jenis dokumen tidak didukung"})
		return
	}
	if len(req.Payload) > maxDocPayloadBytes || !json.Valid(req.Payload) || req.Payload[0] != '{' {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Isi dokumen tidak valid"})
		return
	}

	var issuer models.TeamMember
	var err error
	if req.IssuerID != 0 {
		err = config.DB.Select("id", "name", "role").First(&issuer, req.IssuerID).Error
	} else {
		issuer, err = defaultIssuer()
	}
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Penanda tangan dari pihak Jalcode tidak ditemukan"})
		return
	}

	token, err := newSignatureToken()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat link"})
		return
	}
	tokenEnc, err := utils.Encrypt(token)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membuat link"})
		return
	}

	uid := middleware.CurrentUserID(c)
	issuerID := issuer.ID
	r := models.SignatureRequest{
		ProjectID: project.ID, DocType: req.DocType, Payload: string(req.Payload),
		TokenHash: hashSignatureToken(token), TokenEnc: tokenEnc,
		Status: models.SignaturePending, ExpiresAt: time.Now().Add(signatureLinkTTL),
		IssuerID: &issuerID, IssuerName: issuer.Name, CreatedByID: &uid,
	}
	// Tanda tangan tersimpan hanya dipasang otomatis bila pembuat dokumen adalah penanda tangannya sendiri.
	if issuer.ID == uid {
		if img := loadMemberSignature(uid); img != "" {
			now := time.Now()
			r.IssuerSignature, r.IssuerSignedAt = img, &now
		}
	}
	if err := config.DB.Create(&r).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan dokumen"})
		return
	}

	if issuer.ID != uid {
		notifyProject([]uint{issuer.ID}, uid, models.NotifDocumentSignNeeded,
			label+" atas nama Anda menunggu tanda tangan", memberName(uid)+" membuat "+label+" untuk "+project.Title, project.ID)
	}
	utils.LogActivity(uid, "Membuat link tanda tangan "+label, project.Title)
	c.JSON(http.StatusCreated, gin.H{"message": "Link tanda tangan dibuat", "data": signatureRequestJSON(r, token)})
}

// @Summary Daftar dokumen bertanda tangan proyek
// @Description Admin melihat semua; anggota lain hanya dokumen yang menunggu tanda tangannya
// @Tags Signatures
// @Produce json
// @Param id path int true "ID Proyek"
// @Security BearerAuth
// @Router /api/projects/{id}/signature-requests [get]
func ListSignatureRequests(c *gin.Context) {
	q := config.DB.Where("project_id = ?", c.Param("id")).Order("created_at desc")
	admin := isAdmin(c)
	if !admin {
		q = q.Where("issuer_id = ?", middleware.CurrentUserID(c))
	}
	var rows []models.SignatureRequest
	if err := q.Find(&rows).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal mengambil dokumen"})
		return
	}
	now := time.Now()
	data := make([]gin.H, 0, len(rows))
	for _, r := range rows {
		token := ""
		if admin && signatureStatus(r, now) == models.SignaturePending {
			token, _ = utils.Decrypt(r.TokenEnc)
		}
		data = append(data, signatureRequestJSON(r, token))
	}
	c.Header("Cache-Control", "no-store")
	c.JSON(http.StatusOK, gin.H{"data": data})
}

// @Summary Batalkan link tanda tangan
// @Tags Signatures
// @Produce json
// @Param id path int true "ID Permintaan"
// @Security BearerAuth
// @Router /api/signature-requests/{id}/cancel [post]
func CancelSignatureRequest(c *gin.Context) {
	var r models.SignatureRequest
	if err := config.DB.First(&r, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Dokumen tidak ditemukan"})
		return
	}
	res := config.DB.Model(&models.SignatureRequest{}).Where("id = ? AND status = ?", r.ID, models.SignaturePending).Update("status", models.SignatureCancelled)
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal membatalkan"})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Dokumen sudah ditandatangani atau dibatalkan"})
		return
	}
	utils.LogActivity(middleware.CurrentUserID(c), "Membatalkan link tanda tangan "+docLabels[r.DocType], projectTitle(r.ProjectID))
	c.JSON(http.StatusOK, gin.H{"message": "Link dibatalkan"})
}

// @Summary Tanda tangani dokumen sebagai pihak Jalcode
// @Description Memasang tanda tangan tersimpan milik penanda tangan Jalcode pada dokumen
// @Tags Signatures
// @Produce json
// @Param id path int true "ID Permintaan"
// @Security BearerAuth
// @Router /api/signature-requests/{id}/issuer-sign [post]
func IssuerSignRequest(c *gin.Context) {
	var r models.SignatureRequest
	if err := config.DB.First(&r, c.Param("id")).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Dokumen tidak ditemukan"})
		return
	}
	uid := middleware.CurrentUserID(c)
	if r.IssuerID == nil || *r.IssuerID != uid {
		c.JSON(http.StatusForbidden, gin.H{"error": "Hanya penanda tangan dokumen ini yang dapat menandatanganinya"})
		return
	}
	if r.Status == models.SignatureCancelled {
		c.JSON(http.StatusConflict, gin.H{"error": "Dokumen sudah dibatalkan"})
		return
	}
	if r.IssuerSignature != "" {
		c.JSON(http.StatusConflict, gin.H{"error": "Dokumen sudah Anda tandatangani"})
		return
	}
	img := loadMemberSignature(uid)
	if img == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Simpan tanda tangan Anda dulu di Pengaturan → Tanda tangan"})
		return
	}
	now := time.Now()
	if err := config.DB.Model(&r).Updates(map[string]interface{}{"issuer_signature": img, "issuer_signed_at": now}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menandatangani"})
		return
	}
	r.IssuerSignature, r.IssuerSignedAt = img, &now
	utils.LogActivity(uid, "Menandatangani "+docLabels[r.DocType], projectTitle(r.ProjectID))
	c.JSON(http.StatusOK, gin.H{"message": "Dokumen ditandatangani", "data": signatureRequestJSON(r, "")})
}

// ---------------------------------------------------------------------------
// Halaman publik klien (tanpa login, dikenali dari token link)
// ---------------------------------------------------------------------------

func findByToken(token string) (models.SignatureRequest, error) {
	var r models.SignatureRequest
	if len(token) < 20 || len(token) > 100 {
		return r, gorm.ErrRecordNotFound
	}
	err := config.DB.Where("token_hash = ?", hashSignatureToken(token)).First(&r).Error
	return r, err
}

// publicSignatureJSON: hanya data yang dibutuhkan klien (tanpa IP/perangkat/ID internal).
func publicSignatureJSON(r models.SignatureRequest) gin.H {
	return gin.H{
		"doc_type": r.DocType, "payload": json.RawMessage(r.Payload), "status": signatureStatus(r, time.Now()),
		"expires_at": r.ExpiresAt, "project_title": projectTitle(r.ProjectID),
		"issuer_name": r.IssuerName, "issuer_signature": r.IssuerSignature, "issuer_signed_at": r.IssuerSignedAt,
		"signer_name": r.SignerName, "signer_signature": r.SignerSignature, "signed_at": r.SignedAt,
	}
}

// @Summary Buka dokumen untuk ditandatangani (publik)
// @Tags Signatures
// @Produce json
// @Param token path string true "Token link"
// @Router /api/public/sign/{token} [get]
func GetPublicSignature(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	c.Header("X-Robots-Tag", "noindex")
	r, err := findByToken(c.Param("token"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Link tidak valid. Minta link baru ke tim Jalcode."})
		return
	}
	if r.Status == models.SignatureCancelled {
		c.JSON(http.StatusGone, gin.H{"error": "Link ini sudah dibatalkan. Minta link baru ke tim Jalcode."})
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": publicSignatureJSON(r)})
}

// @Summary Tanda tangani dokumen (publik)
// @Tags Signatures
// @Accept json
// @Produce json
// @Param token path string true "Token link"
// @Router /api/public/sign/{token} [post]
func SubmitPublicSignature(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	r, err := findByToken(c.Param("token"))
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Link tidak valid. Minta link baru ke tim Jalcode."})
		return
	}
	switch signatureStatus(r, time.Now()) {
	case models.SignatureSigned:
		c.JSON(http.StatusConflict, gin.H{"error": "Dokumen ini sudah ditandatangani"})
		return
	case models.SignatureCancelled:
		c.JSON(http.StatusGone, gin.H{"error": "Link ini sudah dibatalkan. Minta link baru ke tim Jalcode."})
		return
	case "expired":
		c.JSON(http.StatusGone, gin.H{"error": "Link ini sudah kedaluwarsa. Minta link baru ke tim Jalcode."})
		return
	}

	var req struct {
		Name      string `json:"name"`
		Agree     bool   `json:"agree"`
		Signature string `json:"signature"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak lengkap"})
		return
	}
	name := strings.Join(strings.Fields(req.Name), " ")
	if n := utf8.RuneCountInString(name); n < 2 || n > 120 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Tulis nama lengkap Anda"})
		return
	}
	if !req.Agree {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Centang persetujuan isi dokumen terlebih dahulu"})
		return
	}
	if err := validateSignatureImage(req.Signature); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	ua := c.Request.UserAgent()
	if len(ua) > 255 {
		ua = ua[:255]
	}
	now := time.Now()
	// Syarat status di WHERE mencegah dua kiriman bersamaan sama-sama tersimpan.
	res := config.DB.Model(&models.SignatureRequest{}).
		Where("id = ? AND status = ?", r.ID, models.SignaturePending).
		Updates(map[string]interface{}{
			"status": models.SignatureSigned, "signer_name": name, "signer_signature": req.Signature,
			"signed_at": now, "signer_ip": c.ClientIP(), "signer_user_agent": ua,
		})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan tanda tangan, coba lagi"})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusConflict, gin.H{"error": "Dokumen ini sudah ditandatangani"})
		return
	}
	r.Status, r.SignerName, r.SignerSignature, r.SignedAt = models.SignatureSigned, name, req.Signature, &now

	label := docLabels[r.DocType]
	title := projectTitle(r.ProjectID)
	recipients := recipientsExcept(0, r.CreatedByID, r.IssuerID)
	notifyProject(recipients, 0, models.NotifDocumentSigned, name+" menandatangani "+label, title, r.ProjectID)
	// Riwayat aktivitas wajib punya pelaku anggota: dicatat atas nama pembuat link.
	if r.CreatedByID != nil {
		utils.LogActivity(*r.CreatedByID, "Klien menandatangani "+label, title+" · "+name)
	}

	c.JSON(http.StatusOK, gin.H{"message": "Terima kasih, dokumen sudah ditandatangani", "data": publicSignatureJSON(r)})
}
