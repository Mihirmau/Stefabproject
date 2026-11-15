@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0restore_drill.ps1" %*
