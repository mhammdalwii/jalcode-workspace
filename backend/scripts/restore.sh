#!/usr/bin/env bash
# Memulihkan database (dan opsional folder uploads) dari file hasil backup.sh.
#
# Pemakaian (di VPS):
#   bash ~/jalcode-workspace/backend/scripts/restore.sh <file db_*.dump> [file uploads_*.tar.gz]
#
# PERINGATAN: isi database sekarang akan DITIMPA dengan isi backup.
# Selama restore, API (jalcode-api-server) dihentikan sebentar agar tidak ada data
# yang ditulis di tengah proses.

set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(dirname "$SCRIPT_DIR")"
PG_CONTAINER="${PG_CONTAINER:-jalcode-postgres}"
API_CONTAINER="${API_CONTAINER:-jalcode-api-server}"

DB_FILE="${1:-}"
UP_FILE="${2:-}"

if [ -z "$DB_FILE" ] || [ ! -f "$DB_FILE" ]; then
  echo "Pemakaian: $0 <file db_*.dump> [file uploads_*.tar.gz]"
  echo "Backup yang tersedia:"
  ls -1t "${BACKUP_DIR:-$HOME/backups/jalcode}"/db_*.dump 2>/dev/null | head -10 || echo "  (tidak ada)"
  exit 1
fi
if [ -n "$UP_FILE" ] && [ ! -f "$UP_FILE" ]; then
  echo "File uploads tidak ditemukan: $UP_FILE"
  exit 1
fi

# Cek file dump valid sebelum menyentuh apa pun.
docker exec -i "$PG_CONTAINER" pg_restore --list < "$DB_FILE" > /dev/null

echo "Database di container $PG_CONTAINER akan DITIMPA dengan: $(basename "$DB_FILE")"
[ -n "$UP_FILE" ] && echo "Folder uploads akan DITIMPA dengan: $(basename "$UP_FILE")"
read -r -p "Ketik PULIHKAN untuk melanjutkan: " answer
[ "$answer" = "PULIHKAN" ] || { echo "Dibatalkan."; exit 1; }

api_was_running=false
if docker ps --format '{{.Names}}' | grep -qx "$API_CONTAINER"; then
  api_was_running=true
  echo "⏸️  Menghentikan $API_CONTAINER..."
  docker stop "$API_CONTAINER" > /dev/null
fi
restart_api() {
  if $api_was_running; then
    echo "▶️  Menyalakan kembali $API_CONTAINER..."
    docker start "$API_CONTAINER" > /dev/null
  fi
}
trap restart_api EXIT

echo "🔄 Memulihkan database..."
docker exec -i "$PG_CONTAINER" sh -c 'pg_restore -U "$POSTGRES_USER" -d "${POSTGRES_DB:-$POSTGRES_USER}" --clean --if-exists --no-owner --single-transaction' < "$DB_FILE"
echo "✅ Database dipulihkan."

if [ -n "$UP_FILE" ]; then
  echo "🔄 Memulihkan uploads..."
  if [ -d "$BACKEND_DIR/uploads" ]; then
    mv "$BACKEND_DIR/uploads" "$BACKEND_DIR/uploads.before-restore-$(date +%Y%m%d%H%M%S)"
  fi
  tar -xzf "$UP_FILE" -C "$BACKEND_DIR"
  echo "✅ Uploads dipulihkan (folder lama disimpan sebagai uploads.before-restore-*)."
fi

echo "🎉 Restore selesai."
