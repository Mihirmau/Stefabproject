param(
  [string]$Domain = '',   # optional: your static dev domain, e.g. stefab-demo.ngrok-free.dev
  [switch]$SkipStack      # only (re)start the agent against an already running stack
)
# Publishes the local stack at a stable HTTPS address through ngrok.
#
# Why ngrok over the trycloudflare quick tunnel: a free ngrok account gets one
# static dev domain that survives agent and host restarts, so the link employees
# bookmark keeps working. The trade-off (see DEPLOYMENT.md section 5.2) is the
# free plan's monthly quotas and the one-time browser warning page.
#
# The ngrok authtoken is NOT read here and never goes into this repository: it
# lives in ngrok's own config (%LOCALAPPDATA%\ngrok\ngrok.yml).
$ErrorActionPreference = 'Continue'   # docker and ngrok write warnings to stderr
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$pidFile = Join-Path $logDir 'ngrok.pid'
$outLog = Join-Path $logDir 'ngrok.log'
$errLog = Join-Path $logDir 'ngrok.err.log'

function Resolve-Ngrok {
  $candidates = @()
  if ($env:NGROK_EXE) { $candidates += $env:NGROK_EXE }
  $candidates += (Join-Path $env:LOCALAPPDATA 'ngrok\ngrok.exe')
  $cmd = Get-Command ngrok.exe -ErrorAction SilentlyContinue
  if ($cmd) { $candidates += $cmd.Source }
  $winget = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages') -Filter ngrok.exe -Recurse -ErrorAction SilentlyContinue |
    Select-Object -First 1
  if ($winget) { $candidates += $winget.FullName }
  foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } }
  return $null
}

$ngrok = Resolve-Ngrok
if (-not $ngrok) {
  Write-Host "ngrok.exe was not found." -ForegroundColor Red
  Write-Host "  Install the current agent (winget's package is too old for dev domains):"
  Write-Host "    Invoke-WebRequest https://bin.equinox.io/c/bNyj1mQVY4c/ngrok-v3-stable-windows-amd64.zip -OutFile ngrok.zip"
  Write-Host "    Expand-Archive ngrok.zip -DestinationPath `"`$env:LOCALAPPDATA\ngrok`""
  Write-Host "  Or set NGROK_EXE to an existing ngrok.exe."
  exit 1
}

$version = (& $ngrok version 2>&1 | Out-String).Trim()
Write-Host "ngrok: $ngrok ($version)"

# The agent refuses to serve without a linked account; say so before touching
# containers so the operator does not debug a working stack.
$check = (& $ngrok config check 2>&1 | Out-String)
if ($check -notmatch 'Valid') {
  Write-Host ""
  Write-Host "ngrok is not authenticated on this machine." -ForegroundColor Yellow
  Write-Host "  1. Create a free account : https://dashboard.ngrok.com/signup"
  Write-Host "  2. Copy your authtoken   : https://dashboard.ngrok.com/get-started/your-authtoken"
  Write-Host "  3. Run once (it stores the token in ngrok's own config, not in this repo):"
  Write-Host "       `"$ngrok`" config add-authtoken <TOKEN>"
  Write-Host "  4. Re-run this script."
  exit 1
}

if (-not $SkipStack) {
  Write-Host ""
  Write-Host "Bringing the stack up (db, redis, backend, frontend)..." -ForegroundColor Cyan
  & (Join-Path $root 'start-demo.ps1') -NoTunnel
  if ($LASTEXITCODE -ne 0) { throw "start-demo.ps1 failed (exit $LASTEXITCODE); the tunnel was not started." }
}

# Stop the agent this project started, so a stale tunnel cannot shadow the new one.
if (Test-Path $pidFile) {
  $oldPid = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($oldPid -and ($oldPid -as [int])) {
    $proc = Get-Process -Id ([int]$oldPid) -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq 'ngrok') { Stop-Process -Id $proc.Id -Force; Start-Sleep -Seconds 1 }
  }
  Remove-Item $pidFile -ErrorAction SilentlyContinue
}
Get-Process ngrok -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -eq $ngrok } |
  ForEach-Object { Stop-Process -Id $_.Id -Force; Start-Sleep -Seconds 1 }

Write-Host ""
Write-Host "Starting the ngrok agent on port 8080..." -ForegroundColor Cyan
$agentArgs = @('http', '8080', '--log', 'stdout', '--log-format', 'logfmt')
if ($Domain) { $agentArgs += @('--url', $Domain) }
$agent = Start-Process -FilePath $ngrok -ArgumentList $agentArgs -WindowStyle Hidden `
  -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
Set-Content -Path $pidFile -Value $agent.Id -Encoding ASCII

# The agent's local API is authoritative: it reports the URL it actually got,
# which on the free plan is the account's dev domain.
$url = $null
$deadline = (Get-Date).AddSeconds(90)
do {
  Start-Sleep -Seconds 2
  if ($agent.HasExited) { break }
  try {
    $api = Invoke-RestMethod 'http://127.0.0.1:4040/api/tunnels' -TimeoutSec 5
    $https = $api.tunnels | Where-Object { $_.public_url -like 'https://*' } | Select-Object -First 1
    if ($https) { $url = $https.public_url }
  } catch { $url = $null }
} until ($url -or (Get-Date) -gt $deadline)

if (-not $url) {
  Write-Host "The agent did not report a public URL." -ForegroundColor Red
  if (Test-Path $errLog) { Get-Content $errLog -Tail 15 }
  Write-Host "Full log: $outLog"
  exit 1
}

Write-Host "Agent URL: $url"
& (Join-Path $root 'scripts\set_public_url.ps1') -Url $url
if ($LASTEXITCODE -ne 0) { throw "set_public_url.ps1 failed (exit $LASTEXITCODE)" }

Write-Host ""
Write-Host "Checking the public link (the agent can need ~20s to propagate)..." -ForegroundColor Cyan
$ready = $null
$deadline = (Get-Date).AddSeconds(90)
do {
  Start-Sleep -Seconds 3
  try {
    $ready = Invoke-RestMethod -Uri "$url/api/ready" -TimeoutSec 20 -Headers @{ 'ngrok-skip-browser-warning' = '1' }
  } catch { $ready = $null }
} until ($ready -or (Get-Date) -gt $deadline)

if ($ready) {
  Write-Host "   public readiness: $($ready.status), database=$($ready.database_connected), redis=$($ready.redis_connected)"
} else {
  Write-Warning "Public readiness check failed. Check: Get-Content '$outLog' -Tail 30"
}

Write-Host ""
Write-Host "===============================================" -ForegroundColor Green
Write-Host " NGROK READY" -ForegroundColor Green
Write-Host " Public link : $url" -ForegroundColor Green
Write-Host " Local link  : http://localhost:8080" -ForegroundColor Green
Write-Host " Accounts    : DEMO_ACCOUNTS.local.md" -ForegroundColor Green
Write-Host "===============================================" -ForegroundColor Green
Write-Host "The host and this agent must stay running. Keep '$outLog' in mind for diagnostics."
