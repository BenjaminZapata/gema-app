# Respalda la base indicada en DATABASE_URL usando un contenedor mysql:8.4.
# Sale con 1 si el respaldo falla o queda vacío (start.bat aborta en ese caso).
# El archivo incluye DROP/CREATE DATABASE: al restaurarlo vuelve exactamente al estado del respaldo.
param([string]$EnvFile = (Join-Path $PSScriptRoot "..\.env.production"))
$ErrorActionPreference = "Continue"

$linea = Get-Content $EnvFile | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
if (-not $linea) { Write-Host "ERROR: no se encontro DATABASE_URL en $EnvFile"; exit 1 }
$url = ($linea -replace '^DATABASE_URL=', '').Trim().Trim('"')
$uri = [Uri]$url
$partes = $uri.UserInfo.Split(':', 2)
$usuario = [Uri]::UnescapeDataString($partes[0])
$clave = if ($partes.Length -gt 1) { [Uri]::UnescapeDataString($partes[1]) } else { "" }
$hostDb = $uri.Host
$puerto = if ($uri.Port -gt 0) { $uri.Port } else { 3306 }
$base = $uri.AbsolutePath.TrimStart('/').Split('?')[0]

$raiz = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$carpeta = Join-Path $raiz "respaldos"
New-Item -ItemType Directory -Force $carpeta | Out-Null
$archivo = "gema-$(Get-Date -Format 'yyyyMMdd-HHmmss').sql"

# "-e MYSQL_PWD" sin valor hace que Docker tome la clave del entorno de este proceso,
# así no aparece en la línea de comandos (visible para cualquier proceso de la PC).
$env:MYSQL_PWD = $clave
docker run --rm -v "${carpeta}:/respaldos" -e MYSQL_PWD mysql:8.4 `
  mysqldump -h $hostDb -P $puerto -u $usuario --single-transaction --routines --no-tablespaces --add-drop-database `
  "--result-file=/respaldos/$archivo" --databases $base
$codigo = $LASTEXITCODE
Remove-Item Env:MYSQL_PWD -ErrorAction SilentlyContinue
if ($codigo -ne 0) { Write-Host "ERROR: mysqldump fallo"; exit 1 }

$ruta = Join-Path $carpeta $archivo
if (-not (Test-Path $ruta) -or (Get-Item $ruta).Length -lt 1024) {
  Write-Host "ERROR: el respaldo esta vacio o no se creo"; exit 1
}
Write-Host "Respaldo creado: $ruta"
exit 0
