# Entry point for the logon autostart task (scripts/install-autostart.ps1).
# Kept as a file so the scheduled action needs no nested -Command quoting.
#
# Order matters: the ngrok dev domain is stable, so it is the normal path. If the
# agent is missing or not authenticated, ngrok-up.ps1 exits non-zero and we fall
# back to the Cloudflare quick tunnel - reachable, but with a URL that changes
# on every boot, which is why the fallback warns in the log.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }

Start-Transcript -Path (Join-Path $logDir 'autostart.log') -Append | Out-Null
try {
  $ngrokUp = Join-Path $PSScriptRoot 'ngrok-up.ps1'
  if (Test-Path $ngrokUp) {
    & $ngrokUp
    if ($LASTEXITCODE -eq 0) { return }
    Write-Warning "ngrok path failed (exit $LASTEXITCODE); falling back to the Cloudflare quick tunnel."
  }
  & (Join-Path $root 'start-demo.ps1')
} finally {
  Stop-Transcript | Out-Null
}
