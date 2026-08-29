@echo off
REM ==============================================================================
REM Stefab Smart Demand & Production Planning System - Windows PostgreSQL Backup
REM ==============================================================================

setlocal enabledelayedexpansion

set BACKUP_DIR=.\backups
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value') do set datetime=%%I
set TIMESTAMP=%datetime:~0,8%_%datetime:~8,6%
set BACKUP_FILE=%BACKUP_DIR%\stefab_db_backup_%TIMESTAMP%.sql

echo [%DATE% %TIME%] Starting Stefab Database Backup...

REM Default connection string if not in environment
if "%DATABASE_URL%"=="" (
    set DATABASE_URL=postgresql://stefab_user:stefab_password_2026@localhost:5432/stefab_planning
)

pg_dump "%DATABASE_URL%" --format=custom --file="%BACKUP_FILE%"

if %ERRORLEVEL% equ 0 (
    echo [%DATE% %TIME%] Backup completed successfully: %BACKUP_FILE%
) else (
    echo [%DATE% %TIME%] ERROR: Backup failed. Ensure PostgreSQL bin is in PATH.
)
pause
