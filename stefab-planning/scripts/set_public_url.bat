@echo off
REM Usage:  scripts\set_public_url.bat -FromTunnel
REM     or: scripts\set_public_url.bat -Url https://example.trycloudflare.com
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0set_public_url.ps1" %*
