# Run once from the repository root. Preserve existing configuration.
if (Test-Path .env) { throw '.env already exists; preserve it and update missing settings manually.' }
function New-RandomValue {
  $bytes = New-Object byte[] 48
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  [Convert]::ToBase64String($bytes).Replace('+','-').Replace('/','_').TrimEnd('=')
}
$content = Get-Content .env.example -Raw
$content = $content.Replace('POSTGRES_PASSWORD=CHANGE_ME_GENERATE_RANDOM', 'POSTGRES_PASSWORD=' + (New-RandomValue))
$content = $content.Replace('MIGRATION_DB_PASSWORD=CHANGE_ME_GENERATE_RANDOM', 'MIGRATION_DB_PASSWORD=' + (New-RandomValue))
$content = $content.Replace('APP_DB_PASSWORD=CHANGE_ME_GENERATE_RANDOM', 'APP_DB_PASSWORD=' + (New-RandomValue))
$content = $content.Replace('JWT_SECRET=CHANGE_ME_GENERATE_RANDOM', 'JWT_SECRET=' + (New-RandomValue))
[IO.File]::WriteAllText((Join-Path (Get-Location) '.env'), $content)
Write-Host 'Local configuration created. Review .env privately; never commit it.'
