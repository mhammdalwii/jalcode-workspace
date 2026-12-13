# Jalcode Workspace

Aplikasi internal agensi **Jalcode** untuk mengelola proyek klien, tugas tim, konten, rapat, mentee, pricelist, dan invoice dalam satu dashboard.

Versi saat ini: **v2** (tag `v2.0.0`).

| Bagian   | Teknologi                                                         | Folder      |
| -------- | ----------------------------------------------------------------- | ----------- |
| Backend  | Go, Gin, GORM, PostgreSQL, Redis, JWT, Swagger (swag)             | `backend/`  |
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, SWR   | `frontend/` |

---

## Fitur utama

- **Ringkasan**: statistik proyek, kartu "Tugas perlu perhatian" (perlu dicek dan terlambat).
- **Proyek**: daftar proyek, panel detail, lampiran, requirement, tim yang ditugaskan.
- **Tugas Tim**: penanggung jawab, tenggat, status `Belum → Dikerjakan → Perlu dicek → Selesai`. Status "Selesai" dikonfirmasi oleh pemberi tugas atau Admin.
- **Konten**: tabel dan papan kanban (Ide → Disetujui → dst).
- **Klien & kredensial** (kredensial terenkripsi), **Rapat** beserta action item, **Mentee**, **Pricelist**, **Invoice** dan bagi hasil.
- Command palette (`Ctrl+K`), dark mode, tampilan kartu di HP.

## Hak akses

| Role        | Akses                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| **Founder** | Semua akses, termasuk mendaftarkan akun baru dan mengubah role ke Founder.                             |
| **Admin**   | Kelola semua data, termasuk keuangan dan riwayat aktivitas. Tidak bisa menyentuh akun Founder.          |
| **Member**  | Lihat semua proyek dan pricelist. Ubah status, tugas, lampiran, dan requirement hanya di proyek tempat ia ditugaskan. Konten: buat ide dan edit miliknya sendiri. Rapat: centang action item miliknya. Mentee: hanya bimbingannya. Tidak ada akses keuangan. |

Aturan dicek di **backend** (`backend/middleware/role_middleware.go`, `backend/controllers/access.go`). Frontend hanya menyembunyikan tombol.

---

## Menjalankan secara lokal

### Kebutuhan

- Go sesuai `backend/go.mod`
- Node.js 20+ dan npm
- PostgreSQL dan Redis (bisa lewat Docker, lihat di bawah)

### 1. Database dan Redis

Cara paling cepat dengan Docker:

```bash
docker run -d --name jalcode-postgres-dev -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=jalcode_api -p 5432:5432 postgres:16-alpine
docker run -d --name jalcode-redis-dev -p 6379:6379 redis:alpine
```

### 2. Backend

```bash
cd backend
cp .env.example .env      # isi nilainya, minimal DB_*, JWT_SECRET, JWT_REFRESH_SECRET, ENCRYPTION_KEY
go run main.go            # atau `air` untuk auto-reload
```

- API berjalan di `http://localhost:8080`, dokumentasi Swagger di `http://localhost:8080/api/docs/index.html`.
- Tabel dibuat dan dimigrasi otomatis saat start (GORM AutoMigrate).
- Saat database masih kosong, akun Founder pertama dibuat otomatis. Password-nya diambil dari `ADMIN_INITIAL_PASSWORD`. Kalau kosong, password acak dicetak sekali di log. Segera ganti setelah login.

Penjelasan setiap variabel ada di [`backend/.env.example`](backend/.env.example).

### 3. Frontend

```bash
cd frontend
npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:8080" > .env.local
npm run dev
```

Buka `http://localhost:3000`.

### Pengecekan sebelum commit

Pengecekan yang sama dijalankan otomatis oleh GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) di setiap Pull Request.

```bash
# backend
cd backend && gofmt -l . && go vet ./... && go test ./...

# frontend
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

`gofmt -l .` harus tidak mengeluarkan apa-apa.

---

## Deploy

### Backend (VPS, otomatis)

Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) berjalan setiap ada push ke `main` yang mengubah `backend/**`, atau bisa dijalankan manual dari tab **Actions**. Langkahnya:

1. SSH ke VPS lalu `cd ~/jalcode-workspace`.
2. `git reset --hard origin/main`. File yang tidak dilacak git (`backend/.env` dan file override lokal) tetap aman.
3. `docker compose up -d --build` di folder `backend/`.
4. Cek kesehatan ke `/api/docs/index.html`. Jika gagal, 50 baris log terakhir ditampilkan.

Secrets GitHub yang dibutuhkan: `VPS_HOST`, `VPS_USERNAME`, `VPS_SSH_KEY`.

Container di VPS:

| Container            | Isi                                                                     |
| -------------------- | ----------------------------------------------------------------------- |
| `jalcode-api-server` | API Go (port 8080), dari `backend/docker-compose.yml`                    |
| `jalcode-redis-server` | Redis untuk cache dashboard, hanya terbuka di `127.0.0.1`             |
| `jalcode-postgres`   | PostgreSQL, dijalankan di folder `~/jalcode-workspace/backend` dan tidak didefinisikan di `docker-compose.yml` repo |

Catatan produksi:

- `.env` di VPS wajib berisi `APP_ENV=production`, `JWT_SECRET` dan `JWT_REFRESH_SECRET` yang berbeda dan tidak kosong (jika tidak, backend menolak start), serta `ENCRYPTION_KEY` tepat 32 karakter (`openssl rand -hex 16`). Jika salah satu tidak valid, backend menolak start.
- **Jangan ganti `ENCRYPTION_KEY`** setelah ada data, karena kredensial klien yang sudah tersimpan tidak akan bisa dibuka. Pengecualian: kredensial lama yang dibuat dengan kunci bawaan versi sebelumnya otomatis dienkripsi ulang dengan kunci dari `.env` saat backend start.
- Folder `backend/uploads` di-mount ke container. Ikutkan dalam backup bersama database.

Backup database secara manual:

```bash
docker exec jalcode-postgres pg_dump -U <user_db> <nama_db> | gzip > backup-$(date +%F).sql.gz
```

### Frontend

Frontend di-deploy terpisah dari backend. Set `NEXT_PUBLIC_API_URL` ke alamat API produksi saat build. Domain frontend harus terdaftar di `AllowOrigins` CORS di `backend/main.go`.

---

## Struktur folder

```
backend/
  config/        koneksi PostgreSQL dan Redis
  models/        skema tabel GORM (+ hook invalidasi cache)
  dto/           bentuk request/response JSON
  controllers/   logika endpoint, termasuk aturan akses (access.go)
  routes/        daftar endpoint per modul
  middleware/    auth JWT, role, rate-limit login, header keamanan, gzip
  utils/         JWT, password, enkripsi, log aktivitas
  docs/          Swagger hasil generate (jangan diedit manual)
frontend/src/
  app/           halaman (login, dashboard/[[...slug]])
  components/    ui/, tables/, dashboard/, pdf/
  utils/, types/, validations/
  proxy.ts       guard login (pengganti middleware.ts di Next.js 16)
```

Setelah mengubah anotasi Swagger di controller, regenerasi dokumentasi:

```bash
cd backend && swag init
```

## Alur kerja Git

1. Buat branch dari `main` (misalnya `fix/...`, `feat/...`, `chore/...`).
2. Jalankan pengecekan di atas, lalu buka Pull Request ke `main`.
3. Setelah merge, backend otomatis ter-deploy ke VPS.
