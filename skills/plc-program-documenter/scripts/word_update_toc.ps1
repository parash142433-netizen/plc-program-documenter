<#
word_update_toc.ps1 - let Microsoft Word refresh the table of contents of a .docx and save it.

Usage:
  powershell -NoProfile -ExecutionPolicy Bypass -File word_update_toc.ps1 -Docx <file.docx> [-WorkDir <short folder>] [-TimeoutSec 240]

Why it works this way:
  * Word cannot open files in some app-managed folders or under long paths, so the file is
    copied to a short work folder, updated there and copied back.
  * Word's own PDF export is not used: it stalled indefinitely on large, table-heavy documents.
    Print the PDF from the HTML with print_pdf.ps1 instead.
  * Word runs in a background job with a timeout. On timeout only the Word processes started
    after this script began are stopped, and the original file is left unchanged.

plc-program-documenter (MIT License)
#>
param(
  [Parameter(Mandatory = $true)][string]$Docx,
  [string]$WorkDir = (Join-Path $env:TEMP 'plcdoc-word'),
  [int]$TimeoutSec = 240
)
$ErrorActionPreference = 'Stop'
$src = (Resolve-Path $Docx).Path
New-Item -ItemType Directory -Force $WorkDir | Out-Null
$tmp = Join-Path $WorkDir ([IO.Path]::GetFileName($src))
Copy-Item $src $tmp -Force
$before = @(Get-Process WINWORD -ErrorAction SilentlyContinue | ForEach-Object { $_.Id })
$job = Start-Job -ArgumentList $tmp -ScriptBlock {
  param($f)
  $w = New-Object -ComObject Word.Application
  $w.Visible = $false
  $w.DisplayAlerts = 0
  try {
    $d = $w.Documents.Open($f, $false, $false, $false)
    $n = $d.TablesOfContents.Count
    if ($n -gt 0) { $d.TablesOfContents.Item(1).Update() }
    $d.Save()
    $p = $d.ComputeStatistics(2)
    $d.Close([ref]0)
    "tables of contents: $n; pages: $p"
  } finally { $w.Quit() }
}
if (Wait-Job $job -Timeout $TimeoutSec) {
  Receive-Job $job
  Copy-Item $tmp $src -Force
  "updated: $src"
  Remove-Job $job -Force
} else {
  Stop-Job $job
  Remove-Job $job -Force
  Get-Process WINWORD -ErrorAction SilentlyContinue | Where-Object { $before -notcontains $_.Id } | Stop-Process -Force
  Write-Error "Word did not finish within $TimeoutSec s; the original file is unchanged."
}
