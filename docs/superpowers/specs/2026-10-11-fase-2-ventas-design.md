# Fase 2 (ventas) — Diseño

Fecha: 2026-10-11
Origen: "Cambios para la app de gema a implementar.pdf" (puntos 1, 2, 5 y 8) + Anexo A de `2026-10-10-fase-0-1-base-y-usuarios-design.md` + decisiones tomadas con el usuario el 2026-10-11.

## 1. Alcance

Una sola fase (el usuario eligió no partirla) con:

1. Carga por escáner o código completo.
2. Descuentos por línea en porcentaje.
3. Pagos múltiples por venta.
4. Costo histórico por línea.
5. Anulación (reemplaza el borrado).
6. Modificar venta (solo pagos y datos de factura).
7. Ticket A5 no fiscal.
8. Facturación: estado por renglón de pago y vista "Facturación".

Fuera de alcance: "Cuenta Corriente" como medio de pago (Fase 5), caja y venta con caja cerrada (Fase 4), registro de actividad y movimientos de stock (Fase 3), panel con KPIs (Fase 6), integración con ARCA (nunca).

Restricciones que siguen valiendo: ninguna migración borra datos; la app corre en Docker en la PC del local con MySQL en el host; `start.bat` hace respaldo y migra.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Montos | Siguen siendo `Int` (pesos). |
| Redondeo | Solo en líneas **con descuento**: el subtotal de la línea se redondea a la **decena más cercana**, la mitad hacia arriba ($127,50 → $130; $122 → $120; $125 → $130). Las líneas sin descuento quedan como `precio × cantidad`. |
| Descuento | Solo porcentaje, por línea, de 0,01 % a 100 %. Se guarda como entero en centésimos de punto (`1500` = 15 %). |
| Debajo del costo | **Nadie** puede (ni dueño ni gerente). Regla: si la línea tiene descuento, `subtotal ≥ costo × cantidad`, evaluado **después** de redondear. Mensaje: "El descuento excede el costo del producto." Las líneas sin descuento no se controlan. |
| Vuelto | No existe. Los pagos deben sumar **exactamente** el total. El ticket no muestra vuelto. |
| Modificar venta | Solo el reparto entre medios de pago y los datos de factura. Cambiar productos o cantidades = anular y cargar una nueva. |
| Anular venta facturada | Se permite con aviso; la venta queda con `requiereNotaCredito`. |
| Facturación | Por **renglón de pago**. Grupos por día (hora Argentina) y medio de pago. La venta figura "Facturada" si todos sus renglones lo están, "Facturada parcial" si algunos, "Pendiente" si ninguno. |
| Ventas existentes | La migración les crea un renglón de pago y lo marca **facturado** (también en el local, al correr `start.bat`). |
| Precios | Los calcula el servidor desde la base. El navegador solo manda códigos, cantidades, % de descuento, pagos y datos de factura. |
| Fecha de la venta | La pone el servidor. |
| Permisos | Los tres roles pueden crear, modificar, anular y facturar (decisión de Fase 1). |

## 3. Modelo de datos

Migración aditiva `fase2_ventas`.

### 3.1 `ventas` (columnas nuevas)

| Columna | Tipo | Notas |
|---|---|---|
| `estado` | enum `EstadoVenta` (`ACTIVA`, `ANULADA`) | default `ACTIVA` |
| `anuladaEn` | `DATETIME(3)` null | |
| `anuladaPorId` | `Int` null, FK `usuarios` | |
| `motivoAnulacion` | `VARCHAR(255)` null | obligatorio al anular |
| `requiereNotaCredito` | `Boolean` | default `false` |
| `solicitaFactura` | `Boolean` | default `false` |
| `facturaEmail` | `VARCHAR(191)` null | obligatorio si `solicitaFactura` |
| `facturaCuitRazon` | `VARCHAR(191)` null | opcional |
| `modificadaEn` | `DATETIME(3)` null | |
| `modificadaPorId` | `Int` null, FK `usuarios` | |

`ventas.mediosdepago` pasa a **nullable**. Las ventas nuevas lo dejan en `NULL`; queda solo como dato histórico. Ningún código nuevo lo lee: todo sale de `pagosventa`.

`ventas.total` se mantiene y es la suma de los `subtotal` de sus líneas.

### 3.2 `detalledeventas` (columnas nuevas)

| Columna | Tipo | Notas |
|---|---|---|
| `descuentoCentesimos` | `Int` | default `0`; rango `0..10000` |
| `subtotal` | `Int` | monto final de la línea, ya redondeado |
| `costounitario` | `Int` | `preciocompra` del producto al momento de la venta |

`preciounitario` sigue siendo el precio de lista del momento.

### 3.3 Tabla nueva `pagosventa`

| Columna | Tipo |
|---|---|
| `id` | `Int` PK autoincrement |
| `ventaId` | `Int`, FK `ventas` |
| `medioId` | `Int`, FK `mediosdepago` |
| `monto` | `Int` (> 0) |
| `facturado` | `Boolean`, default `false` |
| `facturadoEn` | `DATETIME(3)` null |
| `facturadoPorId` | `Int` null, FK `usuarios` |

Índices: `ventaId`, y `(facturado, medioId)` para la vista de facturación.

### 3.4 Datos existentes (dentro de la misma migración)

```sql
INSERT INTO pagosventa (ventaId, medioId, monto, facturado, facturadoEn)
  SELECT id, mediosdepago, total, true, fecha FROM ventas;

UPDATE detalledeventas d JOIN productos p ON p.id = d.productocodigo
  SET d.subtotal = d.preciounitario * d.cantidad,
      d.costounitario = p.preciocompra;
```

Las columnas nuevas de `detalledeventas` se crean con default `0` y luego se completan con el `UPDATE`. El costo de las ventas viejas es el costo actual (margen aproximado, ya acordado).

## 4. Cálculos — `src/lib/ventas/calculos.ts`

Funciones puras, sin dependencias de React ni Prisma. Las usan el formulario (vista en vivo) y la API (fuente de verdad).

- `redondearDecena(n: number): number` — mitad hacia arriba.
- `calcularLinea({ precioLista, costo, cantidad, descuentoCentesimos })` → `{ bruto, descontado, subtotal, debajoDelCosto }`.
  - `bruto = precioLista × cantidad`.
  - Sin descuento: `subtotal = bruto`, `debajoDelCosto = false`.
  - Con descuento: `subtotal = redondearDecena(bruto × (10000 − d) / 10000)`; `debajoDelCosto = subtotal < costo × cantidad`.
  - `descontado = bruto − subtotal`.
- `validarDescuento(d)` → error si no es entero o está fuera de `0..10000`.
- `calcularVenta(lineas)` → `{ lineas, total, errores }`.
- `validarPagos(total, pagos)` → error si algún monto no es entero positivo, si un medio se repite o si la suma no es exactamente el total. Si el total es `0` (producto de costo 0 con 100 %), se aceptan cero renglones de pago.
- `estadoFacturacion(pagos)` → `"PENDIENTE" | "PARCIAL" | "FACTURADA"`.

## 5. Crear una venta

### 5.1 Formulario "Agregar venta"

- **Campo de código** arriba, con foco automático al abrir y después de cada producto agregado.
  - Busca coincidencia **exacta** de `productos.id` (sin espacios al principio ni al final) contra los productos ya cargados en el cliente.
  - Se evalúa al apretar **Enter** (el lector la manda al final de cada lectura) o tras **150 ms** sin tipear. Así, un código que es prefijo de otro no se agrega antes de tiempo.
  - Encontrado: agrega con cantidad 1, o suma 1 si ya estaba (una sola fila por producto), limpia el campo y mantiene el foco.
  - No encontrado (solo al apretar Enter o si el texto tiene el largo típico de un código, ≥ 6 caracteres): aviso flotante "Producto no encontrado [código]" y el texto queda seleccionado.
- El **buscador por nombre** actual se mantiene.
- **Cada línea**: nombre, precio de lista, cantidad, botón "% Descuento" que despliega un campo numérico (admite dos decimales), subtotal y, si hay descuento, "−$X". Si `debajoDelCosto`, la línea se marca en rojo con "El descuento excede el costo del producto." y Confirmar se deshabilita.
  - El costo **no se muestra** en ventas (regla de Fase 1). El cliente lo necesita para el aviso en vivo: se usa el `preciocompra` que ya trae la lista de productos, sin mostrarlo. La validación definitiva es la del servidor.
- **Cobro**: renglones (medio, monto) con "+ Agregar pago" y quitar renglón. El primero se completa con el total mientras sea el único. Se muestra "Resta cubrir $X" (o "Sobran $X"). Confirmar se habilita solo si `validarPagos` no da error.
- **Casilla "¿El cliente solicita factura?"**: despliega email (obligatorio, formato válido) y CUIT o razón social (opcional).
- **Al confirmar**: modal "Venta registrada · N° X" con [Imprimir ticket A5] (abre `/ventas/X/ticket` en pestaña nueva) y [No imprimir]. Ambos cierran el modal y dejan el formulario vacío.

### 5.2 `POST /api/sales`

Cuerpo (validado con Zod):

```ts
{
  lineas: { productoId: string; cantidad: number; descuentoCentesimos: number }[]; // ≥ 1, sin productos repetidos
  pagos: { medioId: number; monto: number }[];
  factura?: { email: string; cuitRazon?: string };
}
```

En **una transacción**:

1. Lee los productos por id. Si falta alguno → 400 "Producto no encontrado [código]".
2. `calcularVenta` con precio y costo de la base. Si alguna línea queda debajo del costo → 400 con el mensaje y el código.
3. `validarPagos` y que cada `medioId` exista → 400.
4. Descuenta stock de forma atómica, línea por línea: `updateMany where { id, stock ≥ cantidad }` con `stock: { decrement }` y `fechamodificacion`. Si actualiza 0 filas → 400 "Stock insuficiente para [nombre]" y la transacción se revierte.
5. Crea `ventas` (`fecha = ahora`, `total`, `usuarioId`, datos de factura), `detalledeventas` (con `descuentoCentesimos`, `subtotal`, `costounitario`) y `pagosventa`.
6. Responde 201 con la venta en el formato de lectura (5.3).

Los errores de validación de pasos 1–4 se lanzan como un error propio (`ErrorDeVenta`) que el handler convierte en 400. Cualquier otro error va a `responderErrorInterno`.

### 5.3 Formato de lectura

`GET /api/sales` y `GET /api/sales/[id]` devuelven cada venta con:
`id, fecha, total, estado, anuladaEn, motivoAnulacion, anuladaPor {id,nombre}, requiereNotaCredito, solicitaFactura, facturaEmail, facturaCuitRazon, usuario {id,nombre}, estadoFacturacion, detalles[{ productocodigo, nombre, cantidad, preciounitario, descuentoCentesimos, subtotal }], pagos[{ id, medio {id,nombre}, monto, facturado }]`.

**Nunca** incluye `costounitario` ni `preciocompra`. Se define un `select` único en `src/lib/ventas/consultas.ts`.

## 6. Después de vender

### 6.1 Lista de ventas

- Desaparece el botón de borrar. Al hacer clic en una venta se abre un panel de detalle con [Imprimir ticket], [Modificar] y [Anular] (los dos últimos ocultos si está anulada).
- Las anuladas se muestran en gris con la etiqueta "Anulada", el motivo y quién la anuló.
- Etiqueta de facturación: "Pendiente", "Facturada parcial" o "Facturada", más "Requiere nota de crédito" en rojo si corresponde.
- Los pagos se muestran como lista ("Efectivo $6.000 · Posnet $4.000").
- **Resumen oculto por defecto** (la PC está junto al mostrador y los clientes pueden ver la pantalla):
  - El bloque "Resumen" de la derecha deja de estar siempre visible. La lista de ventas ocupa todo el ancho.
  - Un botón "Resumen" (icono de ojo) en la barra superior de la página lo abre como **panel lateral** desde la derecha (`Drawer` de MUI, sin fondo oscuro que bloquee la lista). El mismo botón, o la X del panel, lo cierra.
  - El panel contiene el "Total del día", un **desglose del día por medio de pago** (nuevo: un renglón por medio con su monto, sumado desde `pagosventa`, sin anuladas) y el gráfico "Ingresos por método de pago" de los últimos meses.
  - Siempre arranca cerrado: al entrar a la página o recargarla no se recuerda si estaba abierto.
- **Totales y gráficos excluyen las anuladas**: "Total del día", "Ingresos por método de pago" (que pasa a sumar desde `pagosventa`) y el filtro por usuario. El panel de inicio (`/`) aplica la misma regla si suma ventas.

### 6.2 Anular — `POST /api/sales/[id]/anular`

- Cuerpo: `{ motivo: string }` (1 a 255 caracteres, sin contar espacios de los extremos).
- Si la venta ya está anulada → 409.
- En una transacción: `estado = ANULADA`, `anuladaEn`, `anuladaPorId`, `motivoAnulacion`; devuelve stock (`increment`) de cada línea; si algún pago está facturado, `requiereNotaCredito = true`.
- Respuesta incluye `requiereNotaCredito`. Si es `true`, la interfaz muestra: "Esta venta ya fue facturada en ARCA: recordá emitir la nota de crédito."
- El diálogo pide el motivo y confirma con un botón propio (no `window.confirm`).

### 6.3 Modificar — `PUT /api/sales/[id]`

- Cuerpo: `{ pagos?: {medioId, monto}[]; factura?: { email, cuitRazon? } | null }`.
- Venta anulada → 409.
- `pagos`: si algún renglón actual está facturado → 409 "Hay pagos ya facturados: desmarcalos en Facturación antes de cambiarlos." Si no, `validarPagos(total, pagos)` y se reemplazan todos los renglones.
- `factura`: `null` quita la solicitud; un objeto la pone o actualiza. Si algún pago está facturado → 409 (mismo motivo).
- Registra `modificadaEn` y `modificadaPorId`.

### 6.4 Ticket A5 — página `/ventas/[id]/ticket`

- Página cliente sin menú lateral. Pide `GET /api/sales/[id]` y, cuando tiene los datos, llama a `window.print()`.
- CSS: `@page { size: A5; margin: 10mm }`, tipografía legible en papel.
- **Encabezado**: "GEMA COPIAS Y ÚTILES", "Mitre 1124", "Tel. 2317461999", fecha y hora (Argentina), "Venta N° X", "Atendió: [usuario]".
- **Cuerpo**: tabla con producto, cantidad, precio unitario, descuento (`15 %` y `−$1.500`) y subtotal; total.
- **Pagos**: un renglón por medio con su monto.
- **Pie legal** en 8–9 px: "Documento No Válido como Factura - Comprobante de uso interno / Resumen de venta".
- Venta anulada: marca de agua "ANULADA".
- Datos del local en una constante `DATOS_LOCAL` (`src/lib/ventas/local.ts`).

### 6.5 Facturación

**Página `/facturacion`** (ítem nuevo en el menú, icono de recibo, los tres roles):

- **Pendientes en bloque**: renglones de pago con `facturado = false`, de ventas `ACTIVA` con `solicitaFactura = false`, agrupados por día (hora Argentina) y medio. Cada grupo muestra fecha, medio, cantidad de ventas, total y [Marcar facturado]. Se puede expandir para ver las ventas.
- **Facturas solicitadas**: ventas `ACTIVA` con `solicitaFactura = true` y algún pago sin facturar, con email, CUIT/razón social, total y [Marcar facturada] (marca todos sus pagos).
- **Facturados**: últimos 30 días de renglones facturados, agrupados igual, con [Desmarcar].

**API**:
- `GET /api/facturacion` → `{ grupos, solicitadas, facturados }`, ya agrupados en el servidor.
- `POST /api/facturacion` → `{ pagoIds: number[]; facturado: boolean }`. Marca o desmarca esos renglones (`facturadoEn`, `facturadoPorId` o los pone en `NULL`). Ignora los de ventas anuladas al marcar.

El agrupado por día vive en una función pura `agruparPendientes` (en `src/lib/ventas/facturacion.ts`), testeada aparte.

## 7. Permisos

En `src/lib/auth/permisos.ts`:
- `ventas.eliminar` se renombra a `ventas.anular`.
- Nuevos: `ventas.modificar`, `ventas.facturar`.
- Los tres roles tienen las tres. Se actualizan los tests de permisos.

Endpoints:
- `GET/POST /api/sales`: `ventas.leer` / `ventas.crear`.
- `GET/PUT /api/sales/[id]`: `ventas.leer` / `ventas.modificar`. Se elimina `DELETE`.
- `POST /api/sales/[id]/anular`: `ventas.anular`.
- `GET/POST /api/facturacion`: `ventas.facturar`.

## 8. Archivos

| Archivo | Cambio |
|---|---|
| `prisma/schema.prisma` + migración `fase2_ventas` | Sección 3 |
| `src/lib/ventas/calculos.ts` (+ test) | Sección 4 |
| `src/lib/ventas/facturacion.ts` (+ test) | Agrupado y estado de facturación |
| `src/lib/ventas/consultas.ts` | `select` de lectura sin costos |
| `src/lib/ventas/local.ts` | Datos del local para el ticket |
| `src/types/ventasSchemas.ts` | Zod de crear, modificar, anular y facturar |
| `src/pages/api/sales/index.ts` | Reescrito (5.2, 5.3) |
| `src/pages/api/sales/[id].ts` | GET y PUT (6.3) |
| `src/pages/api/sales/[id]/anular.ts` | Nuevo (6.2) |
| `src/pages/api/facturacion/index.ts` | Nuevo (6.5) |
| `src/app/ventas/[id]/ticket/page.tsx` | Nuevo (6.4) |
| `src/app/facturacion/page.tsx` | Nuevo (6.5) |
| `src/components/sales/salesDialogs/*` | Formulario nuevo: campo de código, descuento por línea, pagos, factura, modal de éxito |
| `src/components/sales/*` | Detalle con acciones, diálogos de anular y modificar, etiquetas, panel lateral "Resumen" con desglose del día |
| `src/redux/slices/salesSlice.ts`, `src/hooks/pages/useSalesPage.ts`, `src/types/CommonTypes.ts`, `src/app/ventas/SalesContext.tsx` | Nuevos tipos, pagos en lugar de `mediodepago`, excluir anuladas |
| `src/components/navbar/Navbar.tsx` | Ítem "Facturación" |
| `src/lib/auth/permisos.ts` (+ test) | Sección 7 |

`DeleteSaleDialog.tsx` se elimina.

## 9. Pruebas y verificación

**Unitarias (Vitest)**:
- `calculos`:
  - `redondearDecena` (127,5 → 130; 122 → 120; 125 → 130; 0 → 0).
  - Límites de descuento (0, 1, 10000, 10001, decimal).
  - Bloqueo por costo después del redondeo.
  - Líneas sin descuento no se controlan.
  - `validarPagos` (exacto, de menos, de más, medio repetido, monto 0, total 0 sin pagos).
  - Casos del PDF: libro de $10.000 con 15 % → $8.500 con −$1.500; venta con A al 10 % y B sin descuento.
- `facturacion`: agrupado por día en hora Argentina (una venta a las 23:30 del 10/10 cae el 10/10), por medio, excluye anuladas y solicitadas; `estadoFacturacion`.
- `permisos`: nuevos nombres.

**Integración contra `gema_dev`** (`*.db.test.ts`, crean y borran sus propios productos y medios de prueba):
- Venta con dos pagos: graba renglones, descuenta stock, guarda costo histórico.
- Precio enviado por el cliente se ignora (no hay campo; se verifica que el total salga de la base).
- Descuento debajo del costo → 400 sin tocar stock.
- Pagos que no cuadran → 400.
- Dos ventas simultáneas por la última unidad: exactamente una pasa.
- Anular devuelve stock; anular con un pago facturado marca `requiereNotaCredito`; anular dos veces → 409.
- Modificar pagos con un renglón facturado → 409.
- Marcar y desmarcar un grupo cambia solo esos renglones.

**Migración**: ensayo sobre una copia de `gema_dev` (`gema_test`):
- Conteo de filas igual antes y después en `ventas`, `detalledeventas` y `productos`.
- `pagosventa` tiene exactamente una fila por venta, con `monto = total` y `facturado = true`.
- Para cada venta, la suma de `subtotal` de sus líneas = `total` (se informan las que no cuadren, si hubiera datos viejos inconsistentes, sin modificarlas).

**Navegador** (con los tres roles): escanear (incluido un código prefijo de otro), descuento válido y debajo del costo, pago mixto, solicitar factura, imprimir ticket, modificar pagos, anular (con y sin facturar), marcar y desmarcar en Facturación, comprobar que el Resumen arranca oculto y se abre y cierra con el botón, y que las anuladas no suman en "Total del día" ni en el desglose del día.
