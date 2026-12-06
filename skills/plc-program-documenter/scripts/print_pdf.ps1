<#
print_pdf.ps1 - print an HTML specification (written with the FDS HTML structure) to PDF with headless Edge or Chrome.

Usage:
  powershell -NoProfile -ExecutionPolicy Bypass -File print_pdf.ps1 -Html <page.html> -Pdf <out.pdf> `
      [-HeaderText "DOC-001 · Rev A · DRAFT, not approved"] [-FooterText "Uncontrolled when printed or copied"] [-WorkDir <short folder>]

What it does and why:
  * Copies the page into a short work folder and wraps it in <!doctype html> if it has none (artifact sources don't).
  * Removes web-font links and forces system fonts: with the template's web fonts some PDF renderers
    dropped every hyphen ("S7 200" instead of "S7-200").
  * Adds A4 print CSS: hides the contents rail, repeats table headers, keeps figures and rows whole,
    starts section 1 and Appendix A on new pages, and puts the header text and "Page X of Y" in @page margin boxes.
  * Prints with a private browser profile inside the work folder. A profile under a long path makes
    Edge hand off to the running browser and exit with code 21 without printing anything.

plc-program-documenter (MIT License)
#>
param(
  [Parameter(Mandatory = $true)][string]$Html,
  [Parameter(Mandatory = $true)][string]$Pdf,
  [string]$HeaderText = '',
  [string]$FooterText = 'Uncontrolled when printed or copied',
  [string]$WorkDir = (Join-Path $env:TEMP 'plcdoc-print')
)
$ErrorActionPreference = 'Stop'
$browser = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $browser) { throw 'Neither Microsoft Edge nor Google Chrome was found.' }

New-Item -ItemType Directory -Force $WorkDir | Out-Null
$page = [IO.File]::ReadAllText((Resolve-Path $Html).Path)
$page = $page -replace '<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', ''
$css = { param($s) ($s -replace '\\', '\\\\') -replace '"', '\"' }
$h = & $css $HeaderText
$f = & $css $FooterText
$print = @"
<style>
:root,:root[data-theme="light"]{--f-head:"Segoe UI",Arial,sans-serif;--f-body:"Segoe UI",Arial,sans-serif;--f-mono:Consolas,"Courier New",monospace}
@page { size: A4; margin: 16mm 14mm 18mm 14mm;
  @top-right { content: "$h"; font: 8pt Arial, sans-serif; color: #6a7b86; }
  @bottom-left { content: "$f"; font: 8pt Arial, sans-serif; color: #6a7b86; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt Arial, sans-serif; color: #6a7b86; } }
@media print {
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { background: #ffffff; font-size: 10.5pt; }
  .toc, #tip, details.data summary { display: none !important; }
  details.data { display: block; }
  .wrap { display: block; max-width: none; padding: 0; }
  .sheet { border: 0; padding: 0; }
  .tbl, .fig-body { overflow: visible; }
  .fig-body svg { min-width: 0; }
  thead { display: table-header-group; }
  tr, figure, .callout, .keypoints, .titleblock { break-inside: avoid; }
  h2, h3, h4 { break-after: avoid; }
  #s1, #appA { break-before: page; }
  p, li { max-width: none; }
}
</style>
"@
if ($page -notmatch '(?i)<!doctype') {
  $page = "<!doctype html>`n<html lang=`"en`" data-theme=`"light`"><head><meta charset=`"utf-8`"><meta name=`"viewport`" content=`"width=device-width, initial-scale=1`">`n" + $page + "`n</html>"
}
$page = $page -replace '(?i)</html>\s*$', ($print + "`n</html>")
$tmpHtml = Join-Path $WorkDir 'print.html'
$tmpPdf = Join-Path $WorkDir 'print.pdf'
[IO.File]::WriteAllText($tmpHtml, $page, (New-Object System.Text.UTF8Encoding $false))
Remove-Item $tmpPdf -ErrorAction SilentlyContinue
$url = 'file:///' + ($tmpHtml -replace '\\', '/')
$p = Start-Process -FilePath $browser -ArgumentList @('--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  "--user-data-dir=$WorkDir\profile", "--print-to-pdf=$tmpPdf", '--no-pdf-header-footer', '--virtual-time-budget=8000', $url) `
  -PassThru -Wait -NoNewWindow -RedirectStandardError (Join-Path $WorkDir 'browser.log')
if (-not (Test-Path $tmpPdf)) { throw "The browser exited with code $($p.ExitCode) and wrote no PDF. See $WorkDir\browser.log" }
Copy-Item $tmpPdf $Pdf -Force
"printed: $Pdf ($([math]::Round((Get-Item $Pdf).Length / 1KB)) KB) with $([IO.Path]::GetFileName($browser))"
