#!/bin/bash
# ==============================================================================
# Stefab Smart Demand & Production Planning System - PostgreSQL Backup Script
# ==============================================================================
# Usage:
#   ./scripts/backup.sh
#
# Recommended cron setup (Runs daily at 2:00 AM):
#   0 2 * * * cd /path/to/stefab-backend && ./scripts/backup.sh >> /var/log/stefab_backup.log 2>&1
# ==============================================================================

set -e

BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="$BACKUP_DIR/stefab_db_backup_$TIMESTAMP.sql"

# Create backup directory if it does not exist
mkdir -p "$BACKUP_DIR"

echo "[$(date)] Starting Stefab PostgreSQL Database Backup..."

# Extract DB credentials from .env if present
if [ -f .env ]; then
    export $(grep -v '^#' .env | xargs)
fi

# Run pg_dump
if [ -n "$DATABASE_URL" ]; then
    pg_dump "$DATABASE_URL" --format=custom --file="$BACKUP_FILE"
else
    echo "ERROR: DATABASE_URL is not set in environment or .env file."
    exit 1
fi

echo "[$(date)] Backup completed successfully: $BACKUP_FILE"
echo "[$(date)] Backup file size: $(ls -lh "$BACKUP_FILE" | awk '{print $5}')"

# Retention Policy: Automatically purge backups older than 30 days
echo "[$(date)] Applying 30-day retention cleanup..."
find "$BACKUP_DIR" -type f -name "stefab_db_backup_*.sql" -mtime +30 -exec rm {} \;

echo "[$(date)] Backup and cleanup routine complete."
