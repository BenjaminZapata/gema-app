# Fase 4 (caja de efectivo y gastos) — Diseño

Fecha: 2026-10-12
Origen: "Cambios para la app de gema a implementar.pdf" (puntos 6 "Gestión de Caja Física de Efectivo" y 7 "Afectación Opcional de Gastos a la Caja Diaria") + Anexo A de `2026-10-10-fase-0-1-base-y-usuarios-design.md` + decisiones del usuario del 2026-10-12.

Rama: `fase-4-caja`, que sale de `fase-3-stock` (usa los pagos de ventas de la Fase 2).

## 1. Alcance

1. Sesiones de caja: abrir con fondo inicial, retiros e ingresos de efectivo, cerrar con conteo a ciegas.
2. Ventas en efectivo sin caja abierta (antes de abrir o después de cerrar): quedan pendientes y se suman al abrir la siguiente.
3. Recuadro de estado de caja en Ventas (verde, amarillo, rojo) sin montos.
4. Gastos con medio de pago propio y la casilla "Descontar este gasto de la caja del día".
5. Historial de cajas con detalle y desglose por día.
6. Configuración de la hora de cierre (solo dueño).
7. Desglose del día por medio de pago que descuenta los gastos que afectan caja.

Fuera de alcance: panel con KPIs y ganancia neta (Fase 6, que usará los gastos con o sin `afectaCaja`); cuenta corriente (Fase 5); más de una caja física.

Restricciones que siguen valiendo: ninguna migración borra datos; `start.bat` respalda y migra.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Cajas | Una sola caja física. Solo puede haber una sesión abierta a la vez. |
| Venta en efectivo sin caja abierta | No se bloquea. El pago queda "pendiente de conciliación" y se suma a la próxima caja que se abra. Vale igual antes de abrir y después de cerrar. |
| Cierre | Conteo a ciegas: se carga lo contado sin ver el esperado. Después se muestra la diferencia; si no es 0, el motivo es obligatorio. |
| Retiro al cerrar | Se carga "Queda en caja para mañana"; el retiro (contado − queda) se registra solo. Al abrir la siguiente caja se propone ese monto como fondo. |
| Fondo distinto al que quedó | Se permite; la diferencia queda registrada como ajuste de apertura. |
| Retiros e ingresos durante el día | Botón "Retiro / Ingreso de efectivo" con motivo obligatorio, para los tres roles. |
| Caja abierta de un día para otro | Sigue siendo la misma sesión, con alerta roja. El cierre desglosa el efectivo de ventas por día. |
| Historial de cajas | Lo ven los tres roles. |
| Abrir, cerrar, retirar, ingresar | Los tres roles. |
| Montos en el recuadro | El recuadro no muestra montos (la PC está junto al mostrador). El esperado se ve en el panel "Resumen" oculto. |
| Hora de cierre | Configurable por el dueño; valor inicial 20:30. |
| Gasto que afecta caja | Si es en efectivo, resta del efectivo esperado de la caja. Si es digital, resta del balance de ese medio en el desglose del día. Siempre cuenta como gasto para la ganancia (Fase 6). |
| Gastos existentes | Reciben `medioId` leyendo el prefijo de Observaciones; `afectaCaja = false`; el texto de Observaciones no se modifica. |

## 3. Modelo de datos

Migración aditiva `fase4_caja` (estructura) + `fase4_caja_datos` (datos), creadas con un solo `migrate dev --create-only` cada una y aplicadas con `migrate deploy`.

### 3.1 `mediosdepago` (columna nueva)

| Columna | Tipo | Notas |
|---|---|---|
| `esEfectivo` | `Boolean` | default `false`. La migración de datos lo pone en `true` donde `UPPER(nombre) = 'EFECTIVO'`. |

En el diálogo de medios de pago se agrega una casilla "Es efectivo" al crear.

### 3.2 Tabla nueva `cajas`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `Int` PK | |
| `abiertaEn` | `DATETIME(3)` | |
| `abiertaPorId` | `Int` null, FK `usuarios` | solo es `NULL` en la caja histórica |
| `fondoInicial` | `Int` | ≥ 0 |
| `ajusteApertura` | `Int` | `fondoInicial − quedaParaManana` de la caja anterior (0 si no hay anterior) |
| `abiertaUnica` | `Int` null, **único** | `1` mientras está abierta, `NULL` al cerrar. Garantiza una sola abierta (MySQL admite varios `NULL` en un índice único). |
| `cerradaEn` | `DATETIME(3)` null | |
| `cerradaPorId` | `Int` null, FK `usuarios` | |
| `esperado` | `Int` null | foto al cerrar |
| `contado` | `Int` null | |
| `diferencia` | `Int` null | `contado − esperado` |
| `motivoDiferencia` | `VARCHAR(255)` null | obligatorio si `diferencia ≠ 0` |
| `quedaParaManana` | `Int` null | `0 ≤ quedaParaManana ≤ contado` |

### 3.3 Tabla nueva `movimientoscaja`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `Int` PK | |
| `cajaId` | `Int` null, FK `cajas` | `NULL` = pendiente (solo para devoluciones sin caja abierta) |
| `tipo` | enum `TipoMovimientoCaja` | `INGRESO`, `RETIRO`, `RETIRO_CIERRE`, `DEVOLUCION` |
| `monto` | `Int` | > 0; el signo lo da el tipo (`INGRESO` suma, los demás restan) |
| `motivo` | `VARCHAR(255)` | obligatorio |
| `usuarioId` | `Int`, FK `usuarios` | |
| `fecha` | `DATETIME(3)` | |
| `ventaId` | `Int` null, FK `ventas` | solo `DEVOLUCION` |

### 3.4 `pagosventa` (columna nueva)

| Columna | Tipo | Notas |
|---|---|---|
| `cajaId` | `Int` null, FK `cajas` | solo en pagos con medio `esEfectivo`. `NULL` con medio en efectivo = pendiente de conciliación. |

**Pagos existentes:** los pagos en efectivo anteriores al control de caja no deben aparecer como pendientes. La migración de datos crea una caja **"Histórica"** ya cerrada y les asigna todos los pagos en efectivo existentes:
- `abiertaEn` = fecha de la venta más vieja; `cerradaEn` = momento de la migración.
- `fondoInicial`, `ajusteApertura`, `esperado`, `contado`, `diferencia` y `quedaParaManana` en 0.
- `motivoDiferencia` = "Caja histórica: ventas anteriores al control de caja".
- `abiertaPorId` y `cerradaPorId` = `NULL` (la crea el sistema). Así no depende de que exista un usuario: en la PC del local la migración corre antes de que se cree el dueño.
- Si no hay ningún pago en efectivo, no se crea.

Como queda con `quedaParaManana = 0`, la primera apertura real propone fondo 0 y registra como ajuste el fondo que se cargue.

### 3.5 `gastos` (columnas nuevas)

| Columna | Tipo | Notas |
|---|---|---|
| `medioId` | `Int` null, FK `mediosdepago` | |
| `afectaCaja` | `Boolean` | default `false` |
| `cajaId` | `Int` null, FK `cajas` | solo si `afectaCaja` y el medio es efectivo; `NULL` en ese caso = pendiente |

Migración de datos de gastos existentes: `medioId` = id del medio cuyo nombre coincide con el texto completo de Observaciones o con su prefijo antes de `" - "` (sin distinguir mayúsculas). `afectaCaja` queda `false`. Observaciones no se toca.

### 3.6 Tabla nueva `configuracion`

| Columna | Tipo |
|---|---|
| `clave` | `VARCHAR(50)` PK |
| `valor` | `VARCHAR(255)` |

La migración de datos inserta `('horaCierre', '20:30')`.

## 4. Cálculos — `src/lib/caja/calculos.ts` (puros)

- `esperadoDeCaja({ fondoInicial, pagosEfectivo, ingresos, retiros, gastosEfectivo })` → `fondoInicial + pagosEfectivo + ingresos − retiros − gastosEfectivo` (retiros incluye `RETIRO`, `RETIRO_CIERRE` y `DEVOLUCION`).
- `validarCierre({ esperado, contado, motivo, quedaParaManana })` → error si `contado` no es entero ≥ 0, si hay diferencia y el motivo está vacío, o si `quedaParaManana` no está entre 0 y `contado`. Devuelve `{ diferencia, retiro }`.
- `estadoDeCaja({ abierta, pendientes, ahora, horaCierre, abiertaEn })` → `"VERDE" | "AMARILLO" | "ROJO_CIERRE" | "ROJO_OTRO_DIA" | "SIN_CAJA"`, con esta prioridad:
  1. Abierta y `abiertaEn` es de un día anterior (hora Argentina) → `ROJO_OTRO_DIA`.
  2. Abierta y `ahora ≥ horaCierre` (hora Argentina) → `ROJO_CIERRE`.
  3. Abierta → `VERDE`.
  4. No abierta y `pendientes > 0` → `AMARILLO`.
  5. No abierta → `SIN_CAJA`.
- `desglosePorDia(pagos: { fecha, monto }[])` → `[{ dia, total }]` en hora Argentina (reusa `diaArgentina`).
- `validarHora("20:30")` → formato `HH:MM` 00:00–23:59.

## 5. Servicio — `src/lib/caja/servicio.ts`

Error propio `ErrorDeCaja(status, mensaje)`.

- `estadoActual()` → `{ caja: { id, abiertaEn, abiertaPor } | null, pendientes: { cantidad, monto }, esperado: number | null, horaCierre, fondoPropuesto }`. `pendientes` = pagos en efectivo de ventas `ACTIVA` con `cajaId NULL` + gastos pendientes + devoluciones pendientes (monto neto).
- `abrirCaja(fondoInicial, usuarioId)`: en una transacción crea la caja con `abiertaUnica = 1` (si ya hay una abierta, el índice único falla → 409 "Ya hay una caja abierta"), calcula `ajusteApertura` contra la última caja cerrada y asigna a la caja nueva todos los pendientes (pagos, gastos y devoluciones). Devuelve también cuántos y cuánto se sumó.
- `registrarMovimiento(tipo INGRESO|RETIRO, monto, motivo, usuarioId)`: requiere caja abierta (409 si no).
- `cerrarCaja({ contado, motivo, quedaParaManana }, usuarioId)`: en una transacción bloquea la caja abierta (`SELECT … FOR UPDATE`), calcula el esperado, valida con `validarCierre`, guarda la foto, crea `RETIRO_CIERRE` si el retiro es > 0 y pone `abiertaUnica = NULL`. Devuelve `{ esperado, contado, diferencia, retiro, desglosePorDia }`.
- `listarCajas()`: del más nuevo al más viejo, con usuarios y montos.
- `detalleCaja(id)`: movimientos, pagos en efectivo (con número de venta), gastos que descontaron, `desglosePorDia`, y el esperado recalculado si está abierta.
- `leerHoraCierre()` / `guardarHoraCierre(valor)`.

### 5.1 Enganches

- `crearVenta` (Fase 2): para cada pago con medio `esEfectivo`, `cajaId` = caja abierta o `NULL`.
- `modificarVenta`: los pagos nuevos siguen la misma regla.
- `anularVenta`: si algún pago en efectivo de la venta pertenece a una caja **cerrada**, crea un movimiento `DEVOLUCION` por ese monto en la caja abierta (o pendiente si no hay). Si pertenece a la caja abierta o está pendiente, no hace falta movimiento: la venta anulada deja de sumar.
- Gastos: al crear o editar, si `afectaCaja` y el medio es efectivo, `cajaId` = caja abierta o `NULL`; si no, `cajaId = NULL`. Un gasto con `cajaId` de una caja **cerrada** no se puede editar ni borrar (409 "Ese gasto ya está en una caja cerrada").

## 6. API

| Endpoint | Permiso |
|---|---|
| `GET /api/caja` (estado actual) | `caja.operar` |
| `POST /api/caja/abrir` `{ fondoInicial }` | `caja.operar` |
| `POST /api/caja/movimiento` `{ tipo, monto, motivo }` | `caja.operar` |
| `POST /api/caja/cerrar` `{ contado, motivo?, quedaParaManana }` | `caja.operar` |
| `GET /api/caja/historial` | `caja.historial` |
| `GET /api/caja/[id]` | `caja.historial` |
| `GET/PUT /api/configuracion` `{ horaCierre }` | GET `sesion.usar`, PUT `configuracion.editar` |

Gastos: `POST/PUT /api/gastos` aceptan `medioId` (obligatorio en gastos nuevos) y `afectaCaja`.

## 7. Interfaz

### 7.1 Recuadro de caja en Ventas

Arriba a la derecha de la página de Ventas, siempre visible, sin montos. Se actualiza al cargar la página, después de cada venta y cada minuto (para la hora de cierre).

| Estado | Color | Texto | Botones |
|---|---|---|---|
| `VERDE` | verde | "Caja abierta · desde 09:02 (Juan)" | Retiro/Ingreso, Cerrar caja |
| `AMARILLO` | amarillo, parpadeo suave | "N ventas en efectivo sin abrir caja" | Abrir caja |
| `SIN_CAJA` | gris | "Caja cerrada" | Abrir caja |
| `ROJO_CIERRE` | rojo | "Horario de cierre cumplido. Por favor, realiza el conteo de efectivo y cierra la caja del día" | Retiro/Ingreso, Cerrar caja |
| `ROJO_OTRO_DIA` | rojo | "Caja abierta desde el 11/10: cerrala y abrí una nueva" | Cerrar caja |

En el formulario de venta, si no hay caja abierta y se elige un medio en efectivo, aparece arriba el aviso "Recordatorio: No has registrado el fondo inicial de caja de hoy" (no bloquea).

### 7.2 Diálogos

- **Abrir caja**: "Fondo inicial" precargado con `fondoPropuesto`. Si hay pendientes: "Se registraron $X en efectivo antes de la apertura. Estos $X se sumarán automáticamente a la caja del día".
- **Retiro / Ingreso**: tipo (radio), monto, motivo.
- **Cerrar caja** (tres pasos en el mismo diálogo):
  1. "Efectivo contado" (sin mostrar el esperado).
  2. Resultado: esperado, contado, diferencia (verde si 0; rojo si falta; ámbar si sobra). Si hay diferencia, "Motivo" obligatorio.
  3. "Queda en caja para mañana" (precargado con el fondo inicial de la sesión; no más que lo contado) y "Retiro: $X". Si la sesión abarcó más de un día, tabla de efectivo de ventas por día. Botón "Cerrar caja".

### 7.3 Panel "Resumen" (Ventas)

- Sección "Caja": efectivo esperado ahora (o "Caja cerrada") y pendientes de conciliación.
- El desglose del día por medio de pago resta los gastos del día que afectan caja de cada medio.

### 7.4 Página "Caja" (`/caja`, menú, los tres roles)

- Tabla de sesiones: apertura (fecha, usuario, fondo), cierre (fecha, usuario), esperado, contado, diferencia (con color) y motivo. La abierta aparece primero como "Abierta".
- Detalle (diálogo): movimientos, ventas en efectivo (N° de venta y monto), gastos que descontaron, ajuste de apertura y desglose por día.

### 7.5 Gastos

- Selector "Medio de pago" (de la tabla de medios, ya no texto en Observaciones), obligatorio.
- Casilla "Descontar este gasto de la caja del día": al elegir un medio cambia a marcada si es efectivo y a desmarcada si no; el usuario puede cambiarla.
- La lista muestra el medio y "Descontado de caja" cuando corresponde. El filtro por método usa `medioId`.

### 7.6 Configuración (`/configuracion`, solo dueño)

- Campo "Hora de cierre de caja" (HH:MM). Ítem en el menú solo para el dueño; el middleware redirige a los demás.

## 8. Permisos

Nuevos en `src/lib/auth/permisos.ts`:
- `caja.operar`: los tres roles.
- `caja.historial`: los tres roles.
- `configuracion.editar` ya existe (solo dueño).

## 9. Pruebas y verificación

**Unitarias**: `esperadoDeCaja`; `validarCierre` (sin diferencia, faltante sin motivo, sobrante con motivo, `quedaParaManana` mayor que lo contado o negativo); `estadoDeCaja` (los cinco estados y la prioridad de `ROJO_OTRO_DIA` sobre `ROJO_CIERRE`, con horas de Argentina); `desglosePorDia`; `validarHora`; permisos.

**Integración contra `gema_dev`**:
- Venta en efectivo sin caja → pago pendiente; abrir con fondo 10.000 → la caja la absorbe y el esperado es 12.000 (caso del PDF).
- Dos aperturas simultáneas → una sola pasa (409 la otra).
- Retiro 3.000 e ingreso 500 → esperado ajustado; retiro sin caja → 409.
- Gasto en efectivo que afecta caja → resta; gasto digital que afecta caja → no toca el efectivo.
- Cerrar: contado distinto sin motivo → 400; con motivo → guarda foto, `RETIRO_CIERRE`, caja cerrada; abrir la siguiente propone `quedaParaManana`; fondo distinto → `ajusteApertura`.
- Venta en efectivo después del cierre → pendiente, la absorbe la caja siguiente.
- Anular una venta de una caja cerrada → `DEVOLUCION` en la caja abierta; de la caja abierta → el esperado baja sin movimiento.
- Gasto de una caja cerrada → no se puede editar ni borrar.
- Caja abierta de un día para otro → `desglosePorDia` con dos días.

**Migración**: ensayo en `gema_test`: conteos iguales; un medio con `esEfectivo`; caja histórica creada y con todos los pagos en efectivo existentes; 0 pendientes después de migrar; gastos con `medioId` según su prefijo y Observaciones intactas; `horaCierre = 20:30`.

**Navegador** (tres roles): venta en efectivo sin caja (amarillo + recordatorio), abrir con el aviso de pendientes, retiro, recuadro rojo tras la hora de cierre (configurar una hora pasada), cierre a ciegas con diferencia y motivo, venta después del cierre que pasa a la caja siguiente, gasto en efectivo que descuenta, historial y detalle, configuración solo para el dueño.
