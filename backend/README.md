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

1. `POST /api/auth/login` mengembalikan **access token** (60 menit) dan **refresh token** (7 hari).
2. Kirim access token di header `Authorization: Bearer <token>`.
3. Saat access token kedaluwarsa, panggil `POST /api/auth/refresh`.
4. Mengganti password atau role menaikkan `token_version`, sehingga semua refresh token lama otomatis tidak berlaku.

Login dibatasi (rate-limit) per IP. Akun baru hanya bisa dibuat oleh Founder lewat `POST /api/auth/register`.

## Endpoint

Admin = Founder atau Admin. "Login" = semua user yang sudah login, dengan aturan tambahan per data di `controllers/access.go`.

| Modul    | Endpoint                                                                                          | Akses                                    |
| -------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Auth     | `POST /api/auth/login`, `POST /api/auth/refresh`                                                  | Publik                                   |
|          | `PUT /api/auth/update-password`                                                                   | Login                                    |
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
|          | `PATCH /api/contents/:id/status`                                                                  | Admin                                    |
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
| Aktivitas| `GET /api/activities/`                                                                            | Admin                                    |
| Agensi   | `GET /api/agency/`                                                                                | Login                                    |
|          | `PUT /api/agency/`                                                                                | Founder                                  |

Detail request dan response ada di Swagger.

## Catatan pengembangan

- **Migrasi** berjalan otomatis saat start (`AutoMigrate` di `main.go`). Perubahan data yang perlu SQL manual ditaruh tepat setelahnya dan harus aman dijalankan berulang kali.
- **Cache dashboard** disimpan di Redis dengan key `dashboard_utama_data`. Cache dihapus otomatis oleh hook `AfterSave`/`AfterDelete` di model. Model baru yang tampil di dashboard perlu hook yang sama.
- **Notifikasi** dibuat lewat `notifyTask` (`controllers/notification_controller.go`); pelaku tidak pernah diberi notifikasi atas aksinya sendiri. Pengingat tenggat berjalan tiap jam di background (`StartTaskReminders`) dan memakai zona waktu dari env `TZ`.
- **Update dengan relasi ter-preload**: jangan `DB.Model(&obj).Updates(...)` jika `obj` memuat relasi belongs-to (mis. `Assignee`), karena GORM ikut menyimpan relasi lama dan menimpa foreign key. Pakai `DB.Model(&models.X{ID: obj.ID})`.
- **ID dari URL** harus di-parse ke angka (`strconv.ParseUint`) sebelum dipakai di query GORM.
- **Swagger**: setelah mengubah anotasi, jalankan `swag init` lalu commit folder `docs/`.
- Sebelum commit: `gofmt -l .` harus kosong, lalu `go vet ./...` dan `go test ./...`.
