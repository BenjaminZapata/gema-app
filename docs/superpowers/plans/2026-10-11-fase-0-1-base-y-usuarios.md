# Fase 0 (migración segura) y Fase 1 (usuarios y roles): plan de implementación

> **Para agentes:** SUB-SKILL REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`) para el seguimiento.

**Objetivo:** que el despliegue aplique cambios de base de datos sin perder datos (con respaldo previo obligatorio) y agregar login por usuario con roles dueño/gerente/empleado, con los permisos controlados en la API.

**Arquitectura:**
- **Fase 0.** Una migración `0_baseline` refleja la base real. Un contenedor `migrador` la marca como aplicada cuando hace falta y corre `prisma migrate deploy`. `start.bat` respalda la base con un contenedor `mysql:8.4` antes de migrar.
- **Fase 1.**
  - Sesión propia: JWT HS256 (`jose`) en una cookie `httpOnly` de 12 h, y claves con `bcryptjs`.
  - Una tabla de permisos pura (`permisos.ts`) la usan tanto el envoltorio `conPermiso` de la API como el hook `usePermiso` de la interfaz.
  - `middleware.ts` redirige a `/login` las páginas sin sesión.

**Tecnologías:** Next.js 15.5 (App Router para páginas, `src/pages/api` para la API), Prisma 6.19 + MySQL 8, MUI 5, Redux Toolkit, axios, `jose`, `bcryptjs`, Vitest, Docker Compose, PowerShell 5.1 y cmd.

**Spec:** `docs/superpowers/specs/2026-10-10-fase-0-1-base-y-usuarios-design.md`

## Restricciones globales

- **Ningún paso puede borrar datos.** Las migraciones solo agregan tablas, columnas nullable o columnas con default. Cualquier SQL generado que contenga `DROP` o `MODIFY` frena la tarea.
- **Nunca correr comandos contra la base `gema` local.** Esa base es la referencia de la estructura de producción. El desarrollo se hace sobre `gema_dev` y el ensayo de despliegue sobre `gema_test`.
- **No usar `prisma migrate dev`** porque puede proponer un reset. Las migraciones se generan con `prisma migrate diff` y se aplican con `scripts/migrar.mjs`.
- Sesión: cookie `gema_sesion`, `HttpOnly; SameSite=Lax; Path=/`, duración **12 h** (43200 s), JWT HS256 firmado con `SESION_SECRETO` (≥ 32 caracteres).
- Claves:
  - Dueño: **contraseña ≥ 8 caracteres**.
  - Gerente y empleado: **PIN de 4 a 6 dígitos** (`/^\d{4,6}$/`).
  - Hash: `bcryptjs` con costo 10.
- Bloqueo: **5 intentos fallidos → 5 minutos bloqueado**.
- Los usuarios **no se borran, se desactivan**. Tiene que quedar **al menos un dueño activo**.
- Nadie ve costos en la pantalla de Ventas. Las respuestas de `/api/sales` no incluyen `preciocompra`.
- Empleado y gastos: solo ve, edita y borra los propios, y nunca los de tipo `Sueldos`. No puede crear gastos de tipo `Sueldos`.
- Filtrar por usuario: **solo el dueño**. La columna "Usuario" en ventas la ven los tres roles; en gastos, la ven dueño y gerente.
- Zona horaria del contenedor: `TZ=America/Argentina/Buenos_Aires`.
- Calidad mínima:
  - Hoy `npx tsc --noEmit` reporta **4** errores y `npx eslint src --quiet` reporta **20**. Ninguna tarea puede subir esos números.
  - `npm test` tiene que pasar al final de cada tarea.
- **Simplificación respecto del spec (4.7).** El filtro por usuario se aplica en el cliente, porque las listas de ventas y gastos ya se cargan completas, en lugar de usar un parámetro `?usuarioId=` en la API. La regla "solo el dueño filtra" se mantiene con `usePermiso("filtros.porUsuario")`.
- Commits en la rama `fase-0-1-base-y-usuarios`, terminando con la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Riesgos a cubrir con pruebas

1. **Un usuario desactivado con cookie todavía vigente** tiene que recibir 401 en su siguiente pedido, no seguir operando hasta que venza. Lo prueba la tarea 7.
2. **Un gerente que llama a la API directamente** para pasar un empleado a GERENTE o DUEÑO, o para editar a un dueño, tiene que recibir 403. Lo prueban la tarea 8 (`puedeGestionar`) y la tarea 10 (curl).
3. **Un empleado que intenta editar o borrar un gasto ajeno, uno viejo sin usuario (`usuarioId = null`) o cambiar un gasto propio a `Sueldos`** tiene que recibir 403. Lo prueba la tarea 11.
4. **Un PIN con ceros a la izquierda** (`"0123"`) tiene que validar y permitir el ingreso; nunca se convierte a número. Lo prueba la tarea 5.
5. **Una base de producción con estado inesperado** tiene que manejarse sin dañarla:
   - Si `_prisma_migrations` contiene la migración vieja `20250514004935_definitivo`, el migrador **aborta sin tocar nada**.
   - Si la base está vacía, el migrador crea todo desde cero.
   Lo prueba la tarea 1, sobre bases descartables.

---

### Tarea 1: Base de desarrollo, migración `0_baseline` y `scripts/migrar.mjs`

**Archivos:**
- Eliminar: `prisma/migrations/20250514004935_definitivo/`
- Crear: `prisma/migrations/0_baseline/migration.sql`
- Crear: `scripts/migrar.mjs`
- Modificar (local, no se commitea): `.env`, `.env.local`

**Interfaces:**
- Produce:
  - `node scripts/migrar.mjs`: sale con 0 si la base queda al día y con 1 ante cualquier problema.
  - Base local `gema_dev`, usada por las tareas siguientes.

- [ ] **Paso 1: Crear `gema_dev` como copia de `gema`**

Correr en bash, reemplazando `<CLAVE_ROOT>` por la contraseña de `root` que figura en `.env`:

```bash
BIN="/c/Program Files/MySQL/MySQL Server 8.4/bin"
export MYSQL_PWD='<CLAVE_ROOT>'
"$BIN/mysql.exe" -u root -e "CREATE DATABASE gema_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
"$BIN/mysqldump.exe" -u root --single-transaction --routines gema | "$BIN/mysql.exe" -u root gema_dev
"$BIN/mysql.exe" -u root gema_dev -e "SELECT (SELECT COUNT(*) FROM ventas) v, (SELECT COUNT(*) FROM detalledeventas) d, (SELECT COUNT(*) FROM productos) p, (SELECT COUNT(*) FROM gastos) g"
```

Resultado esperado: `v=445 d=753 p=885 g=2`. Si `d` es distinto, anotar el valor real: es la referencia para el paso 7.

- [ ] **Paso 2: Apuntar `.env` y `.env.local` a `gema_dev`**

En ambos archivos, cambiar el final de `DATABASE_URL` de `/gema"` a `/gema_dev"`. Verificar:

```bash
grep DATABASE_URL .env .env.local | sed -E 's#(://[^:]+:)[^@]*@#\1****@#'
```

Resultado esperado: las dos líneas terminan en `/gema_dev"`.

- [ ] **Paso 3: Reemplazar la migración vieja por `0_baseline`**

```bash
git rm -r -q prisma/migrations/20250514004935_definitivo
mkdir -p prisma/migrations/0_baseline
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/0_baseline/migration.sql
grep -n "CREATE TABLE \`ventas\`" -A5 prisma/migrations/0_baseline/migration.sql
```

Resultado esperado: la columna `fecha` de `ventas` aparece como `DATETIME(3) NOT NULL`, no como `VARCHAR`. El archivo crea 7 tablas: `grep -c "CREATE TABLE" ...` devuelve `7`.

- [ ] **Paso 4: Escribir `scripts/migrar.mjs`**

```js
// Aplica las migraciones de Prisma sin perder datos.
// - Base existente creada antes de usar migraciones: registra 0_baseline como aplicada (no ejecuta SQL).
// - Base vacía: prisma migrate deploy crea todo.
// - Base con la migración vieja "20250514004935_definitivo" registrada: aborta sin tocar nada.
import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const MIGRACION_VIEJA = "20250514004935_definitivo";
const BASELINE = "0_baseline";

const correr = (comando) => execSync(comando, { stdio: "inherit" });

const existeTabla = async (prisma, tabla) => {
  const filas = await prisma.$queryRaw`
    SELECT COUNT(*) AS n FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = ${tabla}`;
  return Number(filas[0].n) > 0;
};

const main = async () => {
  const prisma = new PrismaClient();
  try {
    const hayNegocio = await existeTabla(prisma, "categorias");
    let baselineRegistrada = false;
    if (await existeTabla(prisma, "_prisma_migrations")) {
      const vieja = await prisma.$queryRaw`
        SELECT COUNT(*) AS n FROM _prisma_migrations WHERE migration_name = ${MIGRACION_VIEJA}`;
      if (Number(vieja[0].n) > 0) {
        throw new Error(
          `La base tiene registrada la migración ${MIGRACION_VIEJA}. Revisar a mano antes de continuar; no se aplicó ningún cambio.`
        );
      }
      const base = await prisma.$queryRaw`
        SELECT COUNT(*) AS n FROM _prisma_migrations
        WHERE migration_name = ${BASELINE} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
      baselineRegistrada = Number(base[0].n) > 0;
    }
    await prisma.$disconnect();

    if (hayNegocio && !baselineRegistrada) {
      console.log(`Base existente sin registro de migraciones: se marca ${BASELINE} como aplicada.`);
      correr(`npx prisma migrate resolve --applied ${BASELINE}`);
    }
    correr("npx prisma migrate deploy");
    console.log("Migraciones al día.");
  } catch (error) {
    await prisma.$disconnect().catch(() => {});
    console.error("ERROR en la migración:", error instanceof Error ? error.message : error);
    process.exit(1);
  }
};

main();
```

- [ ] **Paso 5: Correr el migrador sobre `gema_dev` dos veces**

```bash
node --env-file=.env scripts/migrar.mjs
node --env-file=.env scripts/migrar.mjs
```

Resultado esperado:
- Primera corrida: imprime `Base existente sin registro de migraciones: se marca 0_baseline como aplicada.`, luego `No pending migrations to apply.` y `Migraciones al día.`
- Segunda corrida: **no** imprime la línea de `resolve`, solo `No pending migrations to apply.`

- [ ] **Paso 6: Probar los dos casos extremos sobre bases descartables**

```bash
BIN="/c/Program Files/MySQL/MySQL Server 8.4/bin"
export MYSQL_PWD='<CLAVE_ROOT>'
BASEURL=$(grep '^DATABASE_URL=' .env | sed -E 's/^DATABASE_URL="?([^"]*)"?/\1/' | sed 's#/gema_dev$##')

# Caso A: base vacía → crea todo
"$BIN/mysql.exe" -u root -e "CREATE DATABASE gema_vacia CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
DATABASE_URL="$BASEURL/gema_vacia" node scripts/migrar.mjs
"$BIN/mysql.exe" -u root gema_vacia -e "SHOW TABLES"

# Caso B: migración vieja registrada → aborta
"$BIN/mysql.exe" -u root -e "CREATE DATABASE gema_vieja CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
"$BIN/mysqldump.exe" -u root --no-data gema | "$BIN/mysql.exe" -u root gema_vieja
"$BIN/mysql.exe" -u root gema_vieja -e "INSERT INTO _prisma_migrations (id, checksum, migration_name, started_at, finished_at, applied_steps_count) VALUES (UUID(), 'x', '20250514004935_definitivo', NOW(3), NOW(3), 1)"
DATABASE_URL="$BASEURL/gema_vieja" node scripts/migrar.mjs; echo "codigo=$?"

"$BIN/mysql.exe" -u root -e "DROP DATABASE gema_vacia; DROP DATABASE gema_vieja"
```

Resultado esperado:
- Caso A: `SHOW TABLES` lista las 7 tablas más `_prisma_migrations`.
- Caso B: imprime `ERROR en la migración: La base tiene registrada la migración 20250514004935_definitivo...` y `codigo=1`.
- Los únicos `DROP` son los de estas dos bases descartables.

- [ ] **Paso 7: Verificar que `gema_dev` no perdió datos**

Repetir la consulta de conteos del paso 1. Resultado esperado: los mismos números.

- [ ] **Paso 8: Commit**

```bash
git add prisma/migrations scripts/migrar.mjs
git commit -m "Migración base 0_baseline y script migrar.mjs que la registra sin ejecutarla en bases existentes

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 2: Despliegue con respaldo obligatorio, migrador en Docker y zona horaria

**Archivos:**
- Modificar: `Dockerfile`, `docker-compose.prod.yml`, `start.bat`, `.gitignore`, `.dockerignore`, `.env.production.example`, `README.md`
- Crear: `scripts/respaldar.ps1`, `scripts/preparar-env.ps1`

**Interfaces:**
- Consume: `scripts/migrar.mjs` (tarea 1).
- Produce:
  - Servicio compose `migrador` (perfil `herramientas`).
  - Carpeta `respaldos/`.
  - Variable `SESION_SECRETO` en `.env.production`, que usan las tareas 6 y 13.

- [ ] **Paso 1: Agregar la etapa `migrador` y `tzdata` en el `Dockerfile`**

Insertar entre la etapa 2 (`builder`) y la etapa 3 (`runner`):

```dockerfile
# --- Etapa 2b: Migrador (aplica migraciones de Prisma antes de levantar la app) ---
FROM builder AS migrador
ENV NODE_ENV=production
CMD ["node", "scripts/migrar.mjs"]
```

En la etapa `runner`, justo después de `WORKDIR /app`, agregar:

```dockerfile
RUN apk add --no-cache tzdata
```

`runner` sigue siendo la última etapa, así que es el destino por defecto del build.

- [ ] **Paso 2: Reemplazar `docker-compose.prod.yml`**

```yaml
services:
  next-app:
    build:
      context: .
      dockerfile: Dockerfile
      target: runner
    image: nextjs-ssr-prod:latest
    env_file:
      - .env.production
    ports:
      - "3000:3000" # Mapea el puerto 3000 de tu PC de producción al 3000 del contenedor
    restart: always
    environment:
      - NODE_ENV=production
      - TZ=America/Argentina/Buenos_Aires

  # Se ejecuta solo con "docker compose run --rm migrador" (lo hace start.bat)
  migrador:
    build:
      context: .
      dockerfile: Dockerfile
      target: migrador
    image: gema-migrador:latest
    profiles: ["herramientas"]
    env_file:
      - .env.production
    environment:
      - TZ=America/Argentina/Buenos_Aires
```

- [ ] **Paso 3: Escribir `scripts/respaldar.ps1`**

```powershell
# Respalda la base indicada en DATABASE_URL usando un contenedor mysql:8.4.
# Sale con 1 si el respaldo falla o queda vacío (start.bat aborta en ese caso).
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

docker run --rm -v "${carpeta}:/respaldos" -e "MYSQL_PWD=$clave" mysql:8.4 `
  mysqldump -h $hostDb -P $puerto -u $usuario --single-transaction --routines --no-tablespaces `
  "--result-file=/respaldos/$archivo" $base
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: mysqldump fallo"; exit 1 }

$ruta = Join-Path $carpeta $archivo
if (-not (Test-Path $ruta) -or (Get-Item $ruta).Length -lt 1024) {
  Write-Host "ERROR: el respaldo esta vacio o no se creo"; exit 1
}
Write-Host "Respaldo creado: $ruta"
exit 0
```

- [ ] **Paso 4: Escribir `scripts/preparar-env.ps1`**

```powershell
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
```

- [ ] **Paso 5: Reemplazar la sección de Docker de `start.bat`**

Todo lo que va desde la línea `echo           RECONSTRUYENDO E INICIANDO DOCKER` hasta el final se reemplaza por el bloque de abajo. La parte de git y la validación de `.env.production` no cambian. Dentro de los bloques `( ... )` no se usan paréntesis en los `echo`, porque cmd los interpreta.

```bat
echo.
echo ======================================================
echo      RESPALDO, MIGRACION E INICIO DE LA APLICACION
echo ======================================================
echo.

echo [2/6] Preparando configuracion...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\preparar-env.ps1"
if errorlevel 1 (
  echo ERROR: No se pudo preparar .env.production.
  pause
  exit /b 1
)

echo [3/6] Respaldando la base de datos...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\respaldar.ps1"
if errorlevel 1 (
  echo ERROR: No se pudo respaldar la base. No se aplico ningun cambio.
  pause
  exit /b 1
)

echo [4/6] Construyendo imagenes...
docker compose -f docker-compose.prod.yml --env-file .env.production --profile herramientas build
if errorlevel 1 (
  echo ERROR: Fallo la construccion de las imagenes. No se aplico ningun cambio a la base.
  pause
  exit /b 1
)

echo [5/6] Aplicando cambios a la base de datos...
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrador
if errorlevel 1 (
  echo ERROR: Fallo la migracion. El respaldo de hoy esta en la carpeta respaldos.
  pause
  exit /b 1
)

echo [6/6] Iniciando la aplicacion...
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --remove-orphans next-app
if errorlevel 1 (
  echo ERROR: Docker Compose fallo al iniciar.
  pause
  exit /b 1
)

echo.
echo ======================================================
echo   PROYECTO EN EJECUCION EN PRODUCCION
echo   Puedes acceder en: http://localhost:3000
echo ======================================================
echo.

echo Liberando espacio en disco en segundo plano...
start /b docker image prune -af --filter "until=24h"

pause
```

Cambiar también el texto de la línea `echo [1/3] Conectando con el repositorio remoto...` a `echo [1/6] Conectando con el repositorio remoto...`.

- [ ] **Paso 6: Ignorar los respaldos y documentar**

Agregar `/respaldos` al final de `.gitignore` y `respaldos` al final de `.dockerignore`. Esto último evita que los datos terminen copiados dentro de la imagen.

Agregar al final de `.env.production.example`:

```env

# Secreto para firmar las sesiones de usuario. start.bat lo genera solo si falta.
# SESION_SECRETO=
```

Agregar al final de `README.md`:

```markdown
## Respaldos y restauración

Cada vez que se ejecuta `start.bat`, antes de aplicar cualquier cambio a la base se genera un respaldo completo en `respaldos\gema-AAAAMMDD-HHMMSS.sql`. Si el respaldo falla, el despliegue se detiene sin tocar la base.

Para restaurar un respaldo (reemplaza los datos actuales por los del archivo):

    mysql -u root -p gema < respaldos\gema-AAAAMMDD-HHMMSS.sql
```

- [ ] **Paso 7: Ensayar el despliegue completo sobre `gema_test`**

Requiere Docker Desktop abierto.

1. Crear `gema_test` como copia de `gema`: mismos comandos que en la tarea 1, paso 1, cambiando `gema_dev` por `gema_test`.
2. Respaldar y redirigir la configuración de producción local:

```bash
cp .env.production .env.production.bak
sed -i -E 's#/gema"#/gema_test"#' .env.production
grep DATABASE_URL .env.production | sed -E 's#(://[^:]+:)[^@]*@#\1****@#'
```

Resultado esperado: la URL termina en `/gema_test"`.

3. Correr los pasos 2 a 6 de `start.bat` a mano (el paso 1 haría `git switch master`). Desde PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\preparar-env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\respaldar.ps1
docker compose -f docker-compose.prod.yml --env-file .env.production --profile herramientas build
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrador
docker compose -f docker-compose.prod.yml --env-file .env.production run --rm migrador
docker compose -f docker-compose.prod.yml --env-file .env.production up -d next-app
docker compose -f docker-compose.prod.yml exec next-app date
```

Resultado esperado:
- `respaldar.ps1` imprime `Respaldo creado: ...\respaldos\gema-....sql`.
- La primera corrida del migrador marca `0_baseline` y la segunda no hace nada.
- `date` muestra la hora de Argentina (`-03`).
- `http://localhost:3000/productos` carga los productos de `gema_test`.

Si `mysqldump` o el migrador fallan con `Access denied for user 'root'@'172.x.x.x'`, el root local solo acepta conexiones desde `localhost`. En ese caso, crear un usuario para el ensayo y usarlo en la URL de `.env.production`:

```sql
CREATE USER 'gema_test'@'%' IDENTIFIED BY 'gema_test_1234';
GRANT ALL ON gema_test.* TO 'gema_test'@'%';
```

4. Verificar los conteos de `gema_test` con la consulta de la tarea 1, paso 1: tienen que coincidir.
5. Restaurar la configuración:

```bash
docker compose -f docker-compose.prod.yml down
mv .env.production.bak .env.production
```

- [ ] **Paso 8: Commit**

```bash
git add Dockerfile docker-compose.prod.yml start.bat .gitignore .dockerignore .env.production.example README.md scripts/respaldar.ps1 scripts/preparar-env.ps1
git commit -m "Despliegue con respaldo obligatorio, migrador en Docker y zona horaria de Argentina

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 3: Modelo `usuarios` y migración aditiva

**Archivos:**
- Modificar: `prisma/schema.prisma`
- Crear: `prisma/migrations/<AAAAMMDDHHMMSS>_usuarios/migration.sql`

**Interfaces:**
- Produce:
  - Modelo Prisma `usuarios` (`id`, `nombre`, `rol`, `claveHash`, `activo`, `intentosFallidos`, `bloqueadoHasta`, `creado`, `ultimoLogin`).
  - Enum `Rol` (`DUENO | GERENTE | EMPLEADO`).
  - `ventas.usuarioId Int?` y `gastos.usuarioId Int?`, con la relación `usuario`.

- [ ] **Paso 1: Editar `prisma/schema.prisma`**

Agregar al final:

```prisma
enum Rol {
  DUENO
  GERENTE
  EMPLEADO
}

model usuarios {
  id               Int       @id @default(autoincrement())
  nombre           String    @unique
  rol              Rol
  claveHash        String
  activo           Boolean   @default(true)
  intentosFallidos Int       @default(0)
  bloqueadoHasta   DateTime? @db.DateTime(3)
  creado           DateTime  @default(now()) @db.DateTime(3)
  ultimoLogin      DateTime? @db.DateTime(3)

  ventas ventas[]
  gastos gastos[]
}
```

En `model gastos`, después de `total Int`, agregar:

```prisma
  usuarioId      Int?

  usuario usuarios? @relation(fields: [usuarioId], references: [id], onDelete: Restrict)
```

En `model ventas`, después de `fecha DateTime @db.DateTime(3)`, agregar:

```prisma
  usuarioId     Int?
```

Y junto a las otras relaciones de `ventas`:

```prisma
  usuario     usuarios?         @relation(fields: [usuarioId], references: [id], onDelete: Restrict)
```

- [ ] **Paso 2: Generar la migración y revisar que solo agregue cosas**

Frenar `npm run dev` si está corriendo, porque bloquea el cliente de Prisma en Windows.

```bash
DB=$(grep '^DATABASE_URL=' .env | sed -E 's/^DATABASE_URL="?([^"]*)"?/\1/')
DIR="prisma/migrations/$(date +%Y%m%d%H%M%S)_usuarios"
mkdir -p "$DIR"
npx prisma migrate diff --from-url "$DB" --to-schema-datamodel prisma/schema.prisma --script > "$DIR/migration.sql"
cat "$DIR/migration.sql"
grep -Eic "drop|modify" "$DIR/migration.sql"
```

Resultado esperado:
- El SQL contiene `ALTER TABLE \`gastos\` ADD COLUMN \`usuarioId\` INTEGER NULL`, lo mismo para `ventas`, `CREATE TABLE \`usuarios\`` con `UNIQUE INDEX \`usuarios_nombre_key\``, y dos `ADD CONSTRAINT ... FOREIGN KEY`.
- El `grep -c` devuelve `0`. Si devuelve otro número, **frenar** y revisar.

- [ ] **Paso 3: Aplicar sobre `gema_dev` y regenerar el cliente**

```bash
node --env-file=.env scripts/migrar.mjs
npx prisma generate
npx prisma migrate status
```

Resultado esperado: se aplica `..._usuarios` y `migrate status` dice `Database schema is up to date!`.

- [ ] **Paso 4: Verificar que no se perdieron datos**

Repetir la consulta de conteos de la tarea 1, paso 1, sobre `gema_dev`. Resultado esperado: los mismos números.

- [ ] **Paso 5: Commit**

```bash
git add prisma/schema.prisma prisma/migrations
git commit -m "Modelo usuarios y usuarioId en ventas y gastos (migración aditiva)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 4: Vitest y tabla de permisos

**Archivos:**
- Modificar: `package.json` (dependencias y script `test`)
- Crear: `vitest.config.ts`, `src/lib/auth/permisos.ts`, `src/lib/auth/permisos.test.ts`

**Interfaces:**
- Produce:
  - `type Rol = "DUENO" | "GERENTE" | "EMPLEADO"`
  - `ROLES: readonly Rol[]`
  - `PERMISOS`
  - `type Accion = keyof typeof PERMISOS`
  - `puede(rol: Rol | null | undefined, accion: Accion): boolean`
  - `tipoDeClave(rol: Rol): "contrasena" | "pin"`
  - `ETIQUETA_ROL: Record<Rol, string>`
  - Este archivo no tiene dependencias, así que se puede importar desde el cliente.

- [ ] **Paso 1: Instalar dependencias y configurar Vitest**

```bash
npm install jose bcryptjs
npm install -D vitest
npm pkg set scripts.test="vitest run"
```

Crear `vitest.config.ts`:

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
```

- [ ] **Paso 2: Escribir la prueba que falla**

`src/lib/auth/permisos.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { PERMISOS, puede, tipoDeClave, type Accion, type Rol } from "./permisos";

const ROLES_ORDEN: Rol[] = ["DUENO", "GERENTE", "EMPLEADO"];

// [DUENO, GERENTE, EMPLEADO], copiado de la tabla 4.1 del spec
const ESPERADO: Record<Accion, [boolean, boolean, boolean]> = {
  "sesion.usar": [true, true, true],
  "catalogo.leer": [true, true, true],
  "catalogo.editar": [true, true, false],
  "productos.leer": [true, true, true],
  "productos.editar": [true, true, true],
  "ventas.leer": [true, true, true],
  "ventas.crear": [true, true, true],
  "ventas.eliminar": [true, true, true],
  "gastos.leer": [true, true, true],
  "gastos.crear": [true, true, true],
  "gastos.editar": [true, true, true],
  "gastos.eliminar": [true, true, true],
  "gastos.sueldos": [true, true, false],
  "gastos.verTodos": [true, true, false],
  "panel.ver": [true, true, false],
  "usuarios.gestionarEmpleados": [true, true, false],
  "usuarios.gestionarTodos": [true, false, false],
  "filtros.porUsuario": [true, false, false],
  "configuracion.editar": [true, false, false],
};

describe("puede", () => {
  for (const [accion, valores] of Object.entries(ESPERADO) as [Accion, boolean[]][]) {
    ROLES_ORDEN.forEach((rol, i) => {
      it(`${rol} ${valores[i] ? "puede" : "no puede"} ${accion}`, () => {
        expect(puede(rol, accion)).toBe(valores[i]);
      });
    });
  }

  it("la tabla de la prueba cubre todas las acciones definidas", () => {
    expect(Object.keys(ESPERADO).sort()).toEqual(Object.keys(PERMISOS).sort());
  });

  it("sin rol no puede nada", () => {
    expect(puede(null, "ventas.leer")).toBe(false);
    expect(puede(undefined, "sesion.usar")).toBe(false);
  });
});

describe("tipoDeClave", () => {
  it("el dueño usa contraseña y el resto PIN", () => {
    expect(tipoDeClave("DUENO")).toBe("contrasena");
    expect(tipoDeClave("GERENTE")).toBe("pin");
    expect(tipoDeClave("EMPLEADO")).toBe("pin");
  });
});
```

- [ ] **Paso 3: Verificar que falla**

Correr: `npm test`
Resultado esperado: FAIL con `Failed to resolve import "./permisos"`.

- [ ] **Paso 4: Implementar `src/lib/auth/permisos.ts`**

```ts
// Tabla única de permisos. Sin dependencias: se usa en la API, el middleware y la interfaz.
export type Rol = "DUENO" | "GERENTE" | "EMPLEADO";

export const ROLES: readonly Rol[] = ["DUENO", "GERENTE", "EMPLEADO"];

const TODOS: readonly Rol[] = ROLES;
const DUENO_Y_GERENTE: readonly Rol[] = ["DUENO", "GERENTE"];
const SOLO_DUENO: readonly Rol[] = ["DUENO"];

export const PERMISOS = {
  "sesion.usar": TODOS,
  "catalogo.leer": TODOS,
  "catalogo.editar": DUENO_Y_GERENTE,
  "productos.leer": TODOS,
  "productos.editar": TODOS,
  "ventas.leer": TODOS,
  "ventas.crear": TODOS,
  "ventas.eliminar": TODOS,
  "gastos.leer": TODOS,
  "gastos.crear": TODOS,
  "gastos.editar": TODOS,
  "gastos.eliminar": TODOS,
  "gastos.sueldos": DUENO_Y_GERENTE,
  "gastos.verTodos": DUENO_Y_GERENTE,
  "panel.ver": DUENO_Y_GERENTE,
  "usuarios.gestionarEmpleados": DUENO_Y_GERENTE,
  "usuarios.gestionarTodos": SOLO_DUENO,
  "filtros.porUsuario": SOLO_DUENO,
  "configuracion.editar": SOLO_DUENO,
} as const satisfies Record<string, readonly Rol[]>;

export type Accion = keyof typeof PERMISOS;

export function puede(rol: Rol | null | undefined, accion: Accion): boolean {
  if (!rol) return false;
  return (PERMISOS[accion] as readonly Rol[]).includes(rol);
}

export function tipoDeClave(rol: Rol): "contrasena" | "pin" {
  return rol === "DUENO" ? "contrasena" : "pin";
}

export const ETIQUETA_ROL: Record<Rol, string> = {
  DUENO: "Dueño",
  GERENTE: "Gerente",
  EMPLEADO: "Empleado",
};
```

- [ ] **Paso 5: Verificar que pasa**

Correr: `npm test`
Resultado esperado: PASS, con 60 pruebas: 19 acciones × 3 roles, más 3.

- [ ] **Paso 6: Commit**

```bash
git add package.json package-lock.json vitest.config.ts src/lib/auth/permisos.ts src/lib/auth/permisos.test.ts
git commit -m "Tabla de permisos por rol y configuración de Vitest

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 5: Claves (validación, hash, bloqueo)

**Archivos:**
- Crear: `src/lib/auth/claves.ts`, `src/lib/auth/claves.test.ts`

**Interfaces:**
- Consume: `Rol` y `tipoDeClave` de `./permisos`.
- Produce:
  - `MAX_INTENTOS = 5`
  - `MINUTOS_BLOQUEO = 5`
  - `validarClave(rol: Rol, clave: unknown): string | null` (devuelve el mensaje de error, o `null` si la clave es válida)
  - `hashearClave(clave: string): Promise<string>`
  - `compararClave(clave: string, hash: string): Promise<boolean>`
  - `estaBloqueado(bloqueadoHasta: Date | null, ahora: Date): boolean`
  - `minutosRestantes(bloqueadoHasta: Date, ahora: Date): number`
  - `registrarFallo(intentosFallidos: number, ahora: Date): { intentosFallidos: number; bloqueadoHasta: Date | null }`
  - `requiereClaveNueva(rolAnterior: Rol, rolNuevo: Rol): boolean`
  - Este archivo es **solo para el servidor**, porque importa `bcryptjs`.

- [ ] **Paso 1: Escribir la prueba que falla**

`src/lib/auth/claves.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  compararClave,
  estaBloqueado,
  hashearClave,
  minutosRestantes,
  registrarFallo,
  requiereClaveNueva,
  validarClave,
} from "./claves";

const AHORA = new Date("2026-10-11T12:00:00Z");
const masMs = (ms: number) => new Date(AHORA.getTime() + ms);

describe("validarClave", () => {
  it("acepta PIN de 4 a 6 dígitos, incluso con ceros a la izquierda", () => {
    expect(validarClave("EMPLEADO", "0123")).toBeNull();
    expect(validarClave("GERENTE", "000000")).toBeNull();
  });
  it("rechaza PIN corto, largo, con letras o vacío", () => {
    expect(validarClave("EMPLEADO", "123")).toBe("El PIN debe tener entre 4 y 6 números");
    expect(validarClave("EMPLEADO", "1234567")).not.toBeNull();
    expect(validarClave("EMPLEADO", "12a4")).not.toBeNull();
    expect(validarClave("EMPLEADO", "")).not.toBeNull();
  });
  it("exige contraseña de al menos 8 caracteres al dueño", () => {
    expect(validarClave("DUENO", "1234")).toBe("La contraseña debe tener al menos 8 caracteres");
    expect(validarClave("DUENO", "abcdefgh")).toBeNull();
  });
  it("rechaza valores que no son texto", () => {
    expect(validarClave("DUENO", undefined)).toBe("La clave es obligatoria");
    expect(validarClave("EMPLEADO", 1234)).toBe("La clave es obligatoria");
  });
});

describe("hashearClave / compararClave", () => {
  it("valida la clave correcta y rechaza otra", async () => {
    const hash = await hashearClave("0123");
    expect(hash).not.toContain("0123");
    expect(await compararClave("0123", hash)).toBe(true);
    expect(await compararClave("123", hash)).toBe(false);
  });
});

describe("registrarFallo", () => {
  it("suma intentos sin bloquear hasta el quinto", () => {
    expect(registrarFallo(0, AHORA)).toEqual({ intentosFallidos: 1, bloqueadoHasta: null });
    expect(registrarFallo(3, AHORA)).toEqual({ intentosFallidos: 4, bloqueadoHasta: null });
  });
  it("al quinto fallo bloquea 5 minutos y reinicia el contador", () => {
    expect(registrarFallo(4, AHORA)).toEqual({ intentosFallidos: 0, bloqueadoHasta: masMs(5 * 60_000) });
  });
});

describe("estaBloqueado", () => {
  it("solo está bloqueado mientras bloqueadoHasta sea futuro", () => {
    expect(estaBloqueado(null, AHORA)).toBe(false);
    expect(estaBloqueado(masMs(1000), AHORA)).toBe(true);
    expect(estaBloqueado(AHORA, AHORA)).toBe(false);
    expect(estaBloqueado(masMs(-1000), AHORA)).toBe(false);
  });
});

describe("minutosRestantes", () => {
  it("redondea hacia arriba y nunca devuelve menos de 1", () => {
    expect(minutosRestantes(masMs(4.5 * 60_000), AHORA)).toBe(5);
    expect(minutosRestantes(masMs(10_000), AHORA)).toBe(1);
  });
});

describe("requiereClaveNueva", () => {
  it("solo cuando cambia el tipo de clave (contraseña <-> PIN)", () => {
    expect(requiereClaveNueva("EMPLEADO", "GERENTE")).toBe(false);
    expect(requiereClaveNueva("EMPLEADO", "DUENO")).toBe(true);
    expect(requiereClaveNueva("DUENO", "GERENTE")).toBe(true);
    expect(requiereClaveNueva("DUENO", "DUENO")).toBe(false);
  });
});
```

- [ ] **Paso 2: Verificar que falla**

Correr: `npm test -- src/lib/auth/claves.test.ts`
Resultado esperado: FAIL con `Failed to resolve import "./claves"`.

- [ ] **Paso 3: Implementar `src/lib/auth/claves.ts`**

```ts
// Solo servidor: usa bcryptjs.
import bcrypt from "bcryptjs";
import { tipoDeClave, type Rol } from "./permisos";

export const MAX_INTENTOS = 5;
export const MINUTOS_BLOQUEO = 5;

export function validarClave(rol: Rol, clave: unknown): string | null {
  if (typeof clave !== "string") return "La clave es obligatoria";
  if (tipoDeClave(rol) === "pin") {
    return /^\d{4,6}$/.test(clave) ? null : "El PIN debe tener entre 4 y 6 números";
  }
  return clave.length >= 8 ? null : "La contraseña debe tener al menos 8 caracteres";
}

export const hashearClave = (clave: string) => bcrypt.hash(clave, 10);

export const compararClave = (clave: string, hash: string) => bcrypt.compare(clave, hash);

export function estaBloqueado(bloqueadoHasta: Date | null, ahora: Date): boolean {
  return bloqueadoHasta !== null && bloqueadoHasta.getTime() > ahora.getTime();
}

export function minutosRestantes(bloqueadoHasta: Date, ahora: Date): number {
  return Math.max(1, Math.ceil((bloqueadoHasta.getTime() - ahora.getTime()) / 60_000));
}

export function registrarFallo(
  intentosFallidos: number,
  ahora: Date
): { intentosFallidos: number; bloqueadoHasta: Date | null } {
  const intentos = intentosFallidos + 1;
  if (intentos >= MAX_INTENTOS) {
    return {
      intentosFallidos: 0,
      bloqueadoHasta: new Date(ahora.getTime() + MINUTOS_BLOQUEO * 60_000),
    };
  }
  return { intentosFallidos: intentos, bloqueadoHasta: null };
}

export function requiereClaveNueva(rolAnterior: Rol, rolNuevo: Rol): boolean {
  return tipoDeClave(rolAnterior) !== tipoDeClave(rolNuevo);
}
```

- [ ] **Paso 4: Verificar que pasa**

Correr: `npm test`
Resultado esperado: PASS en todas las pruebas.

- [ ] **Paso 5: Commit**

```bash
git add src/lib/auth/claves.ts src/lib/auth/claves.test.ts
git commit -m "Validación de PIN y contraseña, hash y bloqueo por intentos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 6: Sesión firmada en cookie

**Archivos:**
- Crear: `src/lib/auth/sesion.ts`, `src/lib/auth/sesion.test.ts`

**Interfaces:**
- Consume: `Rol` y `ROLES` de `./permisos`.
- Produce:
  - `COOKIE_SESION = "gema_sesion"`
  - `DURACION_SESION_SEG = 43200`
  - `interface DatosSesion { id: number; rol: Rol }`
  - `secretoSesion(): string` (lee `process.env.SESION_SECRETO`)
  - `firmarSesion(datos: DatosSesion, secreto: string, ahora?: Date): Promise<string>`
  - `verificarSesion(token: string | undefined, secreto: string, ahora?: Date): Promise<DatosSesion | null>`
  - `cookieSesion(token: string): string`
  - `cookieBorrada(): string`
  - Este archivo no usa APIs de Node, así que lo puede importar el middleware.

- [ ] **Paso 1: Escribir la prueba que falla**

`src/lib/auth/sesion.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { cookieBorrada, cookieSesion, firmarSesion, verificarSesion } from "./sesion";

const SECRETO = "s".repeat(40);
const AHORA = new Date("2026-10-11T08:00:00Z");
const masSeg = (s: number) => new Date(AHORA.getTime() + s * 1000);

describe("firmarSesion / verificarSesion", () => {
  it("devuelve id y rol de un token válido", async () => {
    const token = await firmarSesion({ id: 7, rol: "GERENTE" }, SECRETO, AHORA);
    expect(await verificarSesion(token, SECRETO, masSeg(60))).toEqual({ id: 7, rol: "GERENTE" });
  });

  it("sigue válido a las 11:59 h y vence a las 12 h", async () => {
    const token = await firmarSesion({ id: 1, rol: "DUENO" }, SECRETO, AHORA);
    expect(await verificarSesion(token, SECRETO, masSeg(12 * 3600 - 60))).not.toBeNull();
    expect(await verificarSesion(token, SECRETO, masSeg(12 * 3600 + 1))).toBeNull();
  });

  it("rechaza tokens firmados con otro secreto, alterados o ausentes", async () => {
    const token = await firmarSesion({ id: 1, rol: "DUENO" }, SECRETO, AHORA);
    expect(await verificarSesion(token, "o".repeat(40), AHORA)).toBeNull();
    expect(await verificarSesion(token.slice(0, -2) + "xx", SECRETO, AHORA)).toBeNull();
    expect(await verificarSesion(undefined, SECRETO, AHORA)).toBeNull();
    expect(await verificarSesion("basura", SECRETO, AHORA)).toBeNull();
  });

  it("no firma con un secreto corto", async () => {
    await expect(firmarSesion({ id: 1, rol: "DUENO" }, "corto", AHORA)).rejects.toThrow("SESION_SECRETO");
  });

  it("con secreto corto o vacío, verificar devuelve null", async () => {
    const token = await firmarSesion({ id: 1, rol: "DUENO" }, SECRETO, AHORA);
    expect(await verificarSesion(token, "", AHORA)).toBeNull();
  });
});

describe("cookies", () => {
  it("la cookie de sesión es httpOnly, Lax y dura 12 h", () => {
    const c = cookieSesion("TOKEN");
    expect(c).toContain("gema_sesion=TOKEN");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Path=/");
    expect(c).toContain("Max-Age=43200");
  });
  it("la cookie borrada vence inmediatamente", () => {
    expect(cookieBorrada()).toContain("gema_sesion=;");
    expect(cookieBorrada()).toContain("Max-Age=0");
  });
});
```

- [ ] **Paso 2: Verificar que falla**

Correr: `npm test -- src/lib/auth/sesion.test.ts`
Resultado esperado: FAIL con `Failed to resolve import "./sesion"`.

- [ ] **Paso 3: Implementar `src/lib/auth/sesion.ts`**

```ts
import { SignJWT, jwtVerify } from "jose";
import { ROLES, type Rol } from "./permisos";

export const COOKIE_SESION = "gema_sesion";
export const DURACION_SESION_SEG = 12 * 60 * 60;

export interface DatosSesion {
  id: number;
  rol: Rol;
}

export function secretoSesion(): string {
  return process.env.SESION_SECRETO ?? "";
}

function claveDeFirma(secreto: string): Uint8Array {
  if (!secreto || secreto.length < 32) {
    throw new Error("SESION_SECRETO falta o tiene menos de 32 caracteres");
  }
  return new TextEncoder().encode(secreto);
}

export async function firmarSesion(datos: DatosSesion, secreto: string, ahora = new Date()): Promise<string> {
  const iat = Math.floor(ahora.getTime() / 1000);
  return new SignJWT({ rol: datos.rol })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(datos.id))
    .setIssuedAt(iat)
    .setExpirationTime(iat + DURACION_SESION_SEG)
    .sign(claveDeFirma(secreto));
}

export async function verificarSesion(
  token: string | undefined,
  secreto: string,
  ahora = new Date()
): Promise<DatosSesion | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, claveDeFirma(secreto), {
      algorithms: ["HS256"],
      currentDate: ahora,
    });
    const id = Number(payload.sub);
    const rol = payload.rol as Rol;
    if (!Number.isInteger(id) || !ROLES.includes(rol)) return null;
    return { id, rol };
  } catch {
    return null;
  }
}

export function cookieSesion(token: string): string {
  return `${COOKIE_SESION}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DURACION_SESION_SEG}`;
}

export function cookieBorrada(): string {
  return `${COOKIE_SESION}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
```

- [ ] **Paso 4: Verificar que pasa**

Correr: `npm test`
Resultado esperado: PASS en todas las pruebas.

- [ ] **Paso 5: Commit**

```bash
git add src/lib/auth/sesion.ts src/lib/auth/sesion.test.ts
git commit -m "Sesión JWT de 12 h en cookie httpOnly

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 7: Envoltorio `conPermiso` para la API

**Archivos:**
- Crear: `src/lib/auth/crearConPermiso.ts`, `src/lib/auth/crearConPermiso.test.ts`, `src/lib/auth/conPermiso.ts`

**Interfaces:**
- Consume: `puede` y `Accion` (tarea 4); `COOKIE_SESION`, `verificarSesion` y `secretoSesion` (tarea 6).
- Produce:
  - `interface UsuarioSesion { id: number; nombre: string; rol: Rol }`
  - `type ReqConUsuario = NextApiRequest & { usuario: UsuarioSesion }`
  - `type AccionesPorMetodo = Partial<Record<"GET" | "POST" | "PUT" | "DELETE", Accion>>`
  - `crearConPermiso(deps)`, una fábrica que recibe las dependencias para poder probarla.
  - `conPermiso(acciones: AccionesPorMetodo, handler)`, la instancia real (con Prisma) que usan todas las rutas.
- Respuestas: método no mapeado → 405; sin sesión o con usuario inactivo → 401; rol sin permiso → 403. **El rol se toma de la base, no del token.**

- [ ] **Paso 1: Escribir la prueba que falla**

`src/lib/auth/crearConPermiso.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";
import { crearConPermiso, type UsuarioSesion } from "./crearConPermiso";
import { firmarSesion } from "./sesion";

const SECRETO = "s".repeat(40);

function crearRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    headers: {} as Record<string, unknown>,
    status(c: number) { res.statusCode = c; return res; },
    json(b: unknown) { res.body = b; return res; },
    setHeader(k: string, v: unknown) { res.headers[k] = v; return res; },
  };
  return res;
}

function crearReq(method: string, token?: string) {
  return { method, cookies: token ? { gema_sesion: token } : {} } as unknown as NextApiRequest;
}

function preparar(usuarioEnBase: UsuarioSesion | null) {
  const buscarUsuarioActivo = vi.fn(async () => usuarioEnBase);
  const conPermiso = crearConPermiso({ secreto: () => SECRETO, buscarUsuarioActivo });
  const handler = vi.fn((_req, res: NextApiResponse) => res.status(200).json({ ok: true }));
  return { conPermiso, handler, buscarUsuarioActivo };
}

const EMPLEADO: UsuarioSesion = { id: 3, nombre: "Ana", rol: "EMPLEADO" };

describe("conPermiso", () => {
  it("responde 405 si el método no está mapeado", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("DELETE"), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(405);
    expect(handler).not.toHaveBeenCalled();
  });

  it("responde 401 sin cookie o con cookie inválida", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const res1 = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET"), res1 as unknown as NextApiResponse);
    const res2 = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET", "basura"), res2 as unknown as NextApiResponse);
    expect(res1.statusCode).toBe(401);
    expect(res2.statusCode).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("responde 401 si el usuario fue desactivado aunque la cookie siga vigente", async () => {
    const { conPermiso, handler, buscarUsuarioActivo } = preparar(null);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO" }, SECRETO);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(crearReq("GET", token), res as unknown as NextApiResponse);
    expect(buscarUsuarioActivo).toHaveBeenCalledWith(3);
    expect(res.statusCode).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("responde 403 si el rol no tiene permiso", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO" }, SECRETO);
    const res = crearRes();
    await conPermiso({ POST: "catalogo.editar" }, handler)(crearReq("POST", token), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it("usa el rol actual de la base, no el del token", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const token = await firmarSesion({ id: 3, rol: "DUENO" }, SECRETO);
    const res = crearRes();
    await conPermiso({ GET: "usuarios.gestionarTodos" }, handler)(crearReq("GET", token), res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(403);
  });

  it("llama al handler con req.usuario cuando todo está bien", async () => {
    const { conPermiso, handler } = preparar(EMPLEADO);
    const token = await firmarSesion({ id: 3, rol: "EMPLEADO" }, SECRETO);
    const req = crearReq("GET", token);
    const res = crearRes();
    await conPermiso({ GET: "ventas.leer" }, handler)(req, res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(200);
    expect(handler).toHaveBeenCalledOnce();
    expect((req as unknown as { usuario: UsuarioSesion }).usuario).toEqual(EMPLEADO);
  });
});
```

- [ ] **Paso 2: Verificar que falla**

Correr: `npm test -- src/lib/auth/crearConPermiso.test.ts`
Resultado esperado: FAIL con `Failed to resolve import "./crearConPermiso"`.

- [ ] **Paso 3: Implementar `src/lib/auth/crearConPermiso.ts`**

```ts
import type { NextApiRequest, NextApiResponse } from "next";
import { puede, type Accion, type Rol } from "./permisos";
import { COOKIE_SESION, verificarSesion } from "./sesion";

export interface UsuarioSesion {
  id: number;
  nombre: string;
  rol: Rol;
}

export type ReqConUsuario = NextApiRequest & { usuario: UsuarioSesion };

type Metodo = "GET" | "POST" | "PUT" | "DELETE";
export type AccionesPorMetodo = Partial<Record<Metodo, Accion>>;
type Handler = (req: ReqConUsuario, res: NextApiResponse) => unknown | Promise<unknown>;

export interface DependenciasPermiso {
  secreto: () => string;
  buscarUsuarioActivo: (id: number) => Promise<UsuarioSesion | null>;
}

export function crearConPermiso(deps: DependenciasPermiso) {
  return function conPermiso(acciones: AccionesPorMetodo, handler: Handler) {
    return async function manejar(req: NextApiRequest, res: NextApiResponse) {
      const accion = acciones[req.method as Metodo];
      if (!accion) {
        res.setHeader("Allow", Object.keys(acciones));
        return res.status(405).json({ error: `Método ${req.method} no permitido` });
      }
      const sesion = await verificarSesion(req.cookies?.[COOKIE_SESION], deps.secreto());
      if (!sesion) return res.status(401).json({ error: "Sesión no válida" });
      const usuario = await deps.buscarUsuarioActivo(sesion.id);
      if (!usuario) return res.status(401).json({ error: "Sesión no válida" });
      if (!puede(usuario.rol, accion)) {
        return res.status(403).json({ error: "No tenés permiso para realizar esta acción" });
      }
      (req as ReqConUsuario).usuario = usuario;
      return handler(req as ReqConUsuario, res);
    };
  };
}
```

- [ ] **Paso 4: Implementar `src/lib/auth/conPermiso.ts`**

```ts
import { prisma } from "@/lib/prisma";
import { crearConPermiso } from "./crearConPermiso";
import { secretoSesion } from "./sesion";

export type { ReqConUsuario, UsuarioSesion } from "./crearConPermiso";

export const conPermiso = crearConPermiso({
  secreto: secretoSesion,
  buscarUsuarioActivo: (id) =>
    prisma.usuarios.findFirst({
      where: { id, activo: true },
      select: { id: true, nombre: true, rol: true },
    }),
});
```

- [ ] **Paso 5: Verificar pruebas y tipos**

```bash
npm test
npx tsc --noEmit 2>&1 | grep -c "error TS"
```

Resultado esperado: PASS, y el conteo de `tsc` sigue en `4`.

- [ ] **Paso 6: Commit**

```bash
git add src/lib/auth/crearConPermiso.ts src/lib/auth/crearConPermiso.test.ts src/lib/auth/conPermiso.ts
git commit -m "Envoltorio conPermiso: 401 sin sesión o usuario inactivo, 403 sin permiso

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 8: Reglas de gestión de usuarios y esquemas de entrada

**Archivos:**
- Crear: `src/lib/auth/reglasUsuarios.ts`, `src/lib/auth/reglasUsuarios.test.ts`, `src/types/usuariosSchemas.ts`

**Interfaces:**
- Consume: `puede` y `Rol` (tarea 4).
- Produce:
  - `puedeGestionar(actor: Rol, rolObjetivo: Rol): boolean`
  - `dejaSinDueno(p: { rolActual: Rol; activoActual: boolean; rolNuevo: Rol; activoNuevo: boolean; otrosDuenosActivos: number }): boolean`
  - `validarSetup(cantidadUsuarios: number): string | null`
  - Esquemas zod: `RolEnum`, `crearUsuarioSchema`, `editarUsuarioSchema`, `loginSchema`, `setupSchema`, `cambiarClaveSchema`

- [ ] **Paso 1: Escribir la prueba que falla**

`src/lib/auth/reglasUsuarios.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { dejaSinDueno, puedeGestionar, validarSetup } from "./reglasUsuarios";

describe("puedeGestionar", () => {
  it("el dueño gestiona cualquier rol", () => {
    expect(puedeGestionar("DUENO", "DUENO")).toBe(true);
    expect(puedeGestionar("DUENO", "GERENTE")).toBe(true);
    expect(puedeGestionar("DUENO", "EMPLEADO")).toBe(true);
  });
  it("el gerente solo gestiona empleados", () => {
    expect(puedeGestionar("GERENTE", "EMPLEADO")).toBe(true);
    expect(puedeGestionar("GERENTE", "GERENTE")).toBe(false);
    expect(puedeGestionar("GERENTE", "DUENO")).toBe(false);
  });
  it("el empleado no gestiona a nadie", () => {
    expect(puedeGestionar("EMPLEADO", "EMPLEADO")).toBe(false);
  });
});

describe("dejaSinDueno", () => {
  const base = { rolActual: "DUENO" as const, activoActual: true, rolNuevo: "DUENO" as const, activoNuevo: true };
  it("bloquea desactivar o cambiar de rol al último dueño activo", () => {
    expect(dejaSinDueno({ ...base, activoNuevo: false, otrosDuenosActivos: 0 })).toBe(true);
    expect(dejaSinDueno({ ...base, rolNuevo: "GERENTE", otrosDuenosActivos: 0 })).toBe(true);
  });
  it("lo permite si queda otro dueño activo", () => {
    expect(dejaSinDueno({ ...base, activoNuevo: false, otrosDuenosActivos: 1 })).toBe(false);
  });
  it("no aplica a quien no era dueño activo", () => {
    expect(dejaSinDueno({ ...base, rolActual: "GERENTE", rolNuevo: "GERENTE", activoNuevo: false, otrosDuenosActivos: 0 })).toBe(false);
    expect(dejaSinDueno({ ...base, activoActual: false, activoNuevo: false, otrosDuenosActivos: 0 })).toBe(false);
  });
  it("editar el nombre del único dueño no lo deja sin dueño", () => {
    expect(dejaSinDueno({ ...base, otrosDuenosActivos: 0 })).toBe(false);
  });
});

describe("validarSetup", () => {
  it("solo permite el setup si no hay usuarios", () => {
    expect(validarSetup(0)).toBeNull();
    expect(validarSetup(1)).toBe("La configuración inicial ya fue realizada");
  });
});
```

- [ ] **Paso 2: Verificar que falla**

Correr: `npm test -- src/lib/auth/reglasUsuarios.test.ts`
Resultado esperado: FAIL con `Failed to resolve import "./reglasUsuarios"`.

- [ ] **Paso 3: Implementar `src/lib/auth/reglasUsuarios.ts`**

```ts
import { puede, type Rol } from "./permisos";

export function puedeGestionar(actor: Rol, rolObjetivo: Rol): boolean {
  if (puede(actor, "usuarios.gestionarTodos")) return true;
  return puede(actor, "usuarios.gestionarEmpleados") && rolObjetivo === "EMPLEADO";
}

export function dejaSinDueno(p: {
  rolActual: Rol;
  activoActual: boolean;
  rolNuevo: Rol;
  activoNuevo: boolean;
  otrosDuenosActivos: number;
}): boolean {
  const eraDuenoActivo = p.rolActual === "DUENO" && p.activoActual;
  const sigueDuenoActivo = p.rolNuevo === "DUENO" && p.activoNuevo;
  return eraDuenoActivo && !sigueDuenoActivo && p.otrosDuenosActivos === 0;
}

export function validarSetup(cantidadUsuarios: number): string | null {
  return cantidadUsuarios > 0 ? "La configuración inicial ya fue realizada" : null;
}
```

- [ ] **Paso 4: Crear `src/types/usuariosSchemas.ts`**

```ts
import { z } from "zod";

export const RolEnum = z.enum(["DUENO", "GERENTE", "EMPLEADO"]);

const nombre = z.string().trim().min(1, "El nombre es obligatorio").max(50);

export const crearUsuarioSchema = z.object({
  nombre,
  rol: RolEnum,
  clave: z.string(),
});

export const editarUsuarioSchema = z.object({
  nombre: nombre.optional(),
  rol: RolEnum.optional(),
  clave: z.string().optional(),
  activo: z.boolean().optional(),
});

export const loginSchema = z.object({
  usuarioId: z.number().int().positive(),
  clave: z.string().min(1),
});

export const setupSchema = z.object({
  nombre,
  clave: z.string(),
});

export const cambiarClaveSchema = z.object({
  claveActual: z.string().min(1),
  claveNueva: z.string(),
});
```

- [ ] **Paso 5: Verificar que pasa**

Correr: `npm test`
Resultado esperado: PASS en todas las pruebas.

- [ ] **Paso 6: Commit**

```bash
git add src/lib/auth/reglasUsuarios.ts src/lib/auth/reglasUsuarios.test.ts src/types/usuariosSchemas.ts
git commit -m "Reglas de gestión de usuarios: gerente solo empleados, siempre un dueño activo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 9: Endpoints de autenticación (setup, login, logout, yo, cambiar clave)

**Archivos:**
- Crear:
  - `src/pages/api/auth/usuarios.ts`
  - `src/pages/api/auth/login.ts`
  - `src/pages/api/auth/logout.ts`
  - `src/pages/api/auth/yo.ts`
  - `src/pages/api/auth/setup.ts`
  - `src/pages/api/usuarios/yo/clave.ts`
- Modificar (local, no se commitea): `.env.local`, para agregar `SESION_SECRETO`

**Interfaces:**
- Consume: tareas 5, 6, 7 y 8.
- Produce estos endpoints (todas las respuestas de error tienen la forma `{ error: string }`):

| Método y ruta | Acceso | Respuestas |
|---|---|---|
| `GET /api/auth/usuarios` | Público | `[{ id, nombre, rol }]` de los usuarios activos, ordenados por rol y nombre |
| `POST /api/auth/login` | Público | Recibe `{ usuarioId, clave }`. 200 con `{ id, nombre, rol }` y setea la cookie; 401 si la clave es incorrecta (indica cuántos intentos quedan); 423 si el usuario está bloqueado |
| `POST /api/auth/logout` | Público | 200 y borra la cookie |
| `GET /api/auth/yo` | Con sesión | `{ id, nombre, rol }` |
| `GET /api/auth/setup` | Público | `{ necesitaSetup: boolean }` |
| `POST /api/auth/setup` | Público | Recibe `{ nombre, clave }`. 201 con el dueño creado y la sesión iniciada; 409 si ya existen usuarios |
| `PUT /api/usuarios/yo/clave` | Con sesión | Recibe `{ claveActual, claveNueva }`. 200, o 400 si la clave actual es incorrecta o la nueva no es válida |

- [ ] **Paso 1: Agregar `SESION_SECRETO` al `.env.local` de desarrollo**

```bash
echo "SESION_SECRETO=$(node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))")" >> .env.local
grep -c SESION_SECRETO .env.local
```

Resultado esperado: `1`.

- [ ] **Paso 2: Crear `src/pages/api/auth/usuarios.ts`**

```ts
import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.setHeader("Allow", ["GET"]);
    return res.status(405).json({ error: "Método no permitido" });
  }
  try {
    const usuarios = await prisma.usuarios.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, rol: true },
      orderBy: [{ rol: "asc" }, { nombre: "asc" }],
    });
    return res.status(200).json(usuarios);
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}
```

- [ ] **Paso 3: Crear `src/pages/api/auth/login.ts`**

```ts
import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import {
  compararClave,
  estaBloqueado,
  MAX_INTENTOS,
  MINUTOS_BLOQUEO,
  minutosRestantes,
  registrarFallo,
} from "@/lib/auth/claves";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { loginSchema } from "@/types/usuariosSchemas";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Método no permitido" });
  }
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });

  try {
    const ahora = new Date();
    const usuario = await prisma.usuarios.findFirst({ where: { id: parsed.data.usuarioId, activo: true } });
    if (!usuario) return res.status(401).json({ error: "Usuario no encontrado" });

    if (usuario.bloqueadoHasta && estaBloqueado(usuario.bloqueadoHasta, ahora)) {
      return res.status(423).json({
        error: `Usuario bloqueado, reintentá en ${minutosRestantes(usuario.bloqueadoHasta, ahora)} minutos`,
      });
    }

    const correcta = await compararClave(parsed.data.clave, usuario.claveHash);
    if (!correcta) {
      const fallo = registrarFallo(usuario.intentosFallidos, ahora);
      await prisma.usuarios.update({ where: { id: usuario.id }, data: fallo });
      if (fallo.bloqueadoHasta) {
        return res.status(423).json({ error: `Usuario bloqueado, reintentá en ${MINUTOS_BLOQUEO} minutos` });
      }
      return res.status(401).json({
        error: `Clave incorrecta (quedan ${MAX_INTENTOS - fallo.intentosFallidos} intentos)`,
      });
    }

    await prisma.usuarios.update({
      where: { id: usuario.id },
      data: { intentosFallidos: 0, bloqueadoHasta: null, ultimoLogin: ahora },
    });
    const token = await firmarSesion({ id: usuario.id, rol: usuario.rol }, secretoSesion(), ahora);
    res.setHeader("Set-Cookie", cookieSesion(token));
    return res.status(200).json({ id: usuario.id, nombre: usuario.nombre, rol: usuario.rol });
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}
```

- [ ] **Paso 4: Crear `logout.ts` y `yo.ts`**

`src/pages/api/auth/logout.ts`:

```ts
import { NextApiRequest, NextApiResponse } from "next";
import { cookieBorrada } from "@/lib/auth/sesion";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", ["POST"]);
    return res.status(405).json({ error: "Método no permitido" });
  }
  res.setHeader("Set-Cookie", cookieBorrada());
  return res.status(200).json({ ok: true });
}
```

`src/pages/api/auth/yo.ts`:

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";

export default conPermiso({ GET: "sesion.usar" }, (req: ReqConUsuario, res: NextApiResponse) =>
  res.status(200).json(req.usuario)
);
```

- [ ] **Paso 5: Crear `src/pages/api/auth/setup.ts`**

```ts
import { NextApiRequest, NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { hashearClave, validarClave } from "@/lib/auth/claves";
import { validarSetup } from "@/lib/auth/reglasUsuarios";
import { cookieSesion, firmarSesion, secretoSesion } from "@/lib/auth/sesion";
import { setupSchema } from "@/types/usuariosSchemas";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    switch (req.method) {
      case "GET": {
        const cantidad = await prisma.usuarios.count();
        return res.status(200).json({ necesitaSetup: cantidad === 0 });
      }
      case "POST": {
        const parsed = setupSchema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
        const errorClave = validarClave("DUENO", parsed.data.clave);
        if (errorClave) return res.status(400).json({ error: errorClave });

        const claveHash = await hashearClave(parsed.data.clave);
        const creado = await prisma.$transaction(async (tx) => {
          if (validarSetup(await tx.usuarios.count())) return null;
          return tx.usuarios.create({
            data: { nombre: parsed.data.nombre, rol: "DUENO", claveHash, ultimoLogin: new Date() },
            select: { id: true, nombre: true, rol: true },
          });
        });
        if (!creado) return res.status(409).json({ error: "La configuración inicial ya fue realizada" });

        const token = await firmarSesion({ id: creado.id, rol: creado.rol }, secretoSesion());
        res.setHeader("Set-Cookie", cookieSesion(token));
        return res.status(201).json(creado);
      }
      default:
        res.setHeader("Allow", ["GET", "POST"]);
        return res.status(405).json({ error: "Método no permitido" });
    }
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}
```

- [ ] **Paso 6: Crear `src/pages/api/usuarios/yo/clave.ts`**

```ts
import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { compararClave, hashearClave, validarClave } from "@/lib/auth/claves";
import { cambiarClaveSchema } from "@/types/usuariosSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const parsed = cambiarClaveSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
  try {
    const usuario = await prisma.usuarios.findUniqueOrThrow({ where: { id: req.usuario.id } });
    if (!(await compararClave(parsed.data.claveActual, usuario.claveHash))) {
      return res.status(400).json({ error: "La clave actual no es correcta" });
    }
    const errorClave = validarClave(usuario.rol, parsed.data.claveNueva);
    if (errorClave) return res.status(400).json({ error: errorClave });
    await prisma.usuarios.update({
      where: { id: usuario.id },
      data: { claveHash: await hashearClave(parsed.data.claveNueva) },
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ PUT: "sesion.usar" }, handler);
```

- [ ] **Paso 7: Probar con curl contra el servidor de desarrollo**

Levantar `npm run dev` en segundo plano. Usar `C="<scratchpad>/c-dueno.txt"` como archivo de cookies.

```bash
curl -s localhost:3000/api/auth/setup
curl -s -c "$C" -H "Content-Type: application/json" -d '{"nombre":"Dueño Prueba","clave":"dueno1234"}' localhost:3000/api/auth/setup
curl -s -H "Content-Type: application/json" -d '{"nombre":"Otro","clave":"dueno1234"}' localhost:3000/api/auth/setup
curl -s -b "$C" localhost:3000/api/auth/yo
curl -s localhost:3000/api/auth/yo
curl -s -b "$C" -X PUT -H "Content-Type: application/json" -d '{"claveActual":"mala","claveNueva":"nueva12345"}' localhost:3000/api/usuarios/yo/clave
curl -s -X POST -c "$C" localhost:3000/api/auth/logout; curl -s -b "$C" localhost:3000/api/auth/yo
```

Resultado esperado, en orden:
1. `{"necesitaSetup":true}`
2. `{"id":1,"nombre":"Dueño Prueba","rol":"DUENO"}`
3. `{"error":"La configuración inicial ya fue realizada"}`
4. `{"id":1,"nombre":"Dueño Prueba","rol":"DUENO"}`
5. `{"error":"Sesión no válida"}`
6. `{"error":"La clave actual no es correcta"}`
7. `{"ok":true}` y luego `{"error":"Sesión no válida"}`

El bloqueo se prueba en la tarea 10, cuando ya existe un usuario con PIN.

- [ ] **Paso 8: Verificar tipos, lint y pruebas**

```bash
npm test
npx tsc --noEmit 2>&1 | grep -c "error TS"
npx eslint src --quiet 2>&1 | tail -1
```

Resultado esperado: PASS, `4` y `✖ 20 problems`.

- [ ] **Paso 9: Commit**

```bash
git add src/pages/api/auth src/pages/api/usuarios/yo
git commit -m "Endpoints de setup inicial, login con bloqueo, logout, sesión actual y cambio de clave

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 10: Endpoints de gestión de usuarios

**Archivos:**
- Crear: `src/pages/api/usuarios/index.ts`, `src/pages/api/usuarios/[id].ts`

**Interfaces:**
- Consume: `conPermiso` (tarea 7); `puedeGestionar` y `dejaSinDueno` (tarea 8); `validarClave`, `hashearClave` y `requiereClaveNueva` (tarea 5).
- Produce:

| Método y ruta | Acceso | Respuestas |
|---|---|---|
| `GET /api/usuarios` | Dueño y gerente | `[{ id, nombre, rol, activo, creado, ultimoLogin }]`. El gerente solo recibe empleados |
| `POST /api/usuarios` | Dueño y gerente | Recibe `{ nombre, rol, clave }`. 201; 400 si la clave no es válida; 403 si el rol no está permitido; 409 si el nombre ya existe |
| `PUT /api/usuarios/:id` | Dueño y gerente | Recibe `{ nombre?, rol?, clave?, activo? }`. 200; 400; 403; 404; 409 si deja sin dueño o el nombre está repetido |

- [ ] **Paso 1: Crear `src/pages/api/usuarios/index.ts`**

```ts
import { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { hashearClave, validarClave } from "@/lib/auth/claves";
import { puede } from "@/lib/auth/permisos";
import { puedeGestionar } from "@/lib/auth/reglasUsuarios";
import { crearUsuarioSchema } from "@/types/usuariosSchemas";

export const SELECT_USUARIO = {
  id: true,
  nombre: true,
  rol: true,
  activo: true,
  creado: true,
  ultimoLogin: true,
} as const;

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    switch (req.method) {
      case "GET": {
        const where = puede(req.usuario.rol, "usuarios.gestionarTodos") ? {} : { rol: "EMPLEADO" as const };
        const usuarios = await prisma.usuarios.findMany({
          where,
          select: SELECT_USUARIO,
          orderBy: [{ activo: "desc" }, { rol: "asc" }, { nombre: "asc" }],
        });
        return res.status(200).json(usuarios);
      }
      case "POST": {
        const parsed = crearUsuarioSchema.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
        const { nombre, rol, clave } = parsed.data;
        if (!puedeGestionar(req.usuario.rol, rol)) {
          return res.status(403).json({ error: "No tenés permiso para crear usuarios con ese rol" });
        }
        const errorClave = validarClave(rol, clave);
        if (errorClave) return res.status(400).json({ error: errorClave });
        const creado = await prisma.usuarios.create({
          data: { nombre, rol, claveHash: await hashearClave(clave) },
          select: SELECT_USUARIO,
        });
        return res.status(201).json(creado);
      }
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe un usuario con ese nombre" });
    }
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ GET: "usuarios.gestionarEmpleados", POST: "usuarios.gestionarEmpleados" }, handler);
```

- [ ] **Paso 2: Crear `src/pages/api/usuarios/[id].ts`**

```ts
import { NextApiResponse } from "next";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { hashearClave, requiereClaveNueva, validarClave } from "@/lib/auth/claves";
import { dejaSinDueno, puedeGestionar } from "@/lib/auth/reglasUsuarios";
import { editarUsuarioSchema } from "@/types/usuariosSchemas";
import { SELECT_USUARIO } from "./index";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = Number(req.query.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: "ID inválido" });
  const parsed = editarUsuarioSchema.safeParse(req.body ?? {});
  if (!parsed.success) return res.status(400).json({ error: "Datos inválidos" });
  const datos = parsed.data;

  try {
    const objetivo = await prisma.usuarios.findUnique({ where: { id } });
    if (!objetivo) return res.status(404).json({ error: "Usuario no encontrado" });

    const rolNuevo = datos.rol ?? objetivo.rol;
    const activoNuevo = datos.activo ?? objetivo.activo;
    if (!puedeGestionar(req.usuario.rol, objetivo.rol) || !puedeGestionar(req.usuario.rol, rolNuevo)) {
      return res.status(403).json({ error: "No tenés permiso para modificar este usuario" });
    }
    if (requiereClaveNueva(objetivo.rol, rolNuevo) && !datos.clave) {
      return res.status(400).json({ error: "Al cambiar a este rol hay que cargar una clave nueva" });
    }
    if (datos.clave !== undefined && datos.clave !== "") {
      const errorClave = validarClave(rolNuevo, datos.clave);
      if (errorClave) return res.status(400).json({ error: errorClave });
    }

    const otrosDuenosActivos = await prisma.usuarios.count({
      where: { rol: "DUENO", activo: true, NOT: { id } },
    });
    if (
      dejaSinDueno({
        rolActual: objetivo.rol,
        activoActual: objetivo.activo,
        rolNuevo,
        activoNuevo,
        otrosDuenosActivos,
      })
    ) {
      return res.status(409).json({ error: "Tiene que quedar al menos un dueño activo" });
    }

    const actualizado = await prisma.usuarios.update({
      where: { id },
      data: {
        nombre: datos.nombre,
        rol: rolNuevo,
        activo: activoNuevo,
        ...(datos.clave
          ? { claveHash: await hashearClave(datos.clave), intentosFallidos: 0, bloqueadoHasta: null }
          : {}),
      },
      select: SELECT_USUARIO,
    });
    return res.status(200).json(actualizado);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return res.status(409).json({ error: "Ya existe un usuario con ese nombre" });
    }
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ PUT: "usuarios.gestionarEmpleados" }, handler);
```

- [ ] **Paso 3: Probar con curl (incluye el riesgo 2 y el bloqueo)**

Con `npm run dev` corriendo y cookies en el scratchpad (`CD` para el dueño, `CG` para el gerente, `CE` para el empleado):

```bash
J="Content-Type: application/json"
curl -s -c "$CD" -H "$J" -d '{"usuarioId":1,"clave":"nueva12345"}' localhost:3000/api/auth/login
curl -s -b "$CD" -H "$J" -d '{"nombre":"Gerente Prueba","rol":"GERENTE","clave":"1111"}' localhost:3000/api/usuarios
curl -s -b "$CD" -H "$J" -d '{"nombre":"Empleado Prueba","rol":"EMPLEADO","clave":"0123"}' localhost:3000/api/usuarios
curl -s -b "$CD" -H "$J" -d '{"nombre":"Empleado Prueba","rol":"EMPLEADO","clave":"9999"}' localhost:3000/api/usuarios
curl -s -b "$CD" -X PUT -H "$J" -d '{"activo":false}' localhost:3000/api/usuarios/1
# Gerente
curl -s -c "$CG" -H "$J" -d '{"usuarioId":2,"clave":"1111"}' localhost:3000/api/auth/login
curl -s -b "$CG" localhost:3000/api/usuarios
curl -s -b "$CG" -X PUT -H "$J" -d '{"rol":"GERENTE"}' localhost:3000/api/usuarios/3
curl -s -b "$CG" -X PUT -H "$J" -d '{"nombre":"X"}' localhost:3000/api/usuarios/1
curl -s -b "$CG" -H "$J" -d '{"nombre":"Otro Gerente","rol":"GERENTE","clave":"2222"}' localhost:3000/api/usuarios
# Empleado: PIN con cero a la izquierda y bloqueo
curl -s -c "$CE" -H "$J" -d '{"usuarioId":3,"clave":"0123"}' localhost:3000/api/auth/login
curl -s -b "$CE" localhost:3000/api/usuarios
for i in 1 2 3 4 5; do curl -s -H "$J" -d '{"usuarioId":3,"clave":"9999"}' localhost:3000/api/auth/login; echo; done
curl -s -H "$J" -d '{"usuarioId":3,"clave":"0123"}' localhost:3000/api/auth/login
```

Resultado esperado, en orden:
1. 200 con el dueño.
2. y 3. 201: `id` 2 (gerente) e `id` 3 (empleado).
4. `Ya existe un usuario con ese nombre`
5. `Tiene que quedar al menos un dueño activo`
6. 200 con el gerente.
7. Lista que contiene solo `Empleado Prueba`.
8. `No tenés permiso para modificar este usuario`
9. `No tenés permiso para modificar este usuario`
10. `No tenés permiso para crear usuarios con ese rol`
11. 200 con el empleado.
12. `No tenés permiso para realizar esta acción`
13. Cuatro respuestas `Clave incorrecta (quedan 4…1 intentos)` y la quinta `Usuario bloqueado, reintentá en 5 minutos`.
14. `Usuario bloqueado, reintentá en 5 minutos`, aunque el PIN sea correcto.

Para desbloquear sin esperar: `curl -s -b "$CD" -X PUT -H "$J" -d '{"clave":"0123"}' localhost:3000/api/usuarios/3`. Resetear la clave limpia el bloqueo.

- [ ] **Paso 4: Verificar tipos, lint y pruebas**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

- [ ] **Paso 5: Commit**

```bash
git add src/pages/api/usuarios/index.ts "src/pages/api/usuarios/[id].ts"
git commit -m "API de gestión de usuarios: el gerente solo administra empleados

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 11: Reglas y API de gastos por rol

**Archivos:**
- Crear: `src/lib/auth/gastos.ts`, `src/lib/auth/gastos.test.ts`
- Modificar: `src/pages/api/gastos/index.ts`, `src/pages/api/gastos/[id].ts`

**Interfaces:**
- Consume: `puede` (tarea 4); `UsuarioSesion`, `conPermiso` y `ReqConUsuario` (tarea 7).
- Produce:
  - `filtroGastos(u: UsuarioSesion): Prisma.gastosWhereInput`
  - `puedeUsarTipo(u: UsuarioSesion, tipo: string): boolean`
  - `puedeModificarGasto(u: UsuarioSesion, gasto: { usuarioId: number | null; tipo: string }): boolean`
  - Las respuestas de gastos incluyen `usuario: { id, nombre } | null`.

- [ ] **Paso 1: Escribir la prueba que falla**

`src/lib/auth/gastos.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { filtroGastos, puedeModificarGasto, puedeUsarTipo } from "./gastos";
import type { UsuarioSesion } from "./crearConPermiso";

const DUENO: UsuarioSesion = { id: 1, nombre: "D", rol: "DUENO" };
const GERENTE: UsuarioSesion = { id: 2, nombre: "G", rol: "GERENTE" };
const EMPLEADO: UsuarioSesion = { id: 3, nombre: "E", rol: "EMPLEADO" };

describe("filtroGastos", () => {
  it("dueño y gerente ven todo", () => {
    expect(filtroGastos(DUENO)).toEqual({});
    expect(filtroGastos(GERENTE)).toEqual({});
  });
  it("el empleado ve solo los propios y nunca Sueldos", () => {
    expect(filtroGastos(EMPLEADO)).toEqual({ usuarioId: 3, tipo: { not: "Sueldos" } });
  });
});

describe("puedeUsarTipo", () => {
  it("solo dueño y gerente pueden usar Sueldos", () => {
    expect(puedeUsarTipo(DUENO, "Sueldos")).toBe(true);
    expect(puedeUsarTipo(GERENTE, "Sueldos")).toBe(true);
    expect(puedeUsarTipo(EMPLEADO, "Sueldos")).toBe(false);
    expect(puedeUsarTipo(EMPLEADO, "Envíos")).toBe(true);
  });
});

describe("puedeModificarGasto", () => {
  it("dueño y gerente modifican cualquiera, incluso los viejos sin usuario", () => {
    expect(puedeModificarGasto(GERENTE, { usuarioId: null, tipo: "Sueldos" })).toBe(true);
  });
  it("el empleado solo modifica los propios que no sean Sueldos", () => {
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: 3, tipo: "Envíos" })).toBe(true);
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: 9, tipo: "Envíos" })).toBe(false);
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: null, tipo: "Envíos" })).toBe(false);
    expect(puedeModificarGasto(EMPLEADO, { usuarioId: 3, tipo: "Sueldos" })).toBe(false);
  });
});
```

- [ ] **Paso 2: Verificar que falla**

Correr: `npm test -- src/lib/auth/gastos.test.ts`
Resultado esperado: FAIL con `Failed to resolve import "./gastos"`.

- [ ] **Paso 3: Implementar `src/lib/auth/gastos.ts`**

```ts
import type { Prisma } from "@prisma/client";
import { puede } from "./permisos";
import type { UsuarioSesion } from "./crearConPermiso";

export function filtroGastos(u: UsuarioSesion): Prisma.gastosWhereInput {
  if (puede(u.rol, "gastos.verTodos")) return {};
  return { usuarioId: u.id, tipo: { not: "Sueldos" } };
}

export function puedeUsarTipo(u: UsuarioSesion, tipo: string): boolean {
  return tipo !== "Sueldos" || puede(u.rol, "gastos.sueldos");
}

export function puedeModificarGasto(u: UsuarioSesion, gasto: { usuarioId: number | null; tipo: string }): boolean {
  if (puede(u.rol, "gastos.verTodos")) return true;
  return gasto.usuarioId === u.id && gasto.tipo !== "Sueldos";
}
```

- [ ] **Paso 4: Verificar que pasa**

Correr: `npm test`
Resultado esperado: PASS en todas las pruebas.

- [ ] **Paso 5: Reemplazar `src/pages/api/gastos/index.ts`**

```ts
import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { filtroGastos, puedeUsarTipo } from "@/lib/auth/gastos";
import { gastoSchema } from "@/types/gastosSchemas";

export const INCLUIR_USUARIO = { usuario: { select: { id: true, nombre: true } } } as const;

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    switch (req.method) {
      case "GET": {
        const gastos = await prisma.gastos.findMany({
          where: filtroGastos(req.usuario),
          orderBy: { fecha: "desc" },
          include: INCLUIR_USUARIO,
        });
        return res.status(200).json(gastos);
      }
      case "POST": {
        const parsed = gastoSchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({ error: "Datos inválidos", details: parsed.error.format() });
        }
        if (!puedeUsarTipo(req.usuario, parsed.data.tipo)) {
          return res.status(403).json({ error: "No tenés permiso para registrar gastos de tipo Sueldos" });
        }
        const created = await prisma.gastos.create({
          data: {
            nombre: parsed.data.nombre,
            tipo: parsed.data.tipo,
            fecha: parsed.data.fecha,
            observaciones: parsed.data.observaciones ?? "",
            total: parsed.data.total,
            usuarioId: req.usuario.id,
          },
          include: INCLUIR_USUARIO,
        });
        return res.status(201).json(created);
      }
    }
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ GET: "gastos.leer", POST: "gastos.crear" }, handler);
```

- [ ] **Paso 6: Reemplazar `src/pages/api/gastos/[id].ts`**

```ts
import { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { filtroGastos, puedeModificarGasto, puedeUsarTipo } from "@/lib/auth/gastos";
import { gastoUpdateSchema } from "@/types/gastosSchemas";
import { INCLUIR_USUARIO } from "./index";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const idParam = req.query.id;
  if (Array.isArray(idParam)) return res.status(400).json({ error: "Se recibió más de un ID" });
  const id = Number(idParam);
  if (isNaN(id)) return res.status(400).json({ error: "ID inválido" });

  try {
    if (req.method === "GET") {
      const gasto = await prisma.gastos.findFirst({ where: { id, ...filtroGastos(req.usuario) }, include: INCLUIR_USUARIO });
      if (!gasto) return res.status(404).json({ error: "No encontrado" });
      return res.status(200).json(gasto);
    }

    const existente = await prisma.gastos.findUnique({ where: { id } });
    if (!existente) return res.status(404).json({ error: "No encontrado" });
    if (!puedeModificarGasto(req.usuario, existente)) {
      return res.status(403).json({ error: "No tenés permiso para modificar este gasto" });
    }

    if (req.method === "PUT") {
      const parsed = gastoUpdateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        return res.status(400).json({ error: "Datos inválidos", details: parsed.error.format() });
      }
      if (parsed.data.tipo && !puedeUsarTipo(req.usuario, parsed.data.tipo)) {
        return res.status(403).json({ error: "No tenés permiso para registrar gastos de tipo Sueldos" });
      }
      const updated = await prisma.gastos.update({ where: { id }, data: parsed.data, include: INCLUIR_USUARIO });
      return res.status(200).json(updated);
    }

    await prisma.gastos.delete({ where: { id } });
    return res.status(200).json({ message: "Gasto eliminado" });
  } catch (error) {
    return res.status(500).json({ error: "Hubo un problema en la llamada", data: error instanceof Error ? error.message : error });
  }
}

export default conPermiso({ GET: "gastos.leer", PUT: "gastos.editar", DELETE: "gastos.eliminar" }, handler);
```

- [ ] **Paso 7: Probar con curl (riesgo 3)**

Reusar las cookies `CD` y `CE` de la tarea 10. Si el empleado quedó bloqueado, desbloquearlo como se indica ahí.

```bash
J="Content-Type: application/json"
curl -s -b "$CE" -H "$J" -d '{"nombre":"Sueldo","tipo":"Sueldos","fecha":"2026-10-11","total":100}' localhost:3000/api/gastos
curl -s -b "$CE" -H "$J" -d '{"nombre":"Envío","tipo":"Envíos","fecha":"2026-10-11","total":500}' localhost:3000/api/gastos
curl -s -b "$CE" localhost:3000/api/gastos
curl -s -b "$CD" localhost:3000/api/gastos | head -c 400
VIEJO=$(curl -s -b "$CD" localhost:3000/api/gastos | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).find(g=>g.usuarioId===null).id))")
curl -s -b "$CE" -X DELETE localhost:3000/api/gastos/$VIEJO
PROPIO=$(curl -s -b "$CE" localhost:3000/api/gastos | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)[0].id))")
curl -s -b "$CE" -X PUT -H "$J" -d '{"tipo":"Sueldos"}' localhost:3000/api/gastos/$PROPIO
curl -s -b "$CE" -X DELETE localhost:3000/api/gastos/$PROPIO
```

Resultado esperado, en orden:
1. 403 `...gastos de tipo Sueldos`
2. 201 con `"usuario":{"id":3,"nombre":"Empleado Prueba"}`
3. Lista con **un solo** gasto, el propio.
4. Lista con los gastos viejos (`"usuario":null`) más el nuevo.
5. Borrar un gasto viejo como empleado: 403 `No tenés permiso para modificar este gasto`.
6. Cambiar el propio a Sueldos: 403.
7. Borrar el propio: 200.

- [ ] **Paso 8: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`. Si `tsc` marca `parsed.data.tipo` como incompatible en el `create`, ese error existía antes con el `as any` que se quitó: volver a ponerlo como `tipo: parsed.data.tipo as Prisma.gastosCreateInput["tipo"]`.

```bash
git add src/lib/auth/gastos.ts src/lib/auth/gastos.test.ts src/pages/api/gastos
git commit -m "Gastos por rol: el empleado solo ve y modifica los propios y nunca Sueldos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 12: Proteger catálogo, productos y ventas

**Archivos:**
- Modificar:
  - `src/pages/api/categories/index.ts`, `src/pages/api/categories/[id].ts`
  - `src/pages/api/suppliers/index.ts`, `src/pages/api/suppliers/[id].ts`
  - `src/pages/api/paymentmethods/index.ts`, `src/pages/api/paymentmethods/[id].ts`
  - `src/pages/api/products/index.ts`, `src/pages/api/products/[id].ts`
  - `src/pages/api/sales/index.ts`, `src/pages/api/sales/[id].ts`
  - `src/types/CommonTypes.ts`

**Interfaces:**
- Consume: `conPermiso` y `ReqConUsuario` (tarea 7).
- Produce:
  - `GET /api/sales` devuelve cada venta con `usuarioId` y `usuario: { id, nombre } | null`.
  - `POST /api/sales` guarda `usuarioId`, y su respuesta incluye `detalles[].producto` **sin `preciocompra`**.
  - En `CommonTypes.ts`: `UsuarioRefTypes` y `SalesTypes.usuario`.

- [ ] **Paso 1: Envolver los 8 handlers de catálogo y productos**

En cada archivo, cambiar `export default async function handler(` por `async function handler(` y agregar al final del archivo la línea que corresponda:

| Archivo | Línea a agregar |
|---|---|
| `categories/index.ts` | `export default conPermiso({ GET: "catalogo.leer", POST: "catalogo.editar" }, handler);` |
| `categories/[id].ts` | `export default conPermiso({ DELETE: "catalogo.editar" }, handler);` |
| `suppliers/index.ts` | `export default conPermiso({ GET: "catalogo.leer", POST: "catalogo.editar" }, handler);` |
| `suppliers/[id].ts` | `export default conPermiso({ DELETE: "catalogo.editar" }, handler);` |
| `paymentmethods/index.ts` | `export default conPermiso({ GET: "catalogo.leer", POST: "catalogo.editar" }, handler);` |
| `paymentmethods/[id].ts` | `export default conPermiso({ DELETE: "catalogo.editar" }, handler);` |
| `products/index.ts` | `export default conPermiso({ GET: "productos.leer", POST: "productos.editar" }, handler);` |
| `products/[id].ts` | `export default conPermiso({ PUT: "productos.editar", DELETE: "productos.editar" }, handler);` |

Y en cada uno agregar el import:

```ts
import { conPermiso } from "@/lib/auth/conPermiso";
```

Los handlers siguen recibiendo `(req: NextApiRequest, res: NextApiResponse)`. Es compatible porque `ReqConUsuario` extiende `NextApiRequest`.

- [ ] **Paso 2: Ventas, guardar usuario y ocultar costo**

En `src/pages/api/sales/index.ts`:
- Cambiar la firma a `async function handler(req: ReqConUsuario, res: NextApiResponse)`.
- Agregar los imports:

```ts
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
```

- En el `GET`, reemplazar el `include` por:

```ts
          include: {
            detalles: true,
            mediodepago: true,
            usuario: { select: { id: true, nombre: true } },
          },
```

- En `tx.ventas.create`, agregar `usuarioId: req.usuario.id,` dentro de `data`.
- En el `tx.ventas.findUnique` final, reemplazar `producto: true,` por:

```ts
                  producto: { select: { id: true, nombre: true, precioventa: true } },
```

  y agregar `usuario: { select: { id: true, nombre: true } },` junto a `mediodepago: true`.
- Agregar al final:

```ts
export default conPermiso({ GET: "ventas.leer", POST: "ventas.crear" }, handler);
```

En `src/pages/api/sales/[id].ts`: cambiar `export default async function handler(` por `async function handler(`, agregar `import { conPermiso } from "@/lib/auth/conPermiso";` y al final:

```ts
export default conPermiso({ DELETE: "ventas.eliminar" }, handler);
```

- [ ] **Paso 3: Tipos compartidos**

En `src/types/CommonTypes.ts`, agregar antes de `SalesTypes`:

```ts
export interface UsuarioRefTypes {
  id: number;
  nombre: string;
}
```

y dentro de `SalesTypes` agregar:

```ts
  usuarioId?: number | null;
  usuario?: UsuarioRefTypes | null;
```

- [ ] **Paso 4: Probar con curl**

```bash
J="Content-Type: application/json"
for r in products categories suppliers paymentmethods sales gastos; do printf "%s " $r; curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/api/$r; done
curl -s -b "$CE" -H "$J" -d '{"nombre":"Cat prueba"}' localhost:3000/api/categories
curl -s -b "$CE" localhost:3000/api/products | head -c 200; echo
PROD=$(curl -s -b "$CE" localhost:3000/api/products | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const p=JSON.parse(s).find(x=>x.stock>0);console.log(JSON.stringify({id:p.id,precio:p.precioventa}))})")
PID=$(echo $PROD | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).id))")
PV=$(echo $PROD | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).precio))")
MP=$(curl -s -b "$CE" localhost:3000/api/paymentmethods | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)[0].id))")
curl -s -b "$CE" -H "$J" -d "{\"detalles\":[{\"productocodigo\":\"$PID\",\"cantidad\":1,\"preciounitario\":$PV}],\"fecha\":\"2026-10-11T12:00:00Z\",\"mediosdepago\":$MP,\"total\":$PV}" localhost:3000/api/sales | tee /dev/stderr | grep -c preciocompra
curl -s -b "$CE" localhost:3000/api/sales | head -c 300; echo
```

Resultado esperado:
- Todas las rutas sin cookie devuelven `401`.
- El empleado creando una categoría recibe 403.
- El empleado ve los productos.
- La venta se crea con `"usuarioId":3` y `"usuario":{"id":3,"nombre":"Empleado Prueba"}`, y el `grep -c preciocompra` devuelve `0`.
- El GET de ventas trae `usuario`.

Por último, borrar esa venta de prueba con `curl -s -b "$CE" -X DELETE localhost:3000/api/sales/<id>`. Eso devuelve el stock.

- [ ] **Paso 5: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

```bash
git add src/pages/api src/types/CommonTypes.ts
git commit -m "Proteger catálogo, productos y ventas; las ventas guardan usuario y no exponen costo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 13: Sesión en la interfaz (Redux, interceptores, middleware, layout)

**Archivos:**
- Crear:
  - `src/redux/slices/sesionSlice.ts`
  - `src/lib/auth/cliente.ts`
  - `src/hooks/useSesion.ts`
  - `src/components/auth/SesionProvider.tsx`
  - `src/middleware.ts`
- Modificar: `src/redux/store.ts`, `src/components/commons/PageLayout.tsx`, `src/app/layout.tsx`

**Interfaces:**
- Consume: `puede`, `Accion` y `Rol` (tarea 4); `COOKIE_SESION` y `verificarSesion` (tarea 6); `GET /api/auth/yo` (tarea 9).
- Produce:
  - Estado Redux `state.sesion = { usuario: UsuarioActual | null; estado: "idle" | "pending" | "succeded" | "failed" }`
  - Thunk `cargarSesion()`
  - `RUTAS_PUBLICAS = ["/login", "/setup"]` e `instalarInterceptores()`, que ante un 401 redirige a `/login` y ante un 403 muestra un toast. Cubre axios y `fetch`.
  - `useSesion(): UsuarioActual | null`
  - `usePermiso(accion: Accion): boolean`
  - `cerrarSesion(): Promise<void>`

- [ ] **Paso 1: `src/redux/slices/sesionSlice.ts`**

```ts
import axios from "axios";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { Rol } from "@/lib/auth/permisos";
import { localURL } from "@/utils/Utils";

export interface UsuarioActual {
  id: number;
  nombre: string;
  rol: Rol;
}

interface SesionState {
  usuario: UsuarioActual | null;
  estado: "idle" | "pending" | "succeded" | "failed";
}

const initialState: SesionState = { usuario: null, estado: "idle" };

export const cargarSesion = createAsyncThunk("sesion/cargar", async () => {
  const res = await axios.get<UsuarioActual>(`${localURL}/api/auth/yo`);
  return res.data;
});

const sesionSlice = createSlice({
  name: "sesion",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(cargarSesion.pending, (state) => {
      state.estado = "pending";
    });
    builder.addCase(cargarSesion.fulfilled, (state, { payload }) => {
      state.estado = "succeded";
      state.usuario = payload;
    });
    builder.addCase(cargarSesion.rejected, (state) => {
      state.estado = "failed";
      state.usuario = null;
    });
  },
});

export default sesionSlice.reducer;
```

En `src/redux/store.ts`, agregar `import sesionSlice from "./slices/sesionSlice";` y `sesion: sesionSlice,` dentro de `reducer`.

- [ ] **Paso 2: `src/lib/auth/cliente.ts`**

```ts
// Solo cliente. Redirige a /login ante 401 y avisa ante 403, para axios y fetch.
import axios from "axios";
import { toast } from "sonner";

export const RUTAS_PUBLICAS = ["/login", "/setup"];

const MENSAJE_403 = "No tenés permiso para realizar esta acción";

function irALogin() {
  if (!RUTAS_PUBLICAS.includes(window.location.pathname)) window.location.href = "/login";
}

let instalado = false;

export function instalarInterceptores() {
  if (instalado || typeof window === "undefined") return;
  instalado = true;

  axios.interceptors.response.use(
    (respuesta) => respuesta,
    (error) => {
      const status = error?.response?.status;
      if (status === 401) irALogin();
      if (status === 403) toast.error(MENSAJE_403);
      return Promise.reject(error);
    }
  );

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const respuesta = await fetchOriginal(...args);
    if (respuesta.status === 401) irALogin();
    if (respuesta.status === 403) toast.error(MENSAJE_403);
    return respuesta;
  };
}
```

- [ ] **Paso 3: `src/hooks/useSesion.ts`**

```ts
import { useAppSelector } from "./reduxHooks";
import { puede, type Accion } from "@/lib/auth/permisos";

export function useSesion() {
  return useAppSelector((state) => state.sesion.usuario);
}

export function usePermiso(accion: Accion): boolean {
  const usuario = useSesion();
  return puede(usuario?.rol, accion);
}

export async function cerrarSesion() {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login";
}
```

- [ ] **Paso 4: `src/components/auth/SesionProvider.tsx`**

Los interceptores se instalan al cargar el módulo, antes de que corran los `useEffect` de las páginas hijas.

```tsx
"use client";

import React, { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import { cargarSesion } from "@/redux/slices/sesionSlice";
import { instalarInterceptores, RUTAS_PUBLICAS } from "@/lib/auth/cliente";

if (typeof window !== "undefined") instalarInterceptores();

export const SesionProvider = ({ children }: { children: React.ReactNode }) => {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const estado = useAppSelector((state) => state.sesion.estado);

  useEffect(() => {
    if (pathname && !RUTAS_PUBLICAS.includes(pathname) && estado === "idle") {
      dispatch(cargarSesion());
    }
  }, [dispatch, pathname, estado]);

  return <>{children}</>;
};
```

- [ ] **Paso 5: `src/middleware.ts`**

Usa el runtime de Node, estable en Next 15.5, para leer `SESION_SECRETO` en tiempo de ejecución y no al compilar.

```ts
import { NextResponse, type NextRequest } from "next/server";
import { puede } from "@/lib/auth/permisos";
import { COOKIE_SESION, verificarSesion } from "@/lib/auth/sesion";

export async function middleware(req: NextRequest) {
  const sesion = await verificarSesion(req.cookies.get(COOKIE_SESION)?.value, process.env.SESION_SECRETO ?? "");
  if (!sesion) return NextResponse.redirect(new URL("/login", req.url));

  const { pathname } = req.nextUrl;
  if (pathname === "/" && !puede(sesion.rol, "panel.ver")) {
    return NextResponse.redirect(new URL("/ventas", req.url));
  }
  if (pathname.startsWith("/usuarios") && !puede(sesion.rol, "usuarios.gestionarEmpleados")) {
    return NextResponse.redirect(new URL("/ventas", req.url));
  }
  return NextResponse.next();
}

export const config = {
  runtime: "nodejs",
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|public|login|setup).*)"],
};
```

- [ ] **Paso 6: Layout sin menú en las páginas públicas**

Reemplazar `src/components/commons/PageLayout.tsx`:

```tsx
"use client";

import React from "react";
import { Box } from "@mui/material";
import { usePathname } from "next/navigation";
import { Navbar } from "../navbar/Navbar";
import { RUTAS_PUBLICAS } from "@/lib/auth/cliente";

export const PageLayout = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname();
  if (pathname && RUTAS_PUBLICAS.includes(pathname)) return <>{children}</>;

  return (
    <Box display={"flex"}>
      <Navbar />
      <Box
        ml={9}
        padding={2}
        minHeight={"100vh"}
        width={"calc(100vw - 72px)"}
        sx={{ background: "whitesmoke" }}
      >
        {children}
      </Box>
    </Box>
  );
};
```

En `src/app/layout.tsx`, agregar `import { SesionProvider } from "@/components/auth/SesionProvider";` y cambiar `<PageLayout>{children}</PageLayout>` por:

```tsx
                  <SesionProvider>
                    <PageLayout>{children}</PageLayout>
                  </SesionProvider>
```

- [ ] **Paso 7: Verificar las redirecciones**

Con `npm run dev` corriendo:

```bash
for p in / /ventas /productos /usuarios; do printf "%s " $p; curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:3000$p; done
printf "empleado / "; curl -s -b "$CE" -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:3000/
printf "empleado /usuarios "; curl -s -b "$CE" -o /dev/null -w "%{http_code} %{redirect_url}\n" localhost:3000/usuarios
printf "dueño / "; curl -s -b "$CD" -o /dev/null -w "%{http_code}\n" localhost:3000/
```

Resultado esperado:
- Sin cookie, las cuatro rutas devuelven `307 http://localhost:3000/login`.
- El empleado en `/` o `/usuarios` recibe `307 .../ventas`.
- El dueño en `/` recibe `200`.

`/login` todavía devuelve 404 hasta la tarea 14.

- [ ] **Paso 8: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

```bash
git add src/redux src/lib/auth/cliente.ts src/hooks/useSesion.ts src/components/auth/SesionProvider.tsx src/middleware.ts src/components/commons/PageLayout.tsx src/app/layout.tsx
git commit -m "Sesión en la interfaz: middleware, estado del usuario e interceptores 401/403

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 14: Pantallas de login y configuración inicial

**Archivos:**
- Crear:
  - `src/app/login/page.tsx`
  - `src/app/setup/page.tsx`
  - `src/components/auth/DialogoClave.tsx`
  - `src/components/auth/TecladoPin.tsx`

**Interfaces:**
- Consume: `GET /api/auth/setup`, `POST /api/auth/setup`, `GET /api/auth/usuarios` y `POST /api/auth/login` (tarea 9); `tipoDeClave`, `puede` y `ETIQUETA_ROL` (tarea 4).
- Produce: las páginas `/login` y `/setup`. Después de ingresar se recarga la página completa, para empezar con el estado limpio.

- [ ] **Paso 1: `src/components/auth/TecladoPin.tsx`**

```tsx
"use client";

import React, { useEffect, useRef } from "react";
import { Box, Button, TextField } from "@mui/material";
import BackspaceIcon from "@mui/icons-material/Backspace";

const LARGO_MAXIMO = 6;

interface TecladoPinProps {
  valor: string;
  onChange: (valor: string) => void;
  onConfirmar: () => void;
}

export const TecladoPin = ({ valor, onChange, onConfirmar }: TecladoPinProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const agregar = (digito: string) => {
    if (valor.length < LARGO_MAXIMO) onChange(valor + digito);
    inputRef.current?.focus();
  };

  const estiloTecla = { height: 56, fontSize: 20 };

  return (
    <Box display="flex" flexDirection="column" gap={2} alignItems="center">
      <TextField
        inputRef={inputRef}
        type="password"
        label="PIN"
        variant="standard"
        value={valor}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, LARGO_MAXIMO))}
        onKeyDown={(e) => {
          if (e.key === "Enter") onConfirmar();
        }}
        inputProps={{ inputMode: "numeric", style: { textAlign: "center", letterSpacing: "0.5em", fontSize: 24 } }}
      />
      <Box display="grid" gridTemplateColumns="repeat(3, 64px)" gap={1}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Button key={d} variant="outlined" sx={estiloTecla} onClick={() => agregar(d)}>
            {d}
          </Button>
        ))}
        <Box />
        <Button variant="outlined" sx={estiloTecla} onClick={() => agregar("0")}>
          0
        </Button>
        <Button variant="outlined" sx={estiloTecla} aria-label="Borrar" onClick={() => onChange(valor.slice(0, -1))}>
          <BackspaceIcon />
        </Button>
      </Box>
    </Box>
  );
};
```

- [ ] **Paso 2: `src/components/auth/DialogoClave.tsx`**

```tsx
"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { puede, tipoDeClave, type Rol } from "@/lib/auth/permisos";
import { TecladoPin } from "./TecladoPin";

interface DialogoClaveProps {
  usuario: { id: number; nombre: string; rol: Rol } | null;
  onClose: () => void;
}

export const DialogoClave = ({ usuario, onClose }: DialogoClaveProps) => {
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    setClave("");
    setError(null);
  }, [usuario]);

  if (!usuario) return null;
  const esPin = tipoDeClave(usuario.rol) === "pin";

  const ingresar = async () => {
    if (!clave || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuarioId: usuario.id, clave }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo ingresar");
        setClave("");
        return;
      }
      window.location.href = puede(data.rol, "panel.ver") ? "/" : "/ventas";
    } catch {
      setError("No se pudo conectar con el servidor");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{usuario.nombre}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {esPin ? (
          <TecladoPin valor={clave} onChange={setClave} onConfirmar={ingresar} />
        ) : (
          <TextField
            autoFocus
            fullWidth
            type="password"
            label="Contraseña"
            variant="standard"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") ingresar();
            }}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={ingresar} disabled={!clave || enviando}>
          Ingresar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Paso 3: `src/app/login/page.tsx`**

```tsx
"use client";

import React, { useEffect, useState } from "react";
import { Box, Card, CardActionArea, CircularProgress, Typography } from "@mui/material";
import PersonIcon from "@mui/icons-material/Person";
import { DialogoClave } from "@/components/auth/DialogoClave";
import { ETIQUETA_ROL, type Rol } from "@/lib/auth/permisos";

interface UsuarioPublico {
  id: number;
  nombre: string;
  rol: Rol;
}

export default function LoginPage() {
  const [usuarios, setUsuarios] = useState<UsuarioPublico[] | null>(null);
  const [seleccionado, setSeleccionado] = useState<UsuarioPublico | null>(null);

  useEffect(() => {
    const cargar = async () => {
      const setup = await fetch("/api/auth/setup").then((r) => r.json());
      if (setup.necesitaSetup) {
        window.location.href = "/setup";
        return;
      }
      const lista = await fetch("/api/auth/usuarios").then((r) => r.json());
      setUsuarios(Array.isArray(lista) ? lista : []);
    };
    cargar().catch(() => setUsuarios([]));
  }, []);

  return (
    <Box
      minHeight="100vh"
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      gap={4}
      p={3}
      sx={{ background: "whitesmoke" }}
    >
      <Typography variant="h4">¿Quién está atendiendo?</Typography>
      {usuarios === null ? (
        <CircularProgress />
      ) : (
        <Box
          display="grid"
          gridTemplateColumns="repeat(auto-fill, 180px)"
          gap={2}
          width="100%"
          maxWidth={800}
          justifyContent="center"
        >
          {usuarios.map((u) => (
            <Card key={u.id} variant="outlined">
              <CardActionArea
                onClick={() => setSeleccionado(u)}
                sx={{ p: 3, display: "flex", flexDirection: "column", gap: 1 }}
              >
                <PersonIcon sx={{ fontSize: 48 }} />
                <Typography variant="h6" textAlign="center">
                  {u.nombre}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {ETIQUETA_ROL[u.rol]}
                </Typography>
              </CardActionArea>
            </Card>
          ))}
        </Box>
      )}
      <DialogoClave usuario={seleccionado} onClose={() => setSeleccionado(null)} />
    </Box>
  );
}
```

- [ ] **Paso 4: `src/app/setup/page.tsx`**

```tsx
"use client";

import React, { useEffect, useState } from "react";
import { Alert, Box, Button, Paper, TextField, Typography } from "@mui/material";

export default function SetupPage() {
  const [nombre, setNombre] = useState("");
  const [clave, setClave] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    fetch("/api/auth/setup")
      .then((r) => r.json())
      .then((d) => {
        if (!d.necesitaSetup) window.location.href = "/login";
      })
      .catch(() => {});
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clave !== confirmacion) {
      setError("Las contraseñas no coinciden");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, clave }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo crear el usuario");
        return;
      }
      window.location.href = "/";
    } catch {
      setError("No se pudo conectar con el servidor");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Box minHeight="100vh" display="flex" alignItems="center" justifyContent="center" sx={{ background: "whitesmoke" }}>
      <Paper component="form" onSubmit={enviar} sx={{ p: 4, width: 380, display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography variant="h5">Configuración inicial</Typography>
        <Typography variant="body2" color="text.secondary">
          Creá el usuario del dueño. Esta pantalla aparece una sola vez.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField required label="Nombre" variant="standard" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <TextField
          required
          type="password"
          label="Contraseña (mínimo 8 caracteres)"
          variant="standard"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        <TextField
          required
          type="password"
          label="Repetir contraseña"
          variant="standard"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
        />
        <Button type="submit" variant="contained" disabled={enviando}>
          Crear dueño
        </Button>
      </Paper>
    </Box>
  );
}
```

- [ ] **Paso 5: Probar en el navegador**

Con `npm run dev` corriendo:
1. Abrir `http://localhost:3000/ventas` sin sesión: redirige a `/login` y aparecen las tarjetas de los tres usuarios, sin el menú lateral.
2. Tocar "Empleado Prueba": aparece el teclado. Escribir `0123` con los botones y luego con el teclado físico, y confirmar con Enter: entra a `/ventas`.
3. Volver a `/login` (borrando la cookie desde las herramientas del navegador) y tocar el dueño: aparece un campo de contraseña. Una clave mala muestra `Clave incorrecta (quedan 4 intentos)`.
4. Para probar `/setup`: no hay que borrar usuarios. Alcanza con verificar que `/setup` redirige a `/login`, porque ya existen usuarios.

- [ ] **Paso 6: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

```bash
git add src/app/login src/app/setup src/components/auth/DialogoClave.tsx src/components/auth/TecladoPin.tsx
git commit -m "Pantalla de login con tarjetas de usuario (PIN o contraseña) y configuración inicial

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 15: Menú lateral con usuario actual, "Cambiar usuario" y "Cambiar mi clave"

**Archivos:**
- Modificar: `src/components/navbar/Navbar.tsx`
- Crear: `src/components/auth/DialogoCambiarClave.tsx`

**Interfaces:**
- Consume: `useSesion` y `cerrarSesion` (tarea 13); `puede`, `Accion`, `ETIQUETA_ROL` y `tipoDeClave` (tarea 4); `PUT /api/usuarios/yo/clave` (tarea 9).
- Produce: el ítem **Usuarios** (dueño y gerente), **Inicio** oculto para el empleado y el bloque inferior con el usuario.

- [ ] **Paso 1: `src/components/auth/DialogoCambiarClave.tsx`**

```tsx
"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { toast } from "sonner";
import { tipoDeClave, type Rol } from "@/lib/auth/permisos";

interface DialogoCambiarClaveProps {
  abierto: boolean;
  rol: Rol;
  onClose: () => void;
}

export const DialogoCambiarClave = ({ abierto, rol, onClose }: DialogoCambiarClaveProps) => {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const etiqueta = tipoDeClave(rol) === "pin" ? "PIN" : "contraseña";

  useEffect(() => {
    if (abierto) {
      setActual("");
      setNueva("");
      setConfirmacion("");
      setError(null);
    }
  }, [abierto]);

  const guardar = async () => {
    if (nueva !== confirmacion) {
      setError(`El ${etiqueta} nuevo no coincide con la confirmación`);
      return;
    }
    const res = await fetch("/api/usuarios/yo/clave", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claveActual: actual, claveNueva: nueva }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "No se pudo cambiar la clave");
      return;
    }
    toast.success("Clave actualizada");
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Cambiar mi {etiqueta}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField type="password" label={`${etiqueta} actual`} variant="standard" value={actual} onChange={(e) => setActual(e.target.value)} />
        <TextField type="password" label={`${etiqueta} nuevo`} variant="standard" value={nueva} onChange={(e) => setNueva(e.target.value)} />
        <TextField type="password" label={`Repetir ${etiqueta} nuevo`} variant="standard" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={guardar} disabled={!actual || !nueva}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Paso 2: Reemplazar `src/components/navbar/Navbar.tsx`**

```tsx
"use client";

import React, { useRef, useState } from "react";
import { Avatar, Box, Typography } from "@mui/material";
import { LinkButton, StyledNavbar } from "./StyledComponents";
import { usePathname, useRouter } from "next/navigation";
import AttachMoneyIcon from "@mui/icons-material/AttachMoney";
import FormatListBulletedIcon from "@mui/icons-material/FormatListBulleted";
import GroupIcon from "@mui/icons-material/Group";
import HomeIcon from "@mui/icons-material/Home";
import KeyIcon from "@mui/icons-material/Key";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import SwitchAccountIcon from "@mui/icons-material/SwitchAccount";
import { ETIQUETA_ROL, puede, type Accion } from "@/lib/auth/permisos";
import { cerrarSesion, useSesion } from "@/hooks/useSesion";
import { DialogoCambiarClave } from "@/components/auth/DialogoCambiarClave";

const menuOptions: Array<{ name: string; link: string; icon: React.ReactNode; permiso?: Accion }> = [
  { name: "Inicio", link: "/", icon: <HomeIcon sx={{ width: "32px" }} />, permiso: "panel.ver" },
  { name: "Productos", link: "/productos", icon: <FormatListBulletedIcon sx={{ width: "32px" }} /> },
  { name: "Ventas", link: "/ventas", icon: <ShoppingCartIcon sx={{ width: "32px" }} /> },
  { name: "Gastos", link: "/gastos", icon: <AttachMoneyIcon sx={{ width: "32px" }} /> },
  { name: "Usuarios", link: "/usuarios", icon: <GroupIcon sx={{ width: "32px" }} />, permiso: "usuarios.gestionarEmpleados" },
];

export const Navbar = () => {
  const [showText, setShowText] = useState<boolean>(false);
  const [cambiarClaveAbierto, setCambiarClaveAbierto] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const usuario = useSesion();

  const handleMouseEnter = () => {
    timeoutRef.current = setTimeout(() => {
      setShowText(true);
    }, 200);
  };

  const handleMouseLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setShowText(false);
  };

  const opcionesVisibles = menuOptions.filter((o) => !o.permiso || puede(usuario?.rol, o.permiso));

  const textoBoton = (texto: string) => (
    <Typography className="text" fontSize={"14px"} sx={{ display: "none", transitionDelay: "0.3s" }}>
      {showText ? texto : ""}
    </Typography>
  );

  return (
    <>
      <StyledNavbar datatype="Navbar" onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
        <Box display={"flex"} flexDirection={"column"} gap={1}>
          {opcionesVisibles.map((button) => (
            <LinkButton
              key={button.name + "-menu"}
              className="button"
              pathname={pathname}
              button={button}
              onClick={() => {
                router.push(button.link);
              }}
            >
              {button.icon}
              {textoBoton(button.name)}
            </LinkButton>
          ))}
        </Box>

        {usuario && (
          <Box mt="auto" display={"flex"} flexDirection={"column"} gap={1} alignItems={"center"}>
            <Box display="flex" alignItems="center" gap={1} px={0.5}>
              <Avatar sx={{ width: 36, height: 36, fontSize: 16 }}>{usuario.nombre.charAt(0).toUpperCase()}</Avatar>
              {showText && (
                <Box>
                  <Typography fontSize="13px" fontWeight={500} noWrap maxWidth={90}>
                    {usuario.nombre}
                  </Typography>
                  <Typography fontSize="11px" color="text.secondary">
                    {ETIQUETA_ROL[usuario.rol]}
                  </Typography>
                </Box>
              )}
            </Box>
            <LinkButton className="button" pathname={pathname} button={{ link: "" }} onClick={() => setCambiarClaveAbierto(true)}>
              <KeyIcon sx={{ width: "32px" }} />
              {textoBoton("Cambiar mi clave")}
            </LinkButton>
            <LinkButton className="button" pathname={pathname} button={{ link: "" }} onClick={() => cerrarSesion()}>
              <SwitchAccountIcon sx={{ width: "32px" }} />
              {textoBoton("Cambiar usuario")}
            </LinkButton>
          </Box>
        )}
      </StyledNavbar>
      {usuario && (
        <DialogoCambiarClave abierto={cambiarClaveAbierto} rol={usuario.rol} onClose={() => setCambiarClaveAbierto(false)} />
      )}
    </>
  );
};
```

- [ ] **Paso 3: Probar en el navegador**

1. Como **empleado**: el menú muestra Productos, Ventas y Gastos, sin Inicio ni Usuarios. Abajo aparece el avatar "E". Al pasar el mouse se ven "Empleado Prueba · Empleado", "Cambiar mi clave" y "Cambiar usuario".
2. "Cambiar usuario" lleva al panel de tarjetas.
3. Como **dueño**: se ven Inicio y Usuarios.
4. "Cambiar mi clave" con la clave actual incorrecta muestra `La clave actual no es correcta`. Con la correcta muestra el toast "Clave actualizada".

- [ ] **Paso 4: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

```bash
git add src/components/navbar/Navbar.tsx src/components/auth/DialogoCambiarClave.tsx
git commit -m "Menú lateral con usuario actual, Cambiar usuario y Cambiar mi clave

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 16: Pantalla `/usuarios`

**Archivos:**
- Crear: `src/app/usuarios/page.tsx`, `src/components/usuarios/DialogoUsuario.tsx`

**Interfaces:**
- Consume: `GET`/`POST /api/usuarios` y `PUT /api/usuarios/:id` (tarea 10); `usePermiso` (tarea 13); `ROLES`, `ETIQUETA_ROL` y `tipoDeClave` (tarea 4).
- Produce: la página de administración de usuarios. El gerente solo ve empleados y solo puede asignar el rol Empleado.

- [ ] **Paso 1: `src/components/usuarios/DialogoUsuario.tsx`**

```tsx
"use client";

import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
} from "@mui/material";
import { ETIQUETA_ROL, tipoDeClave, type Rol } from "@/lib/auth/permisos";

export interface UsuarioFila {
  id: number;
  nombre: string;
  rol: Rol;
  activo: boolean;
  creado: string;
  ultimoLogin: string | null;
}

interface DialogoUsuarioProps {
  abierto: boolean;
  usuario: UsuarioFila | null; // null = nuevo
  rolesPermitidos: readonly Rol[];
  onClose: () => void;
  onGuardado: () => void;
}

export const DialogoUsuario = ({ abierto, usuario, rolesPermitidos, onClose, onGuardado }: DialogoUsuarioProps) => {
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState<Rol>("EMPLEADO");
  const [clave, setClave] = useState("");
  const [activo, setActivo] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setNombre(usuario?.nombre ?? "");
    setRol(usuario?.rol ?? "EMPLEADO");
    setActivo(usuario?.activo ?? true);
    setClave("");
    setError(null);
  }, [abierto, usuario]);

  const esPin = tipoDeClave(rol) === "pin";
  const etiquetaClave = esPin ? "PIN (4 a 6 números)" : "Contraseña (mínimo 8 caracteres)";

  const guardar = async () => {
    if (!usuario && !clave) {
      setError("La clave es obligatoria para un usuario nuevo");
      return;
    }
    const res = await fetch(usuario ? `/api/usuarios/${usuario.id}` : "/api/usuarios", {
      method: usuario ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(usuario ? { nombre, rol, activo, ...(clave ? { clave } : {}) } : { nombre, rol, clave }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "No se pudo guardar");
      return;
    }
    onGuardado();
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{usuario ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Nombre" variant="standard" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <FormControl variant="standard">
          <InputLabel id="rol-usuario-label">Rol</InputLabel>
          <Select labelId="rol-usuario-label" value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
            {rolesPermitidos.map((r) => (
              <MenuItem key={r} value={r}>
                {ETIQUETA_ROL[r]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          type="password"
          label={etiquetaClave}
          helperText={usuario ? "Dejar vacío para no cambiarla" : undefined}
          variant="standard"
          value={clave}
          onChange={(e) => setClave(esPin ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)}
          inputProps={esPin ? { inputMode: "numeric" } : undefined}
        />
        {usuario && (
          <FormControlLabel control={<Switch checked={activo} onChange={(e) => setActivo(e.target.checked)} />} label="Activo" />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={guardar} disabled={!nombre.trim()}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Paso 2: `src/app/usuarios/page.tsx`**

```tsx
"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Box, Button, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { DialogoUsuario, type UsuarioFila } from "@/components/usuarios/DialogoUsuario";
import { usePermiso } from "@/hooks/useSesion";
import { ETIQUETA_ROL, ROLES } from "@/lib/auth/permisos";

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<UsuarioFila[]>([]);
  const [dialogo, setDialogo] = useState<{ abierto: boolean; usuario: UsuarioFila | null }>({ abierto: false, usuario: null });
  const gestionaTodos = usePermiso("usuarios.gestionarTodos");

  const cargar = useCallback(async () => {
    const res = await fetch("/api/usuarios");
    if (res.ok) setUsuarios(await res.json());
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <Box p={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h4">Usuarios</Typography>
        <Button variant="contained" color="success" onClick={() => setDialogo({ abierto: true, usuario: null })}>
          Nuevo usuario
        </Button>
      </Box>
      <Table sx={{ background: "white" }}>
        <TableHead>
          <TableRow>
            <TableCell>Nombre</TableCell>
            <TableCell>Rol</TableCell>
            <TableCell>Estado</TableCell>
            <TableCell>Último ingreso</TableCell>
            <TableCell width={60} />
          </TableRow>
        </TableHead>
        <TableBody>
          {usuarios.map((u) => (
            <TableRow key={u.id}>
              <TableCell>{u.nombre}</TableCell>
              <TableCell>{ETIQUETA_ROL[u.rol]}</TableCell>
              <TableCell>
                <Chip size="small" label={u.activo ? "Activo" : "Inactivo"} color={u.activo ? "success" : "default"} />
              </TableCell>
              <TableCell>{u.ultimoLogin ? new Date(u.ultimoLogin).toLocaleString("es-AR") : "—"}</TableCell>
              <TableCell>
                <Button size="small" onClick={() => setDialogo({ abierto: true, usuario: u })} aria-label={`Editar ${u.nombre}`}>
                  <EditIcon fontSize="small" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <DialogoUsuario
        abierto={dialogo.abierto}
        usuario={dialogo.usuario}
        rolesPermitidos={gestionaTodos ? ROLES : ["EMPLEADO"]}
        onClose={() => setDialogo({ abierto: false, usuario: null })}
        onGuardado={cargar}
      />
    </Box>
  );
}
```

- [ ] **Paso 3: Probar en el navegador**

1. Como **dueño** en `/usuarios`: se ven los tres usuarios.
2. Crear "Empleado Dos" con PIN `4321`: aparece en la lista.
3. Editar un empleado y pasarlo a Gerente sin cargar PIN: también es PIN, así que se guarda.
4. Pasar al dueño a Gerente: muestra `Al cambiar a este rol hay que cargar una clave nueva`. Si se carga un PIN, muestra `Tiene que quedar al menos un dueño activo`.
5. Desactivar a "Empleado Dos": deja de aparecer en `/login`.
6. Como **gerente** en `/usuarios`: solo ve empleados y el selector de rol solo ofrece "Empleado".
7. Como **empleado**, abrir `/usuarios` a mano redirige a `/ventas`.

- [ ] **Paso 4: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

```bash
git add src/app/usuarios src/components/usuarios
git commit -m "Pantalla de administración de usuarios

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 17: Usuario visible y filtro por usuario en ventas y gastos

**Archivos:**
- Modificar:
  - `src/components/sales/SaleDetailRow.tsx`
  - `src/components/sales/SalesDetailsList.tsx`
  - `src/app/gastos/page.tsx`
  - `src/components/gastos/AddGastoDialog.tsx`

**Interfaces:**
- Consume: `SalesTypes.usuario` (tarea 12); `usuario` en las respuestas de gastos (tarea 11); `usePermiso` (tarea 13).
- Produce:
  - Las ventas muestran el nombre de quien las hizo (los tres roles).
  - Los gastos muestran el usuario (dueño y gerente).
  - Filtro "Usuario" en ventas y gastos, **solo para el dueño**.
  - La opción "Sueldos" queda oculta para el empleado.

- [ ] **Paso 1: Mostrar el usuario en cada venta**

En `src/components/sales/SaleDetailRow.tsx`, debajo de `<Typography>{time}</Typography>` (línea 137), agregar:

```tsx
              <Typography fontSize="12px" color="text.secondary">
                {sale.usuario?.nombre ?? "—"}
              </Typography>
```

- [ ] **Paso 2: Filtro por usuario en ventas (solo dueño)**

En `src/components/sales/SalesDetailsList.tsx`:
- Agregar `import { usePermiso } from "@/hooks/useSesion";`.
- Después de `const [rowsPerPage, setRowsPerPage] = useState(10);`, agregar:

```tsx
  const puedeFiltrarPorUsuario = usePermiso("filtros.porUsuario");
  const [filtroUsuario, setFiltroUsuario] = useState<string>("");

  const usuariosEnVentas = useMemo(() => {
    const mapa = new Map<number, string>();
    sales.forEach((s) => {
      if (s.usuario) mapa.set(s.usuario.id, s.usuario.nombre);
    });
    return Array.from(mapa, ([id, nombre]) => ({ id, nombre }));
  }, [sales]);

  const ventasFiltradas = useMemo(
    () => (filtroUsuario ? sales.filter((s) => String(s.usuario?.id ?? "") === filtroUsuario) : sales),
    [sales, filtroUsuario]
  );
```

- Desde el `useMemo` de `paginatedSales` hasta el final del componente, reemplazar **cada** uso de `sales` por `ventasFiltradas`. Son: `sales.slice`, `[sales, page, rowsPerPage]`, los dos `sales.length` del cálculo de páginas y del efecto, `sales.length == 0` en la tabla y la prop `sales={sales}` de `SaleDetailRow`. `firstSaleOfMonthIds` sigue usando `sales`.
- Dentro del `<Box sx={{ display: "flex", justifyContent: "space-between", ... }}>` de la paginación, justo antes del `<FormControl size="small" sx={{ minWidth: 140 }}>`, agregar:

```tsx
              {puedeFiltrarPorUsuario && (
                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel id="filtro-usuario-ventas-label">Usuario</InputLabel>
                  <Select
                    labelId="filtro-usuario-ventas-label"
                    value={filtroUsuario}
                    label="Usuario"
                    onChange={(e) => {
                      setFiltroUsuario(e.target.value as string);
                      setPage(0);
                    }}
                  >
                    <MenuItem value="">Todos</MenuItem>
                    {usuariosEnVentas.map((u) => (
                      <MenuItem key={u.id} value={String(u.id)}>
                        {u.nombre}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              )}
```

- [ ] **Paso 3: Gastos, usuario visible y filtro**

En `src/components/gastos/AddGastoDialog.tsx`:
- Ampliar el tipo `Gasto` con:

```ts
  usuarioId?: number | null;
  usuario?: { id: number; nombre: string } | null;
```

- Agregar `import { usePermiso } from "@/hooks/useSesion";`. Dentro del componente, después de los `useState`, agregar `const puedeSueldos = usePermiso("gastos.sueldos");`.
- Cambiar `{TipoGastoEnum.options.map((option) => (` por `{TipoGastoEnum.options.filter((option) => option !== "Sueldos" || puedeSueldos).map((option) => (`.

En `src/app/gastos/page.tsx`:
- Agregar `import { usePermiso } from "@/hooks/useSesion";`.
- Después de los `useState` existentes, agregar:

```tsx
  const veUsuario = usePermiso("gastos.verTodos");
  const puedeFiltrarPorUsuario = usePermiso("filtros.porUsuario");
  const [filterUsuario, setFilterUsuario] = useState<string>("");

  const usuarioOptions = useMemo(() => {
    const mapa = new Map<number, string>();
    gastos.forEach((g) => {
      if (g.usuario) mapa.set(g.usuario.id, g.usuario.nombre);
    });
    return Array.from(mapa, ([id, nombre]) => ({ id, nombre }));
  }, [gastos]);
```

- En el `useMemo` de `filteredGastos`, después de la línea del filtro por `filterMetodoPago`, agregar:

```tsx
    if (filterUsuario) list = list.filter((g) => String(g.usuario?.id ?? "") === filterUsuario);
```

  y agregar `filterUsuario` a sus dependencias: `[gastos, filterMetodoPago, filterMonths, filterUsuario]`.
- En la tarjeta de cada gasto, debajo de `<Typography variant="body1">Total: ${gasto.total}</Typography>`, agregar:

```tsx
                      {veUsuario ? (
                        <Typography variant="body2" color="text.secondary">
                          Usuario: {gasto.usuario?.nombre ?? "—"}
                        </Typography>
                      ) : null}
```

- Después del `FormControl` "Filtrar método", agregar:

```tsx
                    {puedeFiltrarPorUsuario && (
                      <FormControl variant="standard" sx={{ minWidth: 160 }}>
                        <InputLabel id="filter-usuario-label">Usuario</InputLabel>
                        <Select
                          labelId="filter-usuario-label"
                          value={filterUsuario}
                          label="Usuario"
                          onChange={(e) => {
                            setFilterUsuario(e.target.value as string);
                            setPage(1);
                          }}
                        >
                          <MenuItem value="">Todos</MenuItem>
                          {usuarioOptions.map((u) => (
                            <MenuItem key={u.id} value={String(u.id)}>
                              {u.nombre}
                            </MenuItem>
                          ))}
                        </Select>
                      </FormControl>
                    )}
```

- [ ] **Paso 4: Probar en el navegador con los tres roles**

| Pantalla | Dueño | Gerente | Empleado |
|---|---|---|---|
| Ventas: nombre bajo la hora (las viejas con "—") | Se ve | Se ve | Se ve |
| Ventas: selector "Usuario" | Aparece y filtra | No aparece | No aparece |
| Gastos: línea "Usuario: …" | Se ve | Se ve | No se ve |
| Gastos: selector "Usuario" | Aparece | No aparece | No aparece |
| Gastos: opción "Sueldos" al agregar | Aparece | Aparece | No aparece |
| Gastos: lista | Todos | Todos | Solo los propios |

Además, el empleado puede **eliminar una venta hecha por el dueño** (las ventas son de los tres roles).

- [ ] **Paso 5: Verificar tipos, lint y pruebas, y hacer commit**

Mismos tres comandos que en la tarea 9, paso 8. Resultado esperado: PASS, `4` y `20`.

```bash
git add src/components/sales src/app/gastos/page.tsx src/components/gastos/AddGastoDialog.tsx
git commit -m "Usuario visible en ventas y gastos; filtro por usuario solo para el dueño

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarea 18: Verificación final y ensayo de despliegue sobre `gema_test`

**Archivos:**
- Modificar: `README.md` (sección de primer uso)

**Interfaces:**
- Consume: todo lo anterior.

- [ ] **Paso 1: Pruebas automáticas, tipos, lint y build**

```bash
npm test
npx tsc --noEmit 2>&1 | grep -c "error TS"
npx eslint src --quiet 2>&1 | tail -1
npm run build
```

Resultado esperado: PASS, `4`, `✖ 20 problems` y un build exitoso. La salida del build lista `/login`, `/setup`, `/usuarios` y `ƒ Middleware`.

- [ ] **Paso 2: Sesión vencida o borrada mientras se usa la app**

Con el empleado logueado en `/gastos`, borrar la cookie `gema_sesion` desde las herramientas del navegador y tocar "Agregar gasto", luego "Guardar". El `fetch` recibe 401 y el navegador pasa a `/login`. No tiene que quedar una lista vacía sin explicación.

- [ ] **Paso 3: Ensayo completo de despliegue sobre `gema_test` (incluye la migración de usuarios)**

1. Recrear `gema_test` desde `gema`: `DROP DATABASE gema_test`, luego la creación y la copia como en la tarea 1, paso 1. Así parte del estado de producción, sin `0_baseline` registrada.
2. Seguir los subpasos 2 a 5 de la tarea 2, paso 7: cambiar `.env.production` a `gema_test`, correr preparar-env, respaldar, build, migrador dos veces y up, verificar y restaurar.

Resultado esperado:
- La primera corrida del migrador marca `0_baseline` y **aplica `..._usuarios`**.
- La segunda no hace nada.
- Los conteos de `gema_test` son iguales a los de `gema`.
- En `http://localhost:3000` aparece la **configuración inicial**. Después de crear el dueño, las ventas viejas se muestran con usuario "—".

- [ ] **Paso 4: Documentar el primer uso en el README**

Agregar al final de `README.md`:

```markdown
## Usuarios y primer ingreso

Después de la primera actualización con usuarios, al abrir `http://localhost:3000` aparece la pantalla **Configuración inicial** para crear el usuario del dueño (contraseña de al menos 8 caracteres). Desde **Usuarios** en el menú lateral, el dueño crea gerentes y empleados (PIN de 4 a 6 números).

- Cada persona entra tocando su tarjeta e ingresando su PIN o contraseña. La sesión dura 12 horas.
- **Cambiar usuario**, abajo en el menú lateral, vuelve al panel de usuarios.
- 5 intentos fallidos bloquean al usuario 5 minutos. El dueño o un gerente pueden desbloquearlo cargándole una clave nueva.
```

- [ ] **Paso 5: Commit**

```bash
git add README.md
git commit -m "Documentar primer ingreso y usuarios

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
