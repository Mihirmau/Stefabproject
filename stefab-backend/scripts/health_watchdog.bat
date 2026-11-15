@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0health_watchdog.ps1" %*
