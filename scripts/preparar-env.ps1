# Agrega SESION_SECRETO a .env.production si todavía no existe.
param([string]$EnvFile = (Join-Path $PSScriptRoot "..\.env.production"))
$ErrorActionPreference = "Stop"

$contenido = Get-Content $EnvFile -Raw
if ($contenido -match "(?m)^SESION_SECRETO=") { Write-Host "SESION_SECRETO ya existe"; exit 0 }

$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$secreto = [Convert]::ToBase64String($bytes) -replace '[+/=]', ''
$salto = if ($contenido.EndsWith("`n")) { "" } else { "`r`n" }
$ruta = (Resolve-Path $EnvFile).Path
[System.IO.File]::AppendAllText($ruta, "$salto" + "SESION_SECRETO=$secreto`r`n", (New-Object System.Text.UTF8Encoding $false))
Write-Host "Se genero SESION_SECRETO en .env.production"
exit 0
