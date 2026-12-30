# Fase 3 (stock) — Diseño

Fecha: 2026-10-12
Origen: "Cambios para la app de gema a implementar.pdf" (punto 10 "Ingreso de Mercadería Inteligente" y punto 4.C, que necesita estos datos para las alertas de la Fase 6) + Anexo A de `2026-10-10-fase-0-1-base-y-usuarios-design.md` + decisiones del usuario del 2026-10-11.

Rama: `fase-3-stock`, que sale de `fase-2-ventas` porque engancha los movimientos en la venta y en la anulación.

## 1. Alcance

1. Movimientos de stock: cada cambio de stock queda registrado con tipo, cantidad, stock anterior y nuevo, usuario y fecha.
2. Ajuste manual de stock con tipo (Recuento / Rotura o pérdida / Corrección) y observación.
3. Pantalla "Ingreso de stock" de a un producto, guiada por escáner.
4. Registro de actividad de productos (solo dueño), con el valor anterior tachado y el nuevo.
5. "Borrar producto" pasa a "Dar de baja" (con reactivación).
6. Historial de movimientos por producto (dueño y gerente).

Fuera de alcance: alertas de stock irregular y horario comercial (Fase 6); ingreso por remito con varios productos; promedio ponderado de costo; registrar en la actividad los cambios de ventas, gastos o usuarios.

Restricciones que siguen valiendo: ninguna migración borra datos; la app corre en Docker en la PC del local; `start.bat` respalda y migra.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Ajuste manual | Diálogo "Ajustar stock" con tipo y observación opcional. El stock deja de editarse en el formulario del producto. |
| Recuento | Se carga la cantidad contada; el sistema calcula la diferencia con el stock del sistema. |
| Rotura o pérdida | Se carga cuántas unidades se pierden (entero > 0); resta. |
| Corrección | Se carga la cantidad nueva (entero ≥ 0). |
| Stock negativo | Ningún movimiento puede dejar el stock por debajo de 0. |
| Ingreso | De a un producto. Suma unidades y puede actualizar costo y precio. |
| Costo en el ingreso | El costo nuevo **reemplaza** al anterior (sin promedio ponderado). |
| Actividad | Solo productos y stock: altas, bajas, reactivaciones, cambios de precio de venta, costo, nombre, categoría, proveedor, stock mínimo, vencimiento, tienda online y observaciones; más los ajustes e ingresos. |
| Ver actividad | Solo el dueño. |
| Ver movimientos | Dueño y gerente. |
| Ajustar, ingresar, dar de baja | Los tres roles (el empleado ya podía crear productos y corregir stock, decisión de Fase 1). |
| Borrar | No existe más el borrado real: se da de baja. |
| Productos existentes | No tienen historial previo; el primer movimiento parte del stock que tengan ese día. |

## 3. Modelo de datos

Migración aditiva `fase3_stock`.

### 3.1 `productos` (columna nueva)

| Columna | Tipo | Notas |
|---|---|---|
| `activo` | `Boolean` | default `true` |

### 3.2 Tabla nueva `movimientosstock`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `Int` PK autoincrement | |
| `productoId` | `String`, FK `productos` | |
| `tipo` | enum `TipoMovimiento` | `VENTA`, `ANULACION`, `INGRESO`, `RECUENTO`, `ROTURA_PERDIDA`, `CORRECCION`, `ALTA` |
| `cantidad` | `Int` | con signo: venta −2, ingreso +5; puede ser 0 en un recuento que coincide |
| `stockAnterior` | `Int` | |
| `stockNuevo` | `Int` | `stockAnterior + cantidad` |
| `usuarioId` | `Int`, FK `usuarios` | |
| `fecha` | `DATETIME(3)` | |
| `ventaId` | `Int` null, FK `ventas` | solo en `VENTA` y `ANULACION` |
| `observacion` | `VARCHAR(255)` null | |

Índices: `(productoId, fecha)`, `(tipo, fecha)` (lo usa la Fase 6), `ventaId`.

### 3.3 Tabla nueva `actividad`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | `Int` PK autoincrement | |
| `fecha` | `DATETIME(3)` | |
| `usuarioId` | `Int`, FK `usuarios` | |
| `productoId` | `String`, FK `productos` | |
| `accion` | enum `AccionActividad` | `ALTA`, `MODIFICACION`, `BAJA`, `REACTIVACION` |
| `campo` | `VARCHAR(50)` null | solo en `MODIFICACION`: `precioventa`, `preciocompra`, `nombre`, `categoria`, `proveedor`, `stockminimo`, `fechavencimiento`, `tiendaonline`, `observaciones` |
| `valorAnterior` | `VARCHAR(255)` null | texto ya legible (ej. nombre de la categoría, no el id) |
| `valorNuevo` | `VARCHAR(255)` null | |

Índices: `fecha`, `(usuarioId, fecha)`, `(productoId, fecha)`.

Un cambio que toca varios campos genera una fila por campo, con la misma `fecha`.

## 4. Lógica pura — `src/lib/productos/`

- `stock.ts`:
  - `calcularAjuste(tipo, stockActual, valor)` → `{ cantidad, stockNuevo } | { error }`:
    - `RECUENTO`: `valor` = contado (entero ≥ 0); `cantidad = valor − stockActual`.
    - `ROTURA_PERDIDA`: `valor` = unidades perdidas (entero > 0); `cantidad = −valor`; error si `valor > stockActual` ("No hay tantas unidades en stock").
    - `CORRECCION`: `valor` = stock nuevo (entero ≥ 0); `cantidad = valor − stockActual`.
  - `ETIQUETA_TIPO_MOVIMIENTO`: textos para la interfaz ("Venta", "Anulación de venta", "Ingreso de mercadería", "Recuento", "Rotura o pérdida", "Corrección", "Alta").
- `actividad.ts`:
  - `CAMPOS_AUDITADOS` y `diferenciasDeProducto(antes, despues, nombres)` → lista de `{ campo, valorAnterior, valorNuevo }` solo para los campos que cambiaron, con valores ya formateados: precios como `$ 5.000`, categoría y proveedor por nombre, fecha como `dd/mm/aaaa` o "sin vencimiento", tienda online "Sí/No".
  - `ETIQUETA_CAMPO`: "Precio de venta", "Costo", "Nombre", "Categoría", "Proveedor", "Stock mínimo", "Vencimiento", "Tienda online", "Observaciones".

## 5. Servicio — `src/lib/productos/servicio.ts`

Todas las escrituras de productos y stock pasan por acá, en transacciones. Error propio `ErrorDeProducto(status, mensaje)`.

- `crearProducto(datos, usuarioId)`: crea el producto; si `stock > 0` registra `ALTA` (anterior 0, nuevo = stock); registra actividad `ALTA`. Código repetido → 409 "Ya existe un producto con ese código" (si está dado de baja: "Ya existe un producto dado de baja con ese código: reactivalo").
- `modificarProducto(id, datos, usuarioId)`: **ignora `stock`** si viene; calcula diferencias con `diferenciasDeProducto` y guarda una fila de actividad por campo cambiado. Producto inexistente → 404.
- `ajustarStock(id, { tipo, valor, observacion }, usuarioId)`: lee el stock con bloqueo (`SELECT … FOR UPDATE` vía `$queryRaw`), calcula con `calcularAjuste`, actualiza y registra el movimiento. Producto dado de baja → 409.
- `ingresarStock(id, { cantidad, preciocompra?, precioventa? }, usuarioId)`: `cantidad` entero > 0; suma con `increment`, registra `INGRESO`, y si cambian costo o precio registra la actividad de esos campos. Devuelve el producto. Producto dado de baja → 409 con "reactivalo primero".
- `darDeBaja(id, usuarioId)` / `reactivar(id, usuarioId)`: cambian `activo` y registran actividad. Ya estaba en ese estado → 409.
- `listarMovimientos(productoId)`: del más nuevo al más viejo, con nombre de usuario.
- `listarActividad({ usuarioId?, productoId?, desde?, hasta? })`: mezcla las filas de `actividad` con los movimientos de tipo `INGRESO`, `RECUENTO`, `ROTURA_PERDIDA` y `CORRECCION` del mismo filtro, ordenados por fecha descendente, con un tope de 200 resultados (los 200 más recientes del filtro).
- `registrarMovimiento(tx, datos)`: helper que usan también las ventas.

### 5.1 Enganche con ventas (Fase 2)

En `src/lib/ventas/servicio.ts`:
- `crearVenta`: después del `updateMany` de cada línea, lee el stock resultante y registra `VENTA` (cantidad −n, `ventaId`).
- `anularVenta`: por cada línea devuelta registra `ANULACION` (cantidad +n, `ventaId`).
- Ambos dentro de la transacción que ya existe.

`crearVenta` rechaza productos dados de baja ("Producto dado de baja [código]").

## 6. API

| Endpoint | Permiso | Notas |
|---|---|---|
| `GET /api/products` | `productos.leer` | Por defecto solo activos; `?bajas=1` solo los dados de baja |
| `POST /api/products` | `productos.editar` | `crearProducto` |
| `PUT /api/products/[id]` | `productos.editar` | `modificarProducto` (ignora stock) |
| `DELETE /api/products/[id]` | `productos.baja` | `darDeBaja` (se mantiene el verbo para no cambiar el cliente) |
| `POST /api/products/[id]/reactivar` | `productos.baja` | |
| `POST /api/products/[id]/ajuste` | `stock.ajustar` | `{ tipo, valor, observacion? }` |
| `POST /api/products/[id]/ingreso` | `stock.ingresar` | `{ cantidad, preciocompra?, precioventa? }` |
| `GET /api/products/[id]/movimientos` | `stock.verMovimientos` | |
| `GET /api/actividad` | `actividad.ver` | filtros por query string |

Validación con Zod en `src/types/productosSchemas.ts`. Los errores 4xx devuelven `{ error }` con el mensaje; los 500 usan `responderErrorInterno`.

## 7. Interfaz

### 7.1 Productos

- Formulario de editar: el campo stock pasa a solo lectura, con el texto "Usá Ajustar stock".
- Formulario de alta: el stock sigue siendo editable y es el stock inicial.
- Acciones nuevas en cada fila:
  - **Ajustar stock** (los tres roles): diálogo con tipo (radio), campo según el tipo ("Cantidad contada" / "Unidades perdidas" / "Stock correcto"), vista previa "Stock: 12 → 9 (−3)" y observación. No deja confirmar si el resultado es negativo.
  - **Movimientos** (dueño y gerente): diálogo con una tabla de fecha, tipo, cantidad (verde si suma, rojo si resta), stock resultante, usuario, "Venta N° X" y observación.
- El botón rojo de borrar pasa a **Dar de baja**. Si el stock es mayor que 0 pide confirmación: "Todavía tiene N unidades en stock. ¿Darlo de baja igual?".
- Interruptor **"Ver dados de baja"** en la barra de filtros: muestra los productos inactivos con el botón **Reactivar**.
- Los productos dados de baja no aparecen en Ventas (ni en el escáner ni en la búsqueda por nombre).

### 7.2 Ingreso de stock — página `/ingreso`

- Ítem en el menú "Ingreso de stock" (los tres roles).
- Campo de escaneo con foco al entrar. Coincidencia exacta con la misma regla que Ventas (Enter o pausa; el aviso solo con Enter).
- **Producto existente**: tarjeta con nombre, código y stock actual; campos "Cantidad a sumar" (con el foco), "Costo" y "Precio de venta" precargados. Muestra "Stock: 3 + 5 = 8". Guardar con Enter o botón.
- **Producto inexistente**: abre el diálogo de alta de producto existente con el código ya cargado. Al crear, vuelve al escaneo.
- **Producto dado de baja**: aviso con botón "Reactivar" que deja la ficha lista para ingresar.
- Al guardar: aviso "Stock de [nombre] actualizado a N unidades", se limpia la pantalla y vuelve el foco al escaneo.

### 7.3 Actividad — página `/actividad`

- Ítem en el menú "Actividad" (solo el dueño; el middleware redirige a los demás a `/ventas`).
- Filtros: usuario, producto (texto, por código o nombre) y rango de fechas (por defecto los últimos 7 días).
- Muestra como máximo los 200 registros más recientes del filtro, paginados de a 15 filas por página. Si hay más de 200, avisa "Se muestran los 200 más recientes: acotá el filtro para ver los anteriores".
- Cada fila: fecha y hora, usuario, producto, y el cambio:
  - Modificación: `Juan · Precio de venta ~~$ 5.000~~ $ 6.000`, con el valor anterior tachado en rojo y el nuevo en verde, ambos en `font-weight: 500`.
  - Alta, baja, reactivación: el texto de la acción.
  - Ajuste o ingreso: el tipo, la cantidad con signo, `stock 12 → 9` y la observación.

## 8. Permisos

Nuevos en `src/lib/auth/permisos.ts`:
- `stock.ajustar`, `stock.ingresar`, `productos.baja`: los tres roles.
- `stock.verMovimientos`: dueño y gerente.
- `actividad.ver`: solo dueño.

Middleware: `/actividad` requiere `actividad.ver`.

## 9. Pruebas y verificación

**Unitarias**:
- `calcularAjuste`: recuento que baja, sube y coincide (0); rotura mayor al stock (error); corrección a 0; valores negativos o con decimales (error).
- `diferenciasDeProducto`: sin cambios → lista vacía; precio y costo → dos filas formateadas; categoría por nombre; vencimiento a "sin vencimiento".
- Permisos nuevos.

**Integración contra `gema_dev`**:
- Crear producto con stock 5 → movimiento `ALTA` y actividad `ALTA`.
- Modificar precio y costo → dos filas de actividad; mandar `stock` en el PUT no lo cambia.
- Ajuste de recuento: stock 5, contado 3 → movimiento −2, stock 3.
- Dos ajustes simultáneos sobre el mismo producto: los dos quedan registrados con anterior y nuevo encadenados (sin perder ninguno).
- Ingreso de 4 con costo nuevo → stock +4, movimiento `INGRESO`, actividad del costo.
- Venta de 2 → movimiento `VENTA` con `ventaId`; anularla → `ANULACION` +2.
- Dar de baja → no aparece en `GET /api/products` y la venta lo rechaza; reactivar lo devuelve.
- `listarActividad` mezcla actividad y ajustes en orden de fecha.

**Migración**: ensayo en `gema_test` como en la Fase 2: conteos iguales y todos los productos con `activo = true`.

**Navegador** (tres roles): ajustar con cada tipo; ver movimientos (no visible para el empleado); dar de baja y reactivar; ingreso por escáner de un producto existente, uno inexistente y uno dado de baja; página Actividad solo para el dueño con el formato tachado/verde.
