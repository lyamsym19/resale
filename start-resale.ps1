# Lance ReSale : démarre le serveur en arrière-plan (s'il ne tourne pas déjà)
# puis ouvre l'application dans sa propre fenêtre.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = if ($env:PORT) { $env:PORT } else { 5180 }
$url = "http://localhost:$port"
$probe = "http://127.0.0.1:$port/api/status"  # IPv4 direct : évite les délais de résolution de localhost

function Show-Error([string]$msg) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($msg, 'ReSale', 'OK', 'Error') | Out-Null
  exit 1
}
function Test-Server {
  try { (Invoke-WebRequest $probe -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
}

if (-not (Test-Server)) {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  if (-not $node) { Show-Error "Node.js est introuvable. Installez-le depuis https://nodejs.org (version 22.13 ou plus récente)." }
  $logDir = Join-Path $dir 'data'
  New-Item -ItemType Directory -Force $logDir | Out-Null
  Start-Process -FilePath $node -ArgumentList '--disable-warning=ExperimentalWarning', 'server.js' `
    -WorkingDirectory $dir -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logDir 'server.log') -RedirectStandardError (Join-Path $logDir 'server-error.log')
  for ($i = 0; $i -lt 60 -and -not (Test-Server); $i++) { Start-Sleep -Milliseconds 250 }
  if (-not (Test-Server)) { Show-Error "Le serveur ReSale n'a pas démarré. Voir : $logDir\server-error.log" }
}

# Fenêtre d'application (Edge ou Chrome), sinon navigateur par défaut
$browsers = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$app = $browsers | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if ($app) { Start-Process -FilePath $app -ArgumentList "--app=$url" } else { Start-Process $url }
