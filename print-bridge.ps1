# Relais d'impression ReSale : liste les imprimantes Windows et imprime une étiquette (image PNG) à la taille voulue.
param([switch]$List, [switch]$Print, [string]$Raw, [string]$Png, [string]$Printer, [double]$W, [double]$H, [int]$Copies = 1, [string]$ToFile)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing

if ($List) {
  $def = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName
  $l = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { [pscustomobject]@{ name = $_; default = ($_ -eq $def) } })
  ConvertTo-Json -InputObject $l -Compress
  exit 0
}

if ($Raw) {
  # Envoi brut (TSPL / ESC/POS) à l'imprimante par le spouleur Windows, sans mise en page du pilote
  Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class ResaleRaw {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int w);
  public static void Send(string printer, byte[] data, string outFile) {
    IntPtr h; if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new Exception("Imprimante introuvable : " + printer);
    try {
      var di = new DOCINFO { pDocName = "Etiquette ReSale", pDataType = "RAW", pOutputFile = outFile };
      if (StartDocPrinter(h, 1, di) == 0) throw new Exception("Impression refusee (code " + Marshal.GetLastWin32Error() + ")");
      StartPagePrinter(h); int w; bool ok = WritePrinter(h, data, data.Length, out w); EndPagePrinter(h); EndDocPrinter(h);
      if (!ok || w != data.Length) throw new Exception("Envoi incomplet (code " + Marshal.GetLastWin32Error() + ")");
    } finally { ClosePrinter(h); }
  }
}
'@
  $out = $null; if ($ToFile) { $out = $ToFile }
  [ResaleRaw]::Send($Printer, [System.IO.File]::ReadAllBytes($Raw), $out)
  Write-Output '{"ok":true}'
  exit 0
}

if ($Print) {
  $img = [System.Drawing.Image]::FromFile($Png)
  try {
    $pd = New-Object System.Drawing.Printing.PrintDocument
    $pd.PrinterSettings.PrinterName = $Printer
    if (-not $pd.PrinterSettings.IsValid) { throw "Imprimante introuvable : $Printer" }
    if ($ToFile) { $pd.PrinterSettings.PrintToFile = $true; $pd.PrinterSettings.PrintFileName = $ToFile }
    $pd.PrinterSettings.Copies = [Math]::Max(1, [Math]::Min(5, $Copies))
    $pd.DocumentName = 'Etiquette ReSale'
    $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController # pas de fenêtre « Impression en cours »
    $size = New-Object System.Drawing.Printing.PaperSize('ReSale', [int][Math]::Round($W / 25.4 * 100), [int][Math]::Round($H / 25.4 * 100))
    $pd.DefaultPageSettings.PaperSize = $size
    $pd.DefaultPageSettings.Landscape = $false
    $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
    $pd.add_PrintPage({
      param($s, $e)
      $g = $e.Graphics
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
      $g.DrawImage($img, (New-Object System.Drawing.RectangleF(0, 0, ($W / 25.4 * 100), ($H / 25.4 * 100))))
      $e.HasMorePages = $false
    })
    $pd.Print()
    Write-Output '{"ok":true}'
  } finally { $img.Dispose() }
  exit 0
}
Write-Error 'Usage : -List | -Raw fichier -Printer nom | -Print -Png fichier -Printer nom -W mm -H mm'
