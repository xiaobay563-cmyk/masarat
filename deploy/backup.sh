#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
export BACKUP_KEY
IFS= read -r BACKUP_KEY < deploy/backup.key
backup_name="masarat-database-$(date -u +%Y%m%dT%H%M%S)-${RANDOM}.backup.json"
docker compose --env-file deploy/.env -f deploy/compose.yaml exec -T -e BACKUP_KEY app node deploy/backup.mjs backup /data/masarat.sqlite "/backups/$backup_name"
mkdir -p deploy/backup-export
docker compose --env-file deploy/.env -f deploy/compose.yaml cp "app:/backups/$backup_name" "deploy/backup-export/$backup_name"
chmod 600 "deploy/backup-export/$backup_name"
unset BACKUP_KEY
printf 'Encrypted database backup saved: %s\n' "$backup_name"
