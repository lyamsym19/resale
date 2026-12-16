# Relais d'impression ReSale : demarrage automatique avec Windows, puis lancement immediat (fenetre reduite)
$dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$cmd = Join-Path $dir 'imprimante-relais.cmd'
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'Relais impression ReSale.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = $cmd
$s.WorkingDirectory = $dir
$s.WindowStyle = 7
$s.Description = "Relais d'impression ReSale (etiquettes QR)"
$s.Save()
Write-Output "Raccourci de demarrage : $lnk"
$up = $false
try { $up = (Invoke-RestMethod -Uri 'http://127.0.0.1:5181/' -TimeoutSec 2).ok } catch {}
if ($up) { Write-Output 'Le relais tourne deja.' }
else {
  Start-Process -FilePath $cmd -WorkingDirectory $dir -WindowStyle Minimized
  Start-Sleep -Seconds 3
  try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:5181/printers' -TimeoutSec 20; Write-Output ('Relais lance : ' + $r.printers.Count + ' imprimante(s) : ' + (($r.printers | ForEach-Object { $_.name }) -join ', ')) }
  catch { Write-Output ('Relais pas encore pret : ' + $_.Exception.Message) }
}
