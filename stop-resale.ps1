# Arrête le serveur ReSale (le processus Node qui écoute sur le port).
$port = if ($env:PORT) { $env:PORT } else { 5180 }
$conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
$stopped = $false
foreach ($pid_ in ($conns.OwningProcess | Sort-Object -Unique)) {
  $p = Get-Process -Id $pid_ -ErrorAction SilentlyContinue
  if ($p -and $p.ProcessName -eq 'node') { Stop-Process -Id $pid_ -Force; $stopped = $true }
}
Add-Type -AssemblyName PresentationFramework
$msg = if ($stopped) { 'Serveur ReSale arrêté.' } else { "Aucun serveur ReSale en cours sur le port $port." }
[System.Windows.MessageBox]::Show($msg, 'ReSale') | Out-Null
