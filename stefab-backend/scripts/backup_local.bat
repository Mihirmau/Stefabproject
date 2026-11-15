@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0backup_local.ps1" %*
