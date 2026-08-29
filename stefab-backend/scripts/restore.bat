@echo off
REM ==============================================================================
REM Stefab Smart Demand & Production Planning System - Windows PostgreSQL Restore
REM ==============================================================================

setlocal enabledelayedexpansion

if "%~1"=="" (
    echo ERROR: Missing backup file argument.
    echo Usage: restore.bat backups\stefab_db_backup_YYYYMMDD_HHMMSS.sql
    pause
    exit /b 1
)

set BACKUP_FILE=%~1

if not exist "%BACKUP_FILE%" (
    echo ERROR: File not found: %BACKUP_FILE%
    pause
    exit /b 1
)

if "%DATABASE_URL%"=="" (
    set DATABASE_URL=postgresql://stefab_user:stefab_password_2026@localhost:5432/stefab_planning
)

echo ==============================================================================
echo WARNING: This will overwrite existing database records!
echo Backup File: %BACKUP_FILE%
echo ==============================================================================
set /p CONFIRM="Type RESTORE to confirm: "

if not "%CONFIRM%"=="RESTORE" (
    echo Restore cancelled by user.
    pause
    exit /b 0
)

echo Restoring database...
pg_restore --clean --if-exists --no-owner --dbname="%DATABASE_URL%" "%BACKUP_FILE%"

if %ERRORLEVEL% equ 0 (
    echo Database restored successfully!
) else (
    echo ERROR: Restore encountered errors.
)
pause
