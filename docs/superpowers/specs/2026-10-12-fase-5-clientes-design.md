# Fase 5 (clientes y cuenta corriente) — Diseño

Fecha: 2026-10-12
Origen: "Cambios para la app de gema a implementar.pdf" (punto 3 "Módulo de clientes" y 3.1 "Cuenta Corriente como medio de pago") + Anexo A de `2026-10-10-fase-0-1-base-y-usuarios-design.md` + decisiones del usuario del 2026-10-12.

Rama: `fase-5-clientes`, que sale de `fase-4-caja` (los cobros en efectivo entran a la caja).

## 1. Alcance

1. Ficha de clientes: alta, edición, límite de crédito, suspensión y rehabilitación.
2. Cuenta corriente como medio de pago en la venta, con validación de límite, morosidad y suspensión.
3. Cobro de deuda (entra a caja si es efectivo, o al balance del medio si es digital).
4. Ajuste manual de saldo con observación obligatoria.
5. Historial de movimientos por cliente con filtro de fechas y exportación a Excel (.xlsx).
6. Alerta de deuda morosa.

Fuera de alcance: envío de resúmenes por email; panel con KPIs de clientes (Fase 6).

Restricciones: ninguna migración borra datos; `start.bat` respalda y migra.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Saldo | Guardado en `clientes.saldo` y actualizado en la misma transacción que cada movimiento. Cada movimiento guarda el saldo resultante. |
| Morosidad | Moroso si `saldo > 0` y pasaron **más de 30 días** desde la fecha más reciente entre `ultimoPagoEn` y `deudaDesde`. `deudaDesde` es la última vez que el saldo pasó de ≤ 0 a > 0. |
| Venta a cuenta | Un renglón de pago "Cuenta Corriente" por venta, combinable con otros medios. El monto de ese renglón suma a la deuda. No entra a caja. |
| Rechazos (textos exactos) | Límite: `Venta rechazada: El monto supera el límite de crédito disponible ($X disponibles).` · Morosidad: `Venta rechazada: El cliente presenta más de 30 días sin registrar pagos. Debe abonar la deuda pendiente antes de fiar nuevamente.` · Suspendido: `Venta rechazada: El cliente se encuentra Suspendido.` |
| Disponible | `max(0, limiteCredito − saldo)`. Con límite 0 no se le puede fiar. |
| Anulación | Una venta anulada que tenía cuenta corriente registra `ANULACION` y baja el saldo. |
| Modificar pagos | No se puede agregar, quitar ni cambiar el renglón de cuenta corriente (409 `Los pagos a cuenta corriente no se pueden modificar: anulá la venta y cargala de nuevo.`). |
| Facturación | El renglón de cuenta corriente se factura como cualquier otro (la venta ocurrió). |
| Cobro | Monto entero > 0 y ≤ saldo; medio que no sea cuenta corriente. Efectivo: entra a la caja abierta o queda pendiente. Digital: suma al balance de ese medio en el desglose del día. |
| Ajuste | Monto entero distinto de 0 (positivo suma deuda, negativo resta) y observación obligatoria. No entra a caja. El saldo no puede quedar negativo. |
| Exportación | Archivo `.xlsx` con `exceljs`: fecha, tipo, detalle, monto, saldo; filtro desde/hasta. |
| Permisos | Ver, dar de alta, editar (incluido el límite), cobrar, vender a cuenta y exportar: los tres roles. Suspender/rehabilitar y ajustar saldo: dueño y gerente. |
| Borrar clientes | No existe (se suspende). |

## 3. Modelo de datos

Migración `fase5_clientes` (estructura) + `fase5_clientes_datos` (datos).

### 3.1 Tabla nueva `clientes`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `Int` PK | |
| `nombre` | `VARCHAR(191)` | obligatorio |
| `telefono` | `VARCHAR(50)` | obligatorio |
| `email` | `VARCHAR(191)` null | |
| `limiteCredito` | `Int` | ≥ 0, default 0 |
| `saldo` | `Int` | default 0 |
| `estado` | enum `EstadoCliente` (`ACTIVO`, `SUSPENDIDO`) | default `ACTIVO` |
| `deudaDesde` | `DATETIME(3)` null | |
| `ultimoPagoEn` | `DATETIME(3)` null | |
| `ultimoMovimientoEn` | `DATETIME(3)` null | |
| `creadoEn` | `DATETIME(3)` | |
| `creadoPorId` | `Int` null, FK `usuarios` | |

Índices: `nombre`, `telefono`.

### 3.2 Tabla nueva `movimientoscliente`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `Int` PK | |
| `clienteId` | `Int`, FK `clientes` | |
| `tipo` | enum `TipoMovimientoCliente` (`COMPRA`, `PAGO`, `AJUSTE`, `ANULACION`) | |
| `monto` | `Int` | efecto con signo sobre el saldo: COMPRA +, PAGO −, AJUSTE ±, ANULACION − |
| `saldoNuevo` | `Int` | |
| `ventaId` | `Int` null, FK `ventas` | COMPRA y ANULACION |
| `medioId` | `Int` null, FK `mediosdepago` | PAGO |
| `cajaId` | `Int` null, FK `cajas` | PAGO en efectivo (`NULL` = pendiente) |
| `observacion` | `VARCHAR(255)` null | obligatoria en AJUSTE |
| `usuarioId` | `Int`, FK `usuarios` | |
| `fecha` | `DATETIME(3)` | |

Índices: `(clienteId, fecha)`, `cajaId`.

### 3.3 Otras tablas

- `mediosdepago.esCuentaCorriente` `Boolean` default `false`. La migración de datos crea el medio `CUENTA CORRIENTE` con `esCuentaCorriente = true` si no existe ninguno con ese nombre (sin distinguir mayúsculas), o marca el existente.
- `ventas.clienteId` `Int` null, FK `clientes`.

## 4. Lógica pura — `src/lib/clientes/reglas.ts`

- `esMoroso({ saldo, deudaDesde, ultimoPagoEn }, ahora)` → boolean (regla de §2; 30 días = 30 × 24 h).
- `disponible({ limiteCredito, saldo })` → `max(0, limite − saldo)`.
- `validarVentaACuenta(cliente, monto, ahora)` → `null` o el texto exacto de rechazo, en este orden: suspendido, moroso, límite.
- `nuevoSaldo(saldoAnterior, efecto)` y `nuevaDeudaDesde(saldoAnterior, saldoNuevo, deudaDesdeAnterior, ahora)` → `ahora` si pasa de ≤ 0 a > 0; `null` si queda ≤ 0; si no, el anterior.
- `validarCobro(saldo, monto)` y `validarAjuste(saldo, monto, observacion)` → errores legibles.

## 5. Servicio — `src/lib/clientes/servicio.ts`

- `crearCliente`, `editarCliente` (nombre, teléfono, email, límite), `cambiarEstado(id, estado)`.
- `listarClientes(busqueda?)` → con `moroso` y `disponible` calculados.
- `fichaCliente(id)` → cliente + movimientos (con detalle de productos de cada compra).
- `registrarCompra(tx, { clienteId, ventaId, monto, usuarioId })` (lo usa `crearVenta`): bloquea la fila del cliente (`FOR UPDATE`), valida con `validarVentaACuenta`, actualiza saldo y fechas, crea el movimiento.
- `registrarAnulacion(tx, { ventaId, usuarioId })` (lo usa `anularVenta`).
- `cobrar(id, { monto, medioId }, usuarioId)`: valida, asigna caja si es efectivo (`cajaAbiertaId`, Fase 4), actualiza `ultimoPagoEn`.
- `ajustar(id, { monto, observacion }, usuarioId)`.
- `historialXlsx(id, desde?, hasta?)` → `Buffer`.

### 5.1 Enganches

- `crearVenta`: si un renglón usa un medio `esCuentaCorriente`, el cuerpo debe traer `clienteId` (400 `Elegí el cliente para la cuenta corriente`); como máximo un renglón de cuenta corriente. Llama a `registrarCompra` dentro de la transacción y guarda `ventas.clienteId`.
- `anularVenta`: si la venta tiene `clienteId`, `registrarAnulacion`.
- `modificarVenta`: si los pagos actuales o los nuevos incluyen cuenta corriente y difieren en ese renglón → 409 (texto de §2).
- Caja (Fase 4): el esperado suma `cobrosEfectivo` (movimientos `PAGO` con `cajaId` de la caja); los pendientes incluyen cobros en efectivo sin caja; `abrirCaja` los asigna; el detalle de caja los lista.
- Resumen del día: los cobros del día por medio digital suman al desglose por medio (se agregan a `EstadoCaja` como `cobrosHoyPorMedio`).

## 6. API

| Endpoint | Permiso |
|---|---|
| `GET/POST /api/clientes` (`?q=`) | `clientes.ver` / `clientes.editar` |
| `GET/PUT /api/clientes/[id]` | `clientes.ver` / `clientes.editar` |
| `POST /api/clientes/[id]/estado` `{ estado }` | `clientes.suspender` |
| `POST /api/clientes/[id]/pago` `{ monto, medioId }` | `clientes.cobrar` |
| `POST /api/clientes/[id]/ajuste` `{ monto, observacion }` | `clientes.ajustar` |
| `GET /api/clientes/[id]/historial.xlsx?desde&hasta` | `clientes.exportar` |

`POST /api/sales` acepta `clienteId` opcional.

## 7. Interfaz

### 7.1 Venta

- Al elegir un medio de cuenta corriente en un renglón de pago, aparece un buscador de clientes (nombre o teléfono). La tarjeta del cliente muestra saldo, disponible y la alerta si está suspendido o moroso.
- El formulario muestra el rechazo exacto antes de confirmar; el servidor valida igual.
- La lista de ventas muestra "Cuenta corriente: [cliente]" en las ventas a cuenta.

### 7.2 Página "Clientes" (`/clientes`)

- Lista con buscador: nombre, teléfono, saldo, límite, disponible, estado y la alerta roja `Cuenta con Deuda Morosa: +30 días sin pagos`. Botón "Nuevo cliente".
- Ficha (`/clientes/[id]`): datos con "Editar"; botones "Agregar pago", "Ajustar saldo" (dueño y gerente), "Suspender"/"Rehabilitar" (dueño y gerente); historial con desde/hasta y **[ Descargar Historial a Excel ]**.
- Cada compra del historial muestra el N° de venta y los productos (cantidad × nombre).

## 8. Permisos

Nuevos: `clientes.ver`, `clientes.editar`, `clientes.cobrar`, `clientes.exportar` (los tres roles); `clientes.suspender`, `clientes.ajustar` (dueño y gerente).

## 9. Pruebas

**Unitarias**: `esMoroso` (sin deuda, deuda reciente, 31 días sin pagos, pagó hace 5 días aunque la deuda es vieja, nunca pagó y la primera compra a cuenta tiene 31 días); `disponible`; `validarVentaACuenta` (orden de rechazos y textos exactos); `nuevaDeudaDesde`; `validarCobro`; `validarAjuste`.

**Integración**: venta a cuenta suma saldo y crea COMPRA; venta que supera el límite → 400 con "$X disponibles"; cliente suspendido → 400; moroso → 400; venta mixta efectivo + cuenta; anulación baja el saldo; modificar el renglón de cuenta → 409; cobro en efectivo entra al esperado de la caja abierta (o pendiente); cobro mayor al saldo → 400; ajuste sin observación → 400 y con observación deja el saldo correcto; ajuste que deja saldo negativo → 400; dos ventas a cuenta simultáneas al mismo cliente cerca del límite → una sola pasa; exportación devuelve un .xlsx con una fila por movimiento.

**Migración**: ensayo en `gema_test`: conteos iguales; medio `CUENTA CORRIENTE` creado (o el existente marcado).

**Navegador** (tres roles): alta de cliente, venta a cuenta mixta, rechazos, ficha con historial, cobro en efectivo y su reflejo en la caja, ajuste y suspensión solo para dueño/gerente, descarga del Excel.
