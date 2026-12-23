# Jalcode API (backend)

REST API untuk Jalcode Workspace, dibangun dengan Go, Gin, GORM, PostgreSQL, Redis, dan JWT.

Panduan lengkap (setup lokal, deploy, hak akses) ada di [README utama](../README.md).

## Menjalankan

```bash
cp .env.example .env   # isi nilainya
go run main.go         # atau: air
```

- API: `http://localhost:8080`
- Swagger: `http://localhost:8080/api/docs/index.html`
- Health check: `http://localhost:8080/api/health`

## Autentikasi

1. `POST /api/auth/login` mengembalikan **access token** (15 menit) dan **refresh token** (7 hari).
2. Kirim access token di header `Authorization: Bearer <token>`.
3. Saat access token kedaluwarsa, panggil `POST /api/auth/refresh`.
4. Setiap login membuat satu sesi (klaim `sid`) yang diwariskan saat refresh. `POST /api/auth/logout` (body: `refresh_token`) mencabut sesi itu di Redis (`auth:revoked:<sid>`, 7 hari): access token dan refresh token perangkat tersebut langsung ditolak, sedangkan perangkat lain tetap login. `POST /api/auth/logout-all` mengakhiri semua sesi akun. Jika Redis tidak tersedia, logout mengakhiri semua sesi akun agar token tetap tidak bisa dipakai.
5. Mengganti password atau role menaikkan `token_version`. Setiap request mengecek versi ini (dan apakah akunnya masih ada), sehingga token lama, akun yang dihapus, dan perubahan role **langsung** berlaku. Role selalu dibaca dari database, bukan dari token. Status akun di-cache di Redis 5 menit (`auth:user:<id>`) dan dihapus otomatis setiap akun berubah.

Login dibatasi (rate-limit) per IP. Akun baru hanya bisa dibuat oleh Founder lewat `POST /api/auth/register`.

## Endpoint

Admin = Founder atau Admin. "Login" = semua user yang sudah login, dengan aturan tambahan per data di `controllers/access.go`.

| Modul    | Endpoint                                                                                          | Akses                                    |
| -------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Auth     | `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`                         | Publik                                   |
|          | `PUT /api/auth/update-password`, `POST /api/auth/logout-all`                                      | Login                                    |
|          | `POST /api/auth/register`                                                                         | Founder                                  |
| Dashboard| `GET /api/dashboard-utama`                                                                        | Login (isi menyesuaikan role)            |
| Proyek   | `GET /api/projects/`, `GET /api/projects/:id`                                                     | Login                                    |
|          | `PUT /api/projects/:id`, `POST /api/projects/:id/attachments`, `GET/POST /api/projects/:id/requirement`, `DELETE /api/attachments/:id` | Admin atau anggota proyek |
|          | `POST /api/projects/`                                                                             | Admin                                    |
|          | `DELETE /api/projects/:id`                                                                        | Founder                                  |
| Tugas    | `GET /api/tasks/`, `POST /api/tasks/`, `PUT /api/tasks/:id`, `PATCH /api/tasks/:id/status`, `DELETE /api/tasks/:id` | Login; ubah/hapus oleh Admin atau pembuat; "Selesai" dikonfirmasi Admin atau pembuat |
|          | `GET /api/tasks/:id/comments`                                                                     | Login                                    |
|          | `POST /api/tasks/:id/comments`                                                                    | Admin, pemberi tugas, penanggung jawab, tim proyek |
|          | `DELETE /api/tasks/:id/comments/:commentId`                                                       | Penulis komentar atau Admin              |
| Notifikasi | `GET /api/notifications/`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all` | Login (hanya milik sendiri)            |
| Tim      | `GET /api/teams/`                                                                                 | Login                                    |
|          | `POST`, `PUT /:id`, `PUT /:id/reset-password`                                                      | Admin untuk anggota biasa; akun & role Admin/Founder hanya Founder |
|          | `DELETE /api/teams/:id`                                                                           | Founder                                  |
| Klien    | `GET /api/clients/`                                                                               | Login                                    |
|          | `POST`, `PUT /:id`, kredensial (`/api/clients/:client_id/credentials`, `DELETE /api/credentials/:id`) | Admin               |
|          | `DELETE /api/clients/:id`                                                                         | Founder                                  |
| Konten   | `GET`, `POST`, `PUT /:id`, `DELETE /:id` di `/api/contents`                                       | Login (Member hanya miliknya)            |
|          | `GET`, `POST /api/contents/:id/comments`, `DELETE /api/contents/:id/comments/:commentId` | Login (hapus: penulis atau Admin) |
|          | `PATCH /api/contents/:id/status`: setujui/tolak ide (Founder), ajukan review/tarik kembali & ajukan ulang ide yang ditolak (PIC/pembuat), pindah tahap lain (Admin) | Lihat kolom kiri |
| Tanda tangan | `GET`, `PUT`, `DELETE /api/me/signature` (tanda tangan tersimpan, PNG)                         | Login (hanya milik sendiri)              |
|          | `GET /api/projects/:id/signature-requests`                                                        | Login (Member hanya dokumen atas namanya; token link hanya untuk Admin) |
|          | `POST /api/projects/:id/signature-requests`, `POST /api/signature-requests/:id/cancel`            | Admin                                    |
|          | `POST /api/signature-requests/:id/issuer-sign`                                                    | Penanda tangan Jalcode dokumen itu       |
|          | `GET`, `POST /api/public/sign/:token` (klien membuka & menandatangani; 60 request/menit per IP)    | Publik (token link, sekali pakai, 7 hari)|
| Rapat    | `GET /api/meetings/`, `PATCH /api/meetings/actions/:action_id/status`                             | Login (Member hanya action item miliknya)|
|          | `POST`, `PUT /:id`, `DELETE /:id`                                                                 | Admin                                    |
| Mentee   | `GET /api/mentees/`                                                                               | Login (Member hanya bimbingannya)        |
|          | `POST`, `PUT /:id`, `DELETE /:id`                                                                 | Admin                                    |
| Pricelist| `GET /api/pricelists/`                                                                            | Login                                    |
|          | `POST`, `PUT /:id`, `DELETE /:id`                                                                 | Admin                                    |
| Kategori | `GET /api/categories/`                                                                            | Login                                    |
|          | `POST`, `DELETE /:id`                                                                             | Admin                                    |
| Invoice  | `GET`, `POST`, `PUT /:id`, `GET /:id/profit` di `/api/invoices`                                    | Admin                                    |
|          | `DELETE /api/invoices/:id`, `POST /api/invoices/:id/profit`                                        | Founder                                  |
| Keuangan | `GET /api/finance/summary?month=YYYY-MM`, `/meta`, `/accounts`, `/transactions` (filter `from`, `to`, `type`, `account_id`, `category`, `project_id`, `invoice_id`), `/projects`, `/commissions?status=` | Admin |
|          | `POST /api/finance/transactions`, `POST /transactions/:id/receipt`, `POST /commissions/:id/pay`     | Admin                                    |
|          | `PUT`/`DELETE /api/finance/transactions/:id`, `DELETE /transactions/:id/receipt`, `POST`/`PUT`/`DELETE /accounts`, `POST /commissions/:id/unpay` | Founder |
| Aktivitas| `GET /api/activities/`                                                                            | Admin                                    |
| Agensi   | `GET /api/agency/`                                                                                | Login                                    |
|          | `PUT /api/agency/`                                                                                | Founder                                  |

Detail request dan response ada di Swagger.

## Catatan pengembangan

- **Migrasi** berjalan otomatis saat start (`AutoMigrate` di `main.go`). Perubahan data yang perlu SQL manual ditaruh tepat setelahnya dan harus aman dijalankan berulang kali.
- **Cache dashboard** disimpan di Redis dengan key `dashboard_utama_data`. Cache dihapus otomatis oleh hook `AfterSave`/`AfterDelete` di model. Model baru yang tampil di dashboard perlu hook yang sama.
- **Notifikasi** dibuat lewat `notifyTask` (`controllers/notification_controller.go`); pelaku tidak pernah diberi notifikasi atas aksinya sendiri. Notifikasi konten lewat `notifyContent` (`controllers/content_notify.go`). Pengingat tenggat tugas dan jadwal tayang konten (`RunContentReminders`) berjalan tiap jam di background (`StartTaskReminders`), masing-masing sekali per jadwal, dan memakai zona waktu dari env `TZ`.
- **Update dengan relasi ter-preload**: jangan `DB.Model(&obj).Updates(...)` jika `obj` memuat relasi belongs-to (mis. `Assignee`), karena GORM ikut menyimpan relasi lama dan menimpa foreign key. Pakai `DB.Model(&models.X{ID: obj.ID})`.
- **ID dari URL** harus di-parse ke angka (`strconv.ParseUint`) sebelum dipakai di query GORM.
- **File lampiran** (`/uploads/...`) tidak disajikan terbuka. Database menyimpan URL polos; saat dibaca, hook `Attachment.AfterFind` menambahkan tanda tangan `?exp=&sig=` (berlaku 24–48 jam, `filesign`). Link tanpa tanda tangan atau yang kedaluwarsa ditolak 403. Menghapus lampiran juga menghapus file fisiknya.
- **Riwayat aktivitas**: aksi sensitif (akun & role, reset password, klien, profil agensi, buka brankas kredensial, hapus tagihan, bagi hasil) dicatat lewat `utils.LogActivity`. Tambahkan untuk aksi sensitif baru.
- **Swagger**: setelah mengubah anotasi, jalankan `swag init` lalu commit folder `docs/`.
- Sebelum commit: `gofmt -l .` harus kosong, lalu `go vet ./...` dan `go test ./...`.
