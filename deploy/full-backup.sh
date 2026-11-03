#!/usr/bin/env bash
# Requires a single Compose app writer; schedule a maintenance window.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
exec 9>deploy/full-backup.lock
flock -n 9 || { echo 'Another full backup is running' >&2; exit 1; }
export BACKUP_KEY
IFS= read -r BACKUP_KEY < deploy/backup.key
compose=(docker compose --env-file deploy/.env -f deploy/compose.yaml)
running=$("${compose[@]}" ps --status running -q app)
backup_name="masarat-full-$(date -u +%Y%m%dT%H%M%S)-${RANDOM}"
restart_needed=false
cleanup() {
  result=$?
  trap - EXIT
  if [ "$restart_needed" = true ]; then
    if ! "${compose[@]}" start app; then echo 'ERROR: restart app manually now' >&2; result=1; fi
  fi
  unset BACKUP_KEY
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
if [ -n "$running" ]; then restart_needed=true; "${compose[@]}" stop -t 30 app; fi
# Stop must have completed; never back up while any app replica is running.
if [ -n "$("${compose[@]}" ps --status running -q app)" ]; then echo 'App writer still running' >&2; exit 1; fi
"${compose[@]}" run --rm --no-deps -T -e BACKUP_KEY app node deploy/full-backup.mjs backup /data "/backups/$backup_name" --offline
if [ "$restart_needed" = true ]; then "${compose[@]}" start app; restart_needed=false; fi
mkdir -p deploy/backup-export
"${compose[@]}" cp "app:/backups/$backup_name" "deploy/backup-export/$backup_name"
chmod -R go-rwx "deploy/backup-export/$backup_name"
printf 'Encrypted full backup saved: %s\n' "$backup_name"
