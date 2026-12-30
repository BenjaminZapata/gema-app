# Fase 6: Panel — Diseño

Fecha: 2026-10-12. Rama: `fase-6-panel` (sale de `fase-5-clientes`). Fuente: PDF "Cambios para la app de gema a implementar", sección 4 "Panel", y decisiones del usuario en el brainstorming.

## 1. Alcance

La página de Inicio (`/`) pasa a ser un panel con filtro por rango de fechas, tarjetas de KPI, analítica de productos y alertas de stock irregular. Se agregan dos claves de configuración y se corrige el resumen del día de Ventas para que lo fiado no figure como ingreso.

Fuera de alcance: gráficos de evolución, exportación del panel, KPIs de clientes (deuda total, morosos), notificaciones de alertas por email.

## 2. Decisiones

| Tema | Decisión |
|---|---|
| Ventas totales | **Lo cobrado** en el período: pagos de ventas activas sin el renglón Cuenta Corriente (fecha de la venta) + cobros de deuda de clientes (fecha del cobro). |
| Costo en la ganancia | Costo de lo **vendido** en el período (fiadas incluidas), con el costo guardado en cada detalle (`costounitario`). Un fiado de septiembre cobrado en octubre resta su costo en septiembre y suma el cobro en octubre. |
| Gastos totales | Todos los gastos con fecha en el rango, con o sin `afectaCaja`, Sueldos incluidos. |
| Ticket promedio | Σ total de las ventas activas del rango ÷ cantidad de esas ventas (fiadas incluidas); 0 sin ventas. |
| Medio líder | Por cantidad de transacciones: renglones de pago (sin Cuenta Corriente) de ventas activas del rango + cobros de deuda del rango. Empate: el de mayor monto; si persiste, el de menor id. |
| Horario de atención | Apertura configurable (por defecto **07:00**) y cierre = hora de cierre de caja existente (por defecto 20:30). Todos los días, sin días cerrados. |
| Bajas manuales | Ajustes `RECUENTO`, `ROTURA_PERDIDA` y `CORRECCION` con cantidad < 0, de cualquier usuario. |
| Umbral recurrente | Más de **3** unidades restadas a mano del mismo producto en el mes calendario (configurable). |
| Acceso | `panel.ver` (dueño y gerente). El middleware ya redirige al empleado de `/` a `/ventas`. |
| Lo fiado en el resumen del día | El medio Cuenta Corriente deja de aparecer como ingreso en el resumen de Ventas; los cobros de deuda siguen sumando a su medio. |

## 3. Cálculos

Todas las fechas en hora Argentina (UTC−3, sin horario de verano). Solo ventas `ACTIVA`.

### 3.1 Rango

- Entrada: `desde`, `hasta` con formato `AAAA-MM-DD`; `hasta` incluido. Inicio `desde T00:00:00.000-03:00`, fin exclusivo `hasta+1 T00:00:00.000-03:00`.
- Errores 400: formato inválido → "Fecha inválida"; `desde > hasta` → "La fecha DESDE no puede ser posterior a HASTA"; más de 366 días → "El rango no puede superar 366 días".
- Preajustes (calculados en el navegador con el día de hoy en Argentina):
  - Hoy: hoy–hoy.
  - Esta semana: lunes de esta semana–hoy.
  - Mes actual: día 1 del mes–hoy.
  - Últimos 30 días: hoy − 29–hoy.

### 3.2 KPIs

| KPI | Fórmula |
|---|---|
| `ventasTotales` | Σ `pagosventa.monto` (venta activa con fecha en rango, medio no Cuenta Corriente) − Σ `movimientoscliente.monto` (tipo PAGO, fecha en rango; el monto es negativo) |
| `gastosTotales` | Σ `gastos.total` con fecha en rango |
| `costoVendido` | Σ `costounitario × cantidad` de los detalles de ventas activas del rango |
| `gananciaNeta` | `ventasTotales − costoVendido − gastosTotales` |
| `cantidadVentas` | Ventas activas del rango |
| `ticketPromedio` | `round(Σ ventas.total / cantidadVentas)`; 0 si no hay ventas |
| `medioLider` | `{ medioId, nombre, transacciones, porcentaje, monto }` o `null` sin transacciones; `porcentaje = round(100 × transacciones / total de transacciones)` |

### 3.3 Productos

Por producto, sobre los detalles de ventas activas del rango: `unidades = Σ cantidad`, `ingreso = Σ subtotal`, `margen = Σ subtotal − Σ costounitario × cantidad`.

- Destacado en unidades: mayor `unidades` (empate: mayor `margen`, luego nombre).
- Destacado en ganancia: mayor `margen` (empate: mayor `unidades`, luego nombre).
- Top 10: orden por `margen` desc (mismos desempates). Incluye productos con margen negativo si no hay 10 positivos.

### 3.4 Alertas de stock irregular

Candidatos: `movimientosstock` con `tipo ∈ {RECUENTO, ROTURA_PERDIDA, CORRECCION}`, `cantidad < 0` y fecha en el rango.

Etiquetas (un mismo movimiento puede tener varias):

- `RECURRENTE` ("Bajas recurrentes"): la suma de `|cantidad|` de las bajas manuales del mismo producto en el mes calendario (Argentina) del movimiento supera el umbral. Se mira el mes completo, aunque exceda el rango.
- `FUERA_DE_HORARIO` ("Fuera de horario"): hora Argentina `< apertura` o `>= cierre`.
- `FALTANTE_RECUENTO` ("Faltante en recuento"): `tipo = RECUENTO`.

Se listan solo los movimientos con al menos una etiqueta: `{ id, fecha, producto: {id, nombre}, usuario, tipo, unidades (positivo), etiquetas[] }`. El orden es por fecha desc y hay un máximo de 200 filas.

## 4. API

`GET /api/panel?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`, permiso `panel.ver`. Respuesta:

```ts
interface Panel {
  desde: string; hasta: string;
  kpis: { ventasTotales: number; gastosTotales: number; costoVendido: number; gananciaNeta: number; cantidadVentas: number; ticketPromedio: number;
          medioLider: { medioId: number; nombre: string; transacciones: number; porcentaje: number; monto: number } | null };
  destacados: { unidades: ProductoPanel | null; ganancia: ProductoPanel | null };
  top10: ProductoPanel[];
  alertas: AlertaStock[];
}
interface ProductoPanel { id: string; nombre: string; unidades: number; ingreso: number; margen: number }
interface AlertaStock { id: number; fecha: string; producto: { id: string; nombre: string }; usuario: string; tipo: string; unidades: number;
                        etiquetas: ("RECURRENTE" | "FUERA_DE_HORARIO" | "FALTANTE_RECUENTO")[] }
```

`GET/PUT /api/configuracion` suma `horaApertura` (HH:MM) y `umbralBajasMes` (entero 1–999) a `horaCierre`. El PUT acepta cualquiera de los tres campos (parcial) y lo exige el permiso `configuracion.editar`. Validación: hora con `validarHora` existente y apertura < cierre → si no, 400 "La apertura tiene que ser anterior al cierre".

## 5. Pantalla

- **Filtros:** DESDE / HASTA (`type="date"`), botones [Hoy] [Esta semana] [Mes actual] [Últimos 30 días] y [Filtrar].
  - Un preajuste completa las fechas y filtra.
  - Las fechas editadas a mano se aplican con [Filtrar].
  - Inicial: Mes actual.
- **Tarjetas:** Ventas totales · Gastos totales · Ganancia neta (roja si < 0) · Ticket promedio · Medio de pago líder ("MERCADOPAGO · 52 % · $ 340.000", o "Sin cobros" si no hay transacciones).
- **Centro:** tarjeta "Destacados" (#1 en unidades con sus unidades; #1 en ganancia con su margen) y tabla "Top 10 productos con mayor ganancia" (Título, Unidades vendidas, Ingreso total, Margen bruto total).
- **Inferior:** "Alertas de stock irregular": Fecha y hora · Producto · Usuario · Tipo (chips de color por etiqueta + tipo de ajuste) · Unidades (−N). Vacío: "Sin alertas en el período".
- Carga con indicador; error con el mensaje del servidor. Grilla adaptable (5 → 2 → 1 columnas).
- **Configuración (`/configuracion`):** debajo de la hora de cierre se agregan "Hora de apertura" y "Umbral de bajas de stock por mes".

## 6. Corrección del resumen del día (Ventas)

`resumenDelDia` excluye del desglose por medio y del total del día los pagos con medio Cuenta Corriente (el medio llega con `esCuentaCorriente`). Los cobros de deuda siguen sumando a su medio.

## 7. Archivos

| Archivo | Rol |
|---|---|
| `src/lib/panel/calculos.ts` (+ test) | Puras: `validarRango`, `preajuste`, `kpis`, `medioLider`, `rankingProductos`, `etiquetarAlertas` |
| `src/lib/panel/servicio.ts` (+ db test) | Consultas y armado de `Panel` |
| `src/types/panel.ts` | Tipos de la respuesta |
| `src/pages/api/panel.ts` | Endpoint |
| `src/lib/caja/servicio.ts`, `src/types/cajaSchemas.ts`, `src/pages/api/configuracion/index.ts`, `src/app/configuracion/page.tsx` | Nuevas claves |
| `src/app/page.tsx`, `src/components/panel/*` | Pantalla |
| `src/lib/ventas/resumen.ts` (+ test) | Corrección del resumen del día |

Sin migraciones: las claves nuevas viven en `configuracion` con valores por defecto en código.

## 8. Pruebas

- Unitarias:
  - Validación del rango y preajustes (incluye cambio de mes y lunes).
  - KPIs con ventas cero.
  - Medio líder con empate.
  - Ranking con desempates.
  - Alertas: 07:00 justo no alerta; 06:59 sí; cierre justo sí; umbral 3 no alerta y 4 sí; el mes calendario suma bajas fuera del rango.
- Integración (`npm run test:db`):
  - Escenario con venta anulada, venta fiada y su cobro al mes siguiente, gastos con y sin caja, ajustes de un empleado.
  - Criterio PDF 2: −5 unidades aparecen con nombre, hora y 5 unidades.
  - Criterio PDF 3: mayoría MercadoPago → medio líder con su porcentaje.
  - Criterio PDF 1: el rango recorta todos los bloques.
- Recorrido HTTP:
  - El gerente obtiene el panel.
  - El empleado recibe 403 en `/api/panel` y la redirección en `/`.
  - Configuración: un PUT inválido da 400.
