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
- **Tugas Tim**: penanggung jawab, tenggat, status `Belum → Dikerjakan → Perlu dicek → Selesai`. Status "Selesai" dikonfirmasi oleh pemberi tugas atau Admin. Setiap tugas punya panel detail dengan **komentar**; tugas yang dikembalikan bisa disertai alasan.
- **Notifikasi** (ikon lonceng): tugas baru, siap dicek, diterima, dikembalikan, komentar baru, tenggat besok, terlambat, serta dokumen yang perlu/sudah ditandatangani. Diperbarui otomatis tiap menit.
- **Rekap tim** (Admin, di menu Tugas Tim): per anggota — tugas aktif, perlu dicek, selesai, persentase tepat waktu, dan yang terlambat.
- **Kalender konten**: tampilan kalender bulanan (seret untuk menggeser jadwal tayang), papan per tahap, dan daftar. Alur: Ide → (Founder setuju) Produksi ⇄ Review → Terjadwal → Published; ide yang ditolak bisa diperbaiki lalu diajukan ulang. Setiap konten punya brief, link desain, caption siap salin, format, dan PIC. Pihak terkait diberi notifikasi di setiap tahap, dan setiap konten punya kolom diskusi (alasan tolak/revisi ikut tercatat di sana). Pengingat otomatis: H-1 jadwal tayang bila konten belum siap atau perlu diunggah, dan saat lewat jadwal tapi belum Published.
- **Tanda tangan dokumen**: dari menu SPK/BAST, klik "Minta tanda tangan klien" untuk membuat link (berlaku 7 hari, sekali pakai) yang bisa disalin atau dikirim lewat WhatsApp. Klien membuka link di HP tanpa login, membaca dokumen, mengetik nama, menyetujui, lalu tanda tangan. Isi dokumen dikunci saat link dibuat; waktu, nama, IP, dan perangkat penanda tangan tercatat. Status dan dokumen bertanda tangan bisa dilihat/dicetak di "Tanda tangan dokumen" pada panel proyek.
- **Tanda tangan saya** (Pengaturan → Tanda tangan): gambar atau unggah foto sekali, lalu otomatis terpasang di SPK/BAST/Quotation yang Anda terbitkan sendiri. Bila Admin membuat dokumen atas nama Founder atau PJ, slot tanda tangan Jalcode menunggu sampai yang bersangkutan menekan "Tanda tangani".
- **Kas & Laba** (menu Keuangan, Admin/Founder): rekening (bank, e-wallet, tunai) dengan saldo awal, catatan uang masuk/keluar/pindah saldo beserta foto bukti, dan ringkasan bulanan: total saldo, saldo aman setelah komisi tim, untung (pendapatan − biaya usaha; setoran modal dan ambil pribadi dipisah), piutang klien, serta untung per proyek. Pembayaran invoice dicatat dari Data Tagihan (boleh dicicil; status Lunas otomatis), dan komisi bagi hasil dibayar dari tab Komisi tim sehingga langsung tercatat sebagai pengeluaran.
- **Klien & kredensial** (kredensial terenkripsi), **Rapat** beserta action item, **Mentee**, **Pricelist**, **Invoice** dan bagi hasil.
- Command palette (`Ctrl+K`), dark mode, tampilan kartu di HP.

## Hak akses

| Role        | Akses                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------- |
| **Founder** | Semua akses. Khusus Founder: hapus proyek/klien/invoice/anggota, simpan bagi hasil (profit sharing), ubah profil agensi, kelola akun Admin & Founder serta memberi role Admin/Founder, menyetujui ide konten, kelola rekening & saldo awal, ubah/hapus transaksi kas, batalkan pembayaran komisi. |
| **Admin**   | Operasional penuh: kelola proyek, tugas, konten, klien, kredensial, rapat, mentee, pricelist, invoice, riwayat aktivitas, akun anggota biasa, serta mencatat transaksi kas dan pembayaran komisi. Bagi hasil & profil agensi hanya bisa dilihat. Boleh mengedit akunnya sendiri, tapi tidak mengubah role-nya. |
| **Member**  | Lihat semua proyek dan pricelist. Ubah status, tugas, lampiran, dan requirement hanya di proyek tempat ia ditugaskan. Konten: ajukan ide, edit konten miliknya (pembuat/PIC), ajukan review, dan ajukan ulang ide yang ditolak. Rapat: centang action item miliknya. Mentee: hanya bimbingannya. Tidak ada akses keuangan. |

Keamanan tambahan:

- File lampiran hanya bisa dibuka lewat link sementara (24–48 jam) yang diberikan aplikasi kepada pengguna yang login. Link yang bocor berhenti berlaku sendiri.
- Menghapus anggota, mengganti password, atau mengubah role langsung berlaku: sesi lama orang itu ditolak di request berikutnya.
- Aksi sensitif (akun & role, reset password, klien, profil agensi, buka brankas kredensial, hapus tagihan, bagi hasil) tercatat di **Riwayat Tim**.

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
4. Cek kesehatan ke `/api/health`. Jika gagal, 50 baris log terakhir ditampilkan.

Secrets GitHub yang dibutuhkan: `VPS_HOST`, `VPS_USERNAME`, `VPS_SSH_KEY`.

Container di VPS:

| Container            | Isi                                                                     |
| -------------------- | ----------------------------------------------------------------------- |
| `jalcode-api-server` | API Go (port 8080), dari `backend/docker-compose.yml`                    |
| `jalcode-redis-server` | Redis untuk cache dashboard, hanya terbuka di `127.0.0.1`             |
| `jalcode-postgres`   | PostgreSQL, dijalankan di folder `~/jalcode-workspace/backend` dan tidak didefinisikan di `docker-compose.yml` repo |

Catatan produksi:

- `.env` di VPS sebaiknya berisi `TZ=Asia/Jakarta` (atau zona waktu tim) agar pengingat tenggat tepat waktu.
- `.env` di VPS wajib berisi `APP_ENV=production`, `JWT_SECRET` dan `JWT_REFRESH_SECRET` yang berbeda dan tidak kosong (jika tidak, backend menolak start), serta `ENCRYPTION_KEY` tepat 32 karakter (`openssl rand -hex 16`). Jika salah satu tidak valid, backend menolak start.
- **Jangan ganti `ENCRYPTION_KEY`** setelah ada data, karena kredensial klien yang sudah tersimpan tidak akan bisa dibuka. Pengecualian: kredensial lama yang dibuat dengan kunci bawaan versi sebelumnya otomatis dienkripsi ulang dengan kunci dari `.env` saat backend start.
- Folder `backend/uploads` di-mount ke container. Ikutkan dalam backup bersama database.

### Backup dan restore

Script ada di `backend/scripts/` dan ikut ter-deploy ke VPS.

**Backup** (database + folder `uploads`), hasilnya di `~/backups/jalcode/`:

```bash
bash ~/jalcode-workspace/backend/scripts/backup.sh
```

**Backup otomatis** berjalan lewat workflow [`.github/workflows/backup.yml`](.github/workflows/backup.yml) setiap hari jam 02:00 WIB (bisa juga dijalankan manual dari tab **Actions → Backup Database → Run workflow**). Workflow memakai secret SSH yang sama dengan deploy, lalu menjalankan `backup.sh` di VPS. Jika backup gagal, GitHub mengirim email "workflow run failed", jadi backup yang berhenti diam-diam langsung ketahuan.

Salinan di luar VPS selalu **terenkripsi** (AES-256, openssl) dengan secret repo `BACKUP_PASSPHRASE` (**Settings → Secrets and variables → Actions → Secrets**). Isi dengan passphrase panjang dan acak, lalu simpan juga di password manager: tanpa passphrase ini backup di luar VPS tidak bisa dibuka. Passphrase dikirim ke VPS lewat stdin dan tidak disimpan di VPS. Dengan secret ini:

- **GitHub:** dump database terbaru disimpan sebagai artifact workflow selama 14 hari.
- **Google Drive** (jika variable repo `BACKUP_RCLONE_REMOTE` diisi, lihat di bawah): database dan uploads dienkripsi di VPS lalu dikirim ke folder Drive; file lebih tua dari 14 hari dihapus.

Tanpa `BACKUP_PASSPHRASE`, backup hanya tersimpan di VPS dan workflow menampilkan peringatan. Jika `BACKUP_RCLONE_REMOTE` diisi tetapi passphrase kosong, backup ditandai gagal dan tidak ada yang dikirim tanpa enkripsi.

**Menyambungkan Google Drive** (sekali saja):

1. Pastikan folder tujuan di Drive aksesnya **Dibatasi** (bukan "Siapa saja yang memiliki link"). Catat ID folder dari URL-nya (`drive.google.com/drive/folders/<ID>`).
2. Di VPS, pasang rclone: `curl https://rclone.org/install.sh | sudo bash`.
3. Di VPS, jalankan `rclone config` lalu pilih: `n` (remote baru) → nama `gdrive` → storage `drive` → `client_id` dan `client_secret` kosongkan → scope `1` (akses penuh, agar folder yang dibuat manual bisa dipakai) → `root_folder_id` isi ID folder tadi → `service_account_file` kosongkan → advanced config `n` → auto config `n`. rclone menampilkan perintah `rclone authorize "drive" "..."`: jalankan di laptop yang punya browser (pasang rclone di laptop dulu), login dengan akun Google pemilik folder, lalu tempel token yang dihasilkan ke VPS → shared drive `n` → `y`.
4. Uji di VPS: `rclone touch gdrive:tes.txt`, pastikan `tes.txt` muncul di folder Drive, lalu `rclone deletefile gdrive:tes.txt`.
5. Di GitHub, tambahkan variable repo `BACKUP_RCLONE_REMOTE` = `gdrive:` (**Settings → Secrets and variables → Actions → Variables**).
6. Jalankan **Actions → Backup Database → Run workflow** dan pastikan file `db_*.dump.enc` dan `uploads_*.tar.gz.enc` muncul di Drive.

Membuka salinan terenkripsi (dari folder Drive, atau artifact `jalcode-db-<nomor>` di halaman run workflow yang sudah diekstrak):

```bash
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in db_<tanggal>.dump.enc -out db_<tanggal>.dump
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in uploads_<tanggal>.tar.gz.enc -out uploads_<tanggal>.tar.gz
# passphrase diminta; hasilnya bisa dipakai dengan restore.sh di bawah
```

Catatan: GitHub menonaktifkan workflow terjadwal jika repo tidak ada aktivitas selama 60 hari. Jika sebelumnya sudah memasang cron di VPS, cron itu boleh tetap ada (backup tidak berjalan bersamaan karena dikunci `flock`) atau dihapus. Alternatif tanpa GitHub Actions: jalankan `crontab -e` di VPS lalu tambahkan

```cron
0 2 * * * bash $HOME/jalcode-workspace/backend/scripts/backup.sh >> $HOME/backups/jalcode/backup.log 2>&1
```

Pengaturan opsional (tulis di depan perintah pada baris cron, mis. `RETENTION_DAYS=30 bash ...`):

| Variabel          | Fungsi                                                             | Default              |
| ----------------- | ------------------------------------------------------------------ | -------------------- |
| `BACKUP_DIR`      | Folder tujuan                                                      | `~/backups/jalcode`  |
| `RETENTION_DAYS`  | Backup lebih tua dari N hari dihapus                               | `14`                 |
| `RCLONE_REMOTE`   | Salin juga ke luar VPS lewat [rclone](https://rclone.org), mis. `gdrive:`. Wajib bersama `BACKUP_PASSPHRASE` (file dienkripsi sebelum dikirim) | kosong |
| `HEALTHCHECK_URL` | Di-ping saat backup sukses / gagal (mis. healthchecks.io), agar ada notifikasi jika backup berhenti | kosong |

User dan nama database diambil dari environment container `jalcode-postgres`, jadi tidak ada password di script.

**Restore** (menimpa database sekarang; API dihentikan sebentar selama proses):

```bash
bash ~/jalcode-workspace/backend/scripts/restore.sh ~/backups/jalcode/db_<tanggal>.dump [~/backups/jalcode/uploads_<tanggal>.tar.gz]
```

Simpan juga isi `backend/.env` (terutama `ENCRYPTION_KEY`) di password manager. Tanpa kunci itu, kredensial klien di backup tidak bisa dibuka.

### Pemantauan uptime

`GET /api/health` mengembalikan `200` jika API dan database sehat, `503` jika database tidak bisa dihubungi. Daftarkan URL `https://<domain-api>/api/health` di layanan pemantau gratis seperti UptimeRobot (cek tiap 5 menit, notifikasi email/Telegram).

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
