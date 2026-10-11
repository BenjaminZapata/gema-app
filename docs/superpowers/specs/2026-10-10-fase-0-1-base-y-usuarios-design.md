# Fase 0 (migración segura) y Fase 1 (usuarios y roles) — Diseño

Fecha: 2026-10-10
Origen: "Cambios para la app de gema a implementar.pdf" + pedido de usuarios por rol.

## 1. Contexto y restricciones

- La app corre en **una única PC del local**, en Docker (`docker-compose.prod.yml`, solo el contenedor `next-app`). MySQL corre en el host Windows y la app lo alcanza por `host.docker.internal:3306`.
- La PC de desarrollo **no** es la del local. Tiene una copia de la base con datos hasta el 24/06/2026 (445 ventas, 885 productos).
- **Ningún cambio de estructura puede borrar datos.** Todas las migraciones son aditivas: tablas nuevas, columnas nullable o con default.
- Verificado el 2026-10-10 sobre la copia local:
  - La estructura real es idéntica a `prisma/schema.prisma` (`prisma migrate diff` vacío).
  - `_prisma_migrations` existe pero está **vacía**. La base se creó con `db push` o importando `GemaDB.sql`.
  - La migración `20250514004935_definitivo` **no coincide** con la base real (`ventas.fecha` aparece como `VARCHAR`) y nunca se aplicó.
- La app se usa solo desde `http://localhost:3000` (`src/utils/Utils.ts`) y no es accesible desde internet.

## 2. Hoja de ruta general (para contexto)

| Fase | Contenido |
|---|---|
| **0** | Migración base, respaldo automático, migraciones en el despliegue, zona horaria |
| **1** | Usuarios, login, roles y permisos; usuario registrado en ventas y gastos |
| 2 | Ventas: escáner automático, descuentos, pagos múltiples, ticket A5, facturación, anulación |
| 3 | Stock: movimientos de stock, ingreso de mercadería, registro de actividad (solo dueño) |
| 4 | Caja de efectivo y gastos con `afecta_caja` |
| 5 | Clientes y cuenta corriente |
| 6 | Panel (KPIs, Top 10, alertas de stock irregular) |

Cada fase tiene su propio spec y su propio plan. Las reglas de negocio acordadas para las fases 2 a 6 están en el Anexo A, para que no se pierdan.

---

## 3. Fase 0 — Migración segura

### 3.1 Migración base
- Se elimina `prisma/migrations/20250514004935_definitivo/`.
- Se crea `prisma/migrations/0_baseline/migration.sql`, generado con
  `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`.
  Representa exactamente la base real actual.

### 3.2 Contenedor `migrador`
- `Dockerfile`: se agrega el target `migrador`, basado en la etapa `builder`, que ya tiene `node_modules` con el CLI de Prisma. También se agrega `tzdata` a la imagen de ejecución.
- `docker-compose.prod.yml`: se agrega el servicio `migrador` (perfil `herramientas`, sin `restart`), que usa `.env.production`. Ejecuta `node scripts/migrar.mjs`.
- `scripts/migrar.mjs`:
  1. Se conecta con `@prisma/client` y comprueba si existe la tabla `categorias` y si `_prisma_migrations` tiene una fila `0_baseline`.
  2. Si existen tablas de negocio y **no** existe la fila `0_baseline`, ejecuta `prisma migrate resolve --applied 0_baseline`. Esto marca la base como ya creada sin ejecutar SQL.
  3. Ejecuta `prisma migrate deploy`.
  4. Si algo falla, sale con código ≠ 0.

### 3.3 Respaldo
- Corre con un contenedor temporal `mysql:8.4`, así no depende de la ruta de instalación de MySQL en el host:
  `docker run --rm -v "%CD%\respaldos:/respaldos" -e MYSQL_PWD=... mysql:8.4 mysqldump -h host.docker.internal -u <usuario> --single-transaction --routines --result-file=/respaldos/gema-AAAAMMDD-HHMM.sql <base>`
  Se usa `--result-file` y no `>`, porque `>` lo interpretaría cmd en el host.
- Antes del primer despliegue se confirma con `docker ps` en la PC del local si MySQL corre en el host o en un contenedor. En ambos casos funciona `host.docker.internal:3306` si el puerto está publicado.
- `start.bat` extrae usuario, contraseña, host y base de `DATABASE_URL`; ya hoy parsea el host.
- Se agrega `respaldos/` a `.gitignore`.
- Si el respaldo falla o el archivo queda vacío, **se aborta el despliegue** sin tocar la base.

### 3.4 Nuevo orden de `start.bat`
1. `git pull` (como hoy) y validación de `.env.production` (como hoy).
2. Si falta `SESION_SECRETO` en `.env.production`, se genera uno aleatorio (64 caracteres, vía PowerShell) y se agrega al archivo (lo necesita la Fase 1).
3. **Respaldo** (3.3). Si falla, se aborta.
4. `docker compose build`.
5. `docker compose run --rm migrador`. Si falla, se aborta y se muestra la ruta del respaldo.
6. `docker compose up -d next-app`.
7. Limpieza de imágenes (como hoy).

### 3.5 Zona horaria
- `TZ=America/Argentina/Buenos_Aires` en el servicio `next-app` y en `migrador`.
- Prisma sigue guardando `DATETIME` en UTC, sin cambios para los datos existentes. La TZ afecta solo los cálculos en el servidor, como "hoy" o las 20:30.

### 3.6 Restaurar en caso de desastre
Se documenta en el README: `mysql -u root -p gema < respaldos\gema-AAAAMMDD-HHMM.sql`.

### 3.7 Verificación de la Fase 0
1. Crear `gema_test` como copia de la base local.
2. Contar filas de `ventas`, `detalledeventas`, `productos`, `gastos`, `categorias`, `proveedor` y `mediosdepago`.
3. Correr el flujo completo de `start.bat` apuntando a `gema_test`.
4. Verificar que:
   - Los conteos son iguales.
   - `_prisma_migrations` tiene `0_baseline` marcada como aplicada.
   - Una segunda corrida no hace nada.
   - El respaldo existe y se puede restaurar.

---

## 4. Fase 1 — Usuarios y roles

### 4.1 Roles y permisos

| Acción | Dueño | Gerente | Empleado |
|---|:-:|:-:|:-:|
| Ventas: generar, ver todas, modificar, anular, facturar, reimprimir | ✅ | ✅ | ✅ |
| Productos: ver (con costo, solo en la pantalla Productos), crear, editar, borrar, cambiar costo y precio, corregir stock | ✅ | ✅ | ✅ |
| Ingreso de mercadería (Fase 3) | ✅ | ✅ | ✅ |
| Categorías, proveedores, medios de pago: crear o borrar | ✅ | ✅ | ❌ |
| Caja: abrir, cerrar, asignar venta con caja cerrada (Fase 4) | ✅ | ✅ | ✅ |
| Historial de arqueos (Fase 4) | ✅ | ✅ | ❌ |
| Gastos: registrar cualquier tipo salvo Sueldos | ✅ | ✅ | ✅ |
| Gastos: ver, editar, eliminar | Todos | Todos | Solo los propios, nunca Sueldos |
| Gastos de tipo Sueldos | ✅ | ✅ | ❌ |
| Clientes: ver, vender a cuenta corriente, cobrar, alta, límite de crédito (Fase 5) | ✅ | ✅ | ✅ |
| Clientes: suspender, ajustar saldo, exportar a Excel (Fase 5) | ✅ | ✅ | ❌ |
| Panel (Fase 6) | ✅ | ✅ | ❌ |
| Ver quién hizo cada venta (columna "Usuario") | ✅ | ✅ | ✅ |
| Ver quién hizo cada gasto | ✅ | ✅ | Solo ve los propios |
| **Filtrar por usuario en cualquier pantalla** | ✅ | ❌ | ❌ |
| Registro de actividad (Fase 3) | ✅ | ❌ | ❌ |
| Usuarios: gestionar empleados | ✅ | ✅ | ❌ |
| Usuarios: gestionar gerentes y dueños | ✅ | ❌ | ❌ |
| Configuración (horario de cierre, umbrales) | ✅ | ❌ | ❌ |
| Cambiar la propia clave | ✅ | ✅ | ✅ |

Regla transversal: **nadie ve costos en la pantalla de Ventas.**

### 4.2 Modelo de datos (migración aditiva `<timestamp>_usuarios`)

Las migraciones posteriores a `0_baseline` usan el nombre con timestamp que genera `prisma migrate dev`. Así el orden alfabético siempre queda después de la base.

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
  claveHash        String            // bcrypt de la contraseña (dueño) o del PIN (gerente/empleado)
  activo           Boolean   @default(true)
  intentosFallidos Int       @default(0)
  bloqueadoHasta   DateTime? @db.DateTime(3)
  creado           DateTime  @default(now()) @db.DateTime(3)
  ultimoLogin      DateTime? @db.DateTime(3)

  ventas ventas[]
  gastos gastos[]
}
```

- `ventas.usuarioId Int?` y `gastos.usuarioId Int?`, ambos FK a `usuarios` con `ON DELETE RESTRICT`.
- Los registros existentes quedan con `NULL` y se muestran como "—".
- Los usuarios **no se borran, se desactivan**.
- Las demás tablas reciben `usuarioId` en la fase que las crea.

### 4.3 Claves
- **Dueño**: contraseña de al menos 8 caracteres.
- **Gerente y empleado**: PIN numérico de 4 a 6 dígitos.
- Ambos se guardan con `bcryptjs` (costo 10).
- Si un usuario cambia de rol entre dueño y otro rol, se exige cargar una clave nueva del tipo que corresponde.
- **Bloqueo**: después de 5 intentos fallidos, `bloqueadoHasta = ahora + 5 min`. Un login correcto pone `intentosFallidos` en 0.
- **No se puede** desactivar ni quitarle el rol al **último dueño activo**.

### 4.4 Sesión
- Cookie `gema_sesion`: JWT HS256 firmado con `jose` usando `SESION_SECRETO`. Es `httpOnly`, `SameSite=Lax`, `path=/` y dura **12 h**.
- Payload: `{ id, rol }`.
- Cada pedido a la API comprueba también en la base que el usuario exista y esté activo. Desactivar a alguien corta su acceso de inmediato.

### 4.5 Componentes nuevos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/auth/permisos.ts` | Lista de acciones (`"gastos.crear"`, `"usuarios.gestionarTodos"`, `"filtros.porUsuario"`, …) → roles permitidos. Exporta `puede(rol, accion)`. Sin dependencias. |
| `src/lib/auth/sesion.ts` | `firmarSesion`, `verificarSesion`, `setCookieSesion`, `borrarCookieSesion`. Usa `jose`. |
| `src/lib/auth/claves.ts` | Hash y verificación, validación de formato (PIN o contraseña), lógica de bloqueo. |
| `src/lib/auth/conPermiso.ts` | Envoltorio para handlers de `pages/api`: `conPermiso(accionesPorMetodo, handler)`. Responde 401 sin sesión válida y 403 si el rol no está permitido. Inyecta `req.usuario = { id, nombre, rol }`. |
| `src/middleware.ts` | En páginas (no en `/api`, `/login`, `/setup`, `_next`): sin cookie válida redirige a `/login`. Si el empleado entra a `/`, lo redirige a `/ventas`. |
| `src/hooks/useSesion.ts` + slice Redux `sesionSlice` | Usuario actual (`GET /api/auth/yo`) y `usePermiso(accion)` para ocultar elementos de la interfaz. |
| Interceptor axios | Ante un 401, redirige a `/login`. |

### 4.6 Endpoints

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/auth/usuarios` | Público | Usuarios activos: `{id, nombre, rol}`. Alimenta el panel de login. |
| `POST /api/auth/login` | Público | `{usuarioId, clave}`. Aplica el bloqueo y setea la cookie. |
| `POST /api/auth/logout` | Con sesión | Borra la cookie. |
| `GET /api/auth/yo` | Con sesión | Usuario actual. |
| `GET /api/auth/setup` · `POST /api/auth/setup` | Público, **solo si no existe ningún usuario** | Indica si hace falta el setup y crea el primer dueño. |
| `GET/POST /api/usuarios`, `PUT /api/usuarios/[id]` | Dueño: todos. Gerente: solo empleados | Alta, edición, rol, reseteo de clave, activar o desactivar. Sin DELETE. |
| `PUT /api/usuarios/yo/clave` | Con sesión | Cambiar la propia clave; exige la actual. |

### 4.7 Protección de endpoints existentes

| Endpoint | GET | POST / PUT / DELETE |
|---|---|---|
| `categories`, `suppliers`, `paymentmethods` | Todos | Dueño, gerente |
| `products` | Todos | Todos |
| `sales` | Todos. Las respuestas **no incluyen `preciocompra`** | Todos. Guarda `usuarioId` |
| `gastos` | Dueño y gerente: todos. Empleado: `usuarioId = propio AND tipo <> 'Sueldos'` | Empleado: no puede usar `tipo = Sueldos` y solo edita o borra los propios. Guarda `usuarioId` |

Además:
- La respuesta de `GET` de ventas incluye `usuario: {nombre}` para todos los roles (el empleado puede anular ventas ajenas y necesita saber de quién son). La de gastos lo incluye para dueño y gerente; el empleado solo recibe los propios.
- El parámetro `?usuarioId=` se acepta solo si el rol es dueño. Para cualquier otro rol se ignora.

### 4.8 Pantallas
- **`/setup`**: formulario "Crear dueño" con nombre, contraseña y confirmación. Solo existe si no hay usuarios.
- **`/login`**:
  - Grilla de tarjetas con los usuarios activos (nombre y rol).
  - Al tocar un dueño se pide contraseña; al tocar un gerente o empleado aparece un teclado numérico para el PIN. Enter confirma.
  - Mensajes: "Clave incorrecta (quedan N intentos)" y "Usuario bloqueado, reintentá en M minutos".
- **Navbar**:
  - Abajo: nombre y rol del usuario actual, botón **Cambiar usuario** (logout y `/login`) y **Cambiar mi clave**.
  - Ítem nuevo **Usuarios**, visible para dueño y gerente.
  - **Inicio (Panel)** oculto para el empleado.
- **`/usuarios`**: tabla con nombre, rol, estado y último login, más diálogos para crear o editar. El gerente solo ve y edita empleados.
- **Ventas y gastos**: columna "Usuario" para dueño y gerente. Selector "Filtrar por usuario" solo para el dueño.

### 4.9 Dependencias nuevas
`jose`, `bcryptjs` (+ `@types/bcryptjs`) y, como dependencia de desarrollo, `vitest`.

### 4.10 Errores
- 401 → la interfaz redirige a `/login`.
- 403 → toast "No tenés permiso para realizar esta acción".
- Los mensajes de login nunca revelan si falló el usuario o la clave más allá de lo indicado en 4.8.

### 4.11 Pruebas
- **Vitest (unitarias)**:
  - `permisos.ts`: la tabla 4.1 completa.
  - `claves.ts`: formato de PIN y contraseña, bloqueo tras 5 intentos y desbloqueo.
  - `conPermiso.ts`: 401, 403 y éxito, con sesión simulada.
  - Constructor del filtro de gastos para cada rol.
  - Regla del último dueño activo.
- **Prueba manual sobre `gema_test`**:
  - Setup del primer dueño.
  - Crear un gerente y un empleado.
  - Verificar la tabla 4.1 con cada rol, incluidos pedidos directos a la API con `curl` sin cookie y con cookie de empleado.
  - Bloqueo por PIN incorrecto.
  - Ventas y gastos viejos visibles con usuario "—".

---

## Anexo A — Reglas acordadas para fases posteriores

- **Descuentos (F2)**: solo porcentaje (0,01 % a 100 %), por línea. El precio final no puede quedar por debajo del costo; si pasa, aviso "El descuento excede el costo del producto.". El precio del catálogo no cambia.
- **Pagos múltiples (F2)**: renglones de pago. La venta se cierra solo si los pagos cubren el total. Las ventas existentes se migran a un renglón de pago cada una (`INSERT … SELECT`) y `ventas.mediosdepago` pasa a nullable.
- **Facturación (F2)**: **todas** las ventas se crean como "Pendiente de facturación" (ARCA). Hay una vista agrupada por día y medio de pago para marcarlas como facturadas en bloque. La casilla "¿El cliente solicita factura?" solo registra email y CUIT o razón social. Sin integración con ARCA.
- **Anulación (F2)**: la venta no se borra; queda "Anulada" con motivo obligatorio y usuario. El stock vuelve y la venta deja de contar en totales, caja y panel.
- **Costo histórico (F2)**: `detalledeventas` guarda el costo unitario al momento de la venta. Las ventas existentes se completan con el `preciocompra` actual (margen aproximado).
- **Montos**: hoy son `Int`. Se decide en F2 si se redondea a pesos o se migra a `Decimal`.
- **Copias express (punto 9 del PDF)**: eliminado.
- **Registro de actividad (F3)**: solo lo ve el dueño. Cada cambio se muestra como `Juan · ~~$5.000~~ $6.000`: el valor anterior tachado en rojo y el nuevo en verde, ambos en `font-weight: 500`.
- **Cuenta corriente (F5)**: una venta a cuenta corriente no entra a caja. El cobro de deuda sí entra a caja o al balance del medio de pago con que se abone. La morosidad (> 30 días) se cuenta desde el **último pago**. Un cliente suspendido no puede comprar a cuenta.
- **Caja (F4)**: zona horaria Argentina y cierre configurable (por defecto 20:30), según el PDF punto 6.
