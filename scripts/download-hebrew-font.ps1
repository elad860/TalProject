$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$fontsDir = Join-Path $projectRoot "public\fonts"
$fontPath = Join-Path $fontsDir "NotoSansHebrew-Regular.ttf"
$sourceUrl = "https://github.com/google/fonts/raw/main/ofl/notosanshebrew/NotoSansHebrew%5Bwdth%2Cwght%5D.ttf"

if (-not (Test-Path $fontsDir)) {
  New-Item -ItemType Directory -Path $fontsDir | Out-Null
}

if (Test-Path $fontPath) {
  Write-Host "Font already exists at: $fontPath"
  exit 0
}

Write-Host "Downloading Hebrew font..."
Invoke-WebRequest -Uri $sourceUrl -OutFile $fontPath

Write-Host "Downloaded to: $fontPath"
Write-Host "Done. The PDF generator will now pick this font automatically."
