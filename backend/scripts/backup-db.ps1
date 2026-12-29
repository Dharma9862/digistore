# Automated MySQL Database Backup Script for DigiMarket
param(
  [string]$DbHost = "localhost",
  [string]$DbUser = "root",
  [string]$DbName = "digimarket",
  [string]$OutDir = "./backups"
)

if (!(Test-Path $OutDir)) {
  New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $OutDir "digimarket-$timestamp.sql"

Write-Host "Backing up $DbName to $outFile..."
mysqldump -h $DbHost -u $DbUser -p $DbName > $outFile
Write-Host "Backup complete."
