#!/usr/bin/env bash
# Backup database PostgreSQL (container jalcode-postgres) dan folder uploads.
#
# Pemakaian (di VPS):
#   bash ~/jalcode-workspace/backend/scripts/backup.sh
#
# Dijalankan otomatis lewat cron, contoh setiap hari jam 02:00:
#   0 2 * * * bash $HOME/jalcode-workspace/backend/scripts/backup.sh >> $HOME/backups/jalcode/backup.log 2>&1
#
# Pengaturan lewat environment (semua opsional):
#   BACKUP_DIR        folder tujuan                       (default: ~/backups/jalcode)
#   RETENTION_DAYS    hapus backup lebih tua dari N hari  (default: 14)
#   PG_CONTAINER      nama container PostgreSQL           (default: jalcode-postgres)
#   RCLONE_REMOTE     salin juga ke luar VPS lewat rclone, mis. "gdrive:" (Google Drive)
#   BACKUP_PASSPHRASE wajib bila RCLONE_REMOTE diisi: file dienkripsi (AES-256, openssl)
#                     sebelum dikirim, jadi isi backup tidak pernah tersimpan terbuka di luar VPS
#   HEALTHCHECK_URL   URL yang di-ping saat sukses (mis. healthchecks.io), /fail saat gagal
#
# User dan nama database diambil dari environment container itu sendiri
# (POSTGRES_USER / POSTGRES_DB), jadi password tidak perlu ditulis di sini.

set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(dirname "$SCRIPT_DIR")"

BACKUP_DIR="${BACKUP_DIR:-$HOME/backups/jalcode}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
PG_CONTAINER="${PG_CONTAINER:-jalcode-postgres}"
UPLOADS_DIR="${UPLOADS_DIR:-$BACKEND_DIR/uploads}"
STAMP="$(date +%Y-%m-%d_%H%M)"

log() { echo "[$(date '+%F %T')] $*"; }

ping_healthcheck() {
  [ -n "${HEALTHCHECK_URL:-}" ] || return 0
  curl -fsS -m 10 --retry 3 "${HEALTHCHECK_URL}$1" >/dev/null || true
}

on_error() {
  log "❌ Backup GAGAL (baris $1)."
  rm -f "$BACKUP_DIR"/*.partial
  ping_healthcheck "/fail"
}
trap 'on_error $LINENO' ERR

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

# Cegah dua backup berjalan bersamaan.
if command -v flock > /dev/null; then
  exec 9>"$BACKUP_DIR/.lock"
  if ! flock -n 9; then
    log "⏭️  Backup lain masih berjalan, dilewati."
    exit 0
  fi
fi

ping_healthcheck "/start"
log "🚀 Mulai backup ($STAMP)"

# 1. Database (format custom pg_dump: terkompresi dan bisa di-restore sebagian).
DB_FILE="$BACKUP_DIR/db_$STAMP.dump"
docker exec "$PG_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "${POSTGRES_DB:-$POSTGRES_USER}" -Fc --no-owner' > "$DB_FILE.partial"

# Pastikan file dump valid sebelum dianggap berhasil.
docker exec -i "$PG_CONTAINER" pg_restore --list < "$DB_FILE.partial" > /dev/null
mv "$DB_FILE.partial" "$DB_FILE"
log "✅ Database: $(basename "$DB_FILE") ($(du -h "$DB_FILE" | cut -f1))"

# 2. File upload (lampiran proyek, logo, dll).
if [ -d "$UPLOADS_DIR" ]; then
  UP_FILE="$BACKUP_DIR/uploads_$STAMP.tar.gz"
  tar -czf "$UP_FILE.partial" -C "$(dirname "$UPLOADS_DIR")" "$(basename "$UPLOADS_DIR")"
  mv "$UP_FILE.partial" "$UP_FILE"
  log "✅ Uploads: $(basename "$UP_FILE") ($(du -h "$UP_FILE" | cut -f1))"
else
  log "⚠️  Folder uploads tidak ditemukan di $UPLOADS_DIR, dilewati."
fi

chmod 600 "$BACKUP_DIR"/db_* "$BACKUP_DIR"/uploads_* 2>/dev/null || true

# 3. Hapus backup lama.
deleted=$(find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'db_*.dump' -o -name 'uploads_*.tar.gz' \) -mtime +"$RETENTION_DAYS" -print -delete | wc -l)
if [ "$deleted" -gt 0 ]; then log "🧹 $deleted backup lebih tua dari $RETENTION_DAYS hari dihapus."; fi

# 4. Salin ke luar VPS (opsional), selalu dalam bentuk terenkripsi.
if [ -n "${RCLONE_REMOTE:-}" ]; then
  if [ -z "${BACKUP_PASSPHRASE:-}" ]; then
    log "❌ RCLONE_REMOTE diisi tapi BACKUP_PASSPHRASE kosong: backup tidak dikirim keluar VPS tanpa enkripsi."
    false
  fi
  command -v rclone > /dev/null || { log "❌ rclone belum terpasang di VPS."; false; }
  STAGE="$(mktemp -d)"
  trap 'rm -rf "$STAGE"' EXIT
  for f in "$DB_FILE" "${UP_FILE:-}"; do
    [ -n "$f" ] && [ -f "$f" ] || continue
    BACKUP_PASSPHRASE="$BACKUP_PASSPHRASE" openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
      -pass env:BACKUP_PASSPHRASE -in "$f" -out "$STAGE/$(basename "$f").enc"
  done
  rclone copy "$STAGE" "$RCLONE_REMOTE"
  rclone delete "$RCLONE_REMOTE" --min-age "${RETENTION_DAYS}d" \
    --include 'db_*.dump.enc' --include 'uploads_*.tar.gz.enc' --include 'db_*.dump' --include 'uploads_*.tar.gz'
  log "☁️  Disalin (terenkripsi) ke $RCLONE_REMOTE"
fi

ping_healthcheck ""
log "🎉 Backup selesai."
