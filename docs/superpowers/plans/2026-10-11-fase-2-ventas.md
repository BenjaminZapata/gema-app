# Fase 2 (ventas) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ventas con escáner, descuentos por línea, pagos múltiples, costo histórico, anulación, modificación de pagos, ticket A5, facturación por renglón de pago y resumen oculto en panel lateral.

**Architecture:** Lógica pura en `src/lib/ventas/` (cálculos, carrito, facturación, resumen), compartida por la interfaz y la API. Un servicio (`src/lib/ventas/servicio.ts`) concentra las escrituras en la base dentro de transacciones; los handlers de `src/pages/api` solo validan con Zod y delegan. La interfaz deja de calcular precios para el servidor: manda códigos, cantidades, % de descuento, pagos y datos de factura.

**Tech Stack:** Next.js 15 (App Router para páginas, Pages Router para API), React 19, MUI 5, Redux Toolkit, Prisma 6 + MySQL 8, Zod 3, Vitest 3.

**Spec:** `docs/superpowers/specs/2026-10-11-fase-2-ventas-design.md`

## Global Constraints

- Ninguna migración borra datos: solo `ADD COLUMN`, `CREATE TABLE`, `MODIFY` a nullable, `INSERT … SELECT` y `UPDATE` de columnas nuevas. Se permite que Prisma haga `DROP FOREIGN KEY` + `ADD CONSTRAINT` sobre la misma columna.
- Montos en `Int` (pesos).
- Redondeo solo en líneas con descuento: decena más cercana, mitad hacia arriba ($127,50 → $130; $122 → $120; $125 → $130).
- Descuento en centésimos de punto: entero `0..10000` (`1500` = 15 %).
- Nadie vende por debajo del costo con descuento: `subtotal ≥ costo × cantidad`, evaluado después de redondear. Mensaje exacto: `El descuento excede el costo del producto.`
- Pagos: suman **exactamente** el total; sin vuelto; un medio no se repite.
- Nunca se envía `costounitario` ni `preciocompra` en respuestas de `/api/sales*` ni de `/api/facturacion`.
- Fecha de la venta: la pone el servidor.
- Ventas viejas: un renglón de pago cada una, `facturado = true`.
- Aviso de anulación de venta facturada, texto exacto: `Esta venta ya fue facturada en ARCA: recordá emitir la nota de crédito.`
- Ticket: encabezado `GEMA COPIAS Y ÚTILES`, `Mitre 1124`, `Tel. 2317461999`; pie `Documento No Válido como Factura - Comprobante de uso interno / Resumen de venta` en 8–9 px; tamaño `@page { size: A5; margin: 10mm }`.
- Días de facturación en hora `America/Argentina/Buenos_Aires`.
- El panel "Resumen" de Ventas arranca siempre cerrado; no se persiste.
- Los tres roles pueden crear, modificar, anular y facturar.
- Commits terminan con la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Antes de `npx prisma generate` o `migrate`, frenar `npm run dev` (en Windows bloquea el cliente de Prisma).
- Los archivos existentes tienen finales de línea CRLF: editar con la herramienta Edit, no con `sed` de varias líneas.

## Review Focus

1. **Ventas viejas migradas**: tienen `descuentoCentesimos = 0`, un solo pago y `facturado = true`; tienen que listarse, sumar en el resumen e imprimirse igual que las nuevas. Lo fija el test de `aVentaLectura` con una venta de forma vieja (Tarea 5) y la verificación de la migración (Tarea 4).
2. **Descuento escrito con coma** ("12,5") o con espacios: el empleado escribe como en Argentina; tiene que dar `1250`. Test en Tarea 2 (`porcentajeACentesimos`).
3. **Código escaneado con espacios o con ceros a la izquierda** ("  0070330423473 " frente a "070330423473"): se agrega solo si coincide exacto tras quitar espacios de los extremos; los ceros a la izquierda cuentan. Test en Tarea 9 (`buscarPorCodigo`).
4. **Borrar un medio de pago que ya se usó**: hoy daría un 500 genérico por la clave foránea de `pagosventa`; tiene que responder 409 "Ese medio de pago tiene ventas registradas". Test de integración en Tarea 8.
5. **Venta de total 0** (producto de costo 0 con 100 %): no requiere pagos, no aparece en facturación y figura "Facturada". Tests en Tareas 2 y 3.

---

## Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `src/lib/ventas/calculos.ts` | Redondeo, línea, venta, validación de descuento y pagos, formato de pesos y porcentaje |
| `src/lib/ventas/facturacion.ts` | Estado de facturación, día argentino, agrupado por día y medio, texto de aviso |
| `src/lib/ventas/consultas.ts` | `SELECT_VENTA` y `aVentaLectura` (sin costos) |
| `src/lib/ventas/servicio.ts` | `crearVenta`, `obtenerVenta`, `listarVentas`, `anularVenta`, `modificarVenta`, `listarFacturacion`, `marcarFacturado`, `ErrorDeVenta` |
| `src/lib/ventas/carrito.ts` | Estado puro del formulario: agregar, cantidades, descuentos, cálculo del carrito, restante, email |
| `src/lib/ventas/resumen.ts` | Total del día, desglose del día, totales por mes y medio (excluye anuladas) |
| `src/lib/ventas/local.ts` | Datos del local para el ticket |
| `src/types/ventas.ts` | Tipos de lectura compartidos cliente/servidor |
| `src/types/ventasSchemas.ts` | Zod de crear, modificar, anular, facturar |
| `src/hooks/useCarritoVenta.ts` | Hook del formulario de venta |
| `src/pages/api/sales/index.ts`, `[id].ts`, `[id]/anular.ts`, `src/pages/api/facturacion/index.ts` | Handlers delgados |
| `src/components/sales/salesDialogs/*` | Formulario nuevo |
| `src/components/sales/*` | Lista, acciones, diálogos, panel resumen |
| `src/app/ventas/[id]/ticket/page.tsx`, `src/app/facturacion/page.tsx` | Páginas nuevas |

---

### Task 1: Permisos de ventas

**Files:**
- Modify: `src/lib/auth/permisos.ts`
- Modify: `src/lib/auth/permisos.test.ts`
- Modify: `src/pages/api/sales/[id].ts` (solo el nombre del permiso, para que compile)

**Interfaces:**
- Produces: acciones `"ventas.anular"`, `"ventas.modificar"`, `"ventas.facturar"` (los tres roles). Desaparece `"ventas.eliminar"`.

- [ ] **Step 1: Actualizar el test**

En `src/lib/auth/permisos.test.ts`, reemplazar la línea `"ventas.eliminar": [true, true, true],` por:

```ts
  "ventas.anular": [true, true, true],
  "ventas.modificar": [true, true, true],
  "ventas.facturar": [true, true, true],
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npx vitest run src/lib/auth/permisos.test.ts`
Expected: FAIL (`la tabla de la prueba cubre todas las acciones definidas` y los `puede` de las acciones nuevas).

- [ ] **Step 3: Implementar**

En `src/lib/auth/permisos.ts`, reemplazar `"ventas.eliminar": TODOS,` por:

```ts
  "ventas.anular": TODOS,
  "ventas.modificar": TODOS,
  "ventas.facturar": TODOS,
```

En `src/pages/api/sales/[id].ts`, última línea: `conPermiso({ DELETE: "ventas.anular" }, handler)` (el archivo se reescribe en la Tarea 7).

- [ ] **Step 4: Correr y ver que pasa**

Run: `npx vitest run src/lib/auth/permisos.test.ts && npx tsc --noEmit -p . 2>&1 | grep -c "error TS"`
Expected: tests PASS; el conteo de errores de `tsc` es `4` (los preexistentes de productos/redux).

- [ ] **Step 5: Commit**

```bash
git add src/lib/auth/permisos.ts src/lib/auth/permisos.test.ts "src/pages/api/sales/[id].ts"
git commit -m "Permisos de ventas: anular, modificar y facturar" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Cálculos de venta

**Files:**
- Create: `src/lib/ventas/calculos.ts`
- Test: `src/lib/ventas/calculos.test.ts`

**Interfaces:**
- Produces:
  - `MAX_DESCUENTO = 10000`, `MENSAJE_DEBAJO_COSTO = "El descuento excede el costo del producto."`
  - `interface LineaEntrada { precioLista: number; costo: number; cantidad: number; descuentoCentesimos: number }`
  - `interface LineaCalculada { bruto: number; descontado: number; subtotal: number; debajoDelCosto: boolean }`
  - `interface PagoEntrada { medioId: number; monto: number }`
  - `redondearDecena(n: number): number`
  - `calcularLinea(l: LineaEntrada): LineaCalculada`
  - `calcularVenta(lineas: LineaEntrada[]): { lineas: LineaCalculada[]; total: number; hayDebajoDelCosto: boolean }`
  - `validarDescuento(d: number): string | null`
  - `validarPagos(total: number, pagos: PagoEntrada[]): string | null`
  - `porcentajeACentesimos(texto: string): number | null`
  - `centesimosATexto(c: number): string` (ej. `"12,5 %"`)
  - `formatearPesos(n: number): string` (ej. `"$ 8.500"`)

- [ ] **Step 1: Escribir los tests**

```ts
import { describe, expect, it } from "vitest";
import {
  calcularLinea,
  calcularVenta,
  centesimosATexto,
  formatearPesos,
  porcentajeACentesimos,
  redondearDecena,
  validarDescuento,
  validarPagos,
} from "./calculos";

describe("redondearDecena", () => {
  it("redondea a la decena más cercana, la mitad hacia arriba", () => {
    expect(redondearDecena(127.5)).toBe(130);
    expect(redondearDecena(122)).toBe(120);
    expect(redondearDecena(125)).toBe(130);
    expect(redondearDecena(0)).toBe(0);
  });
});

describe("calcularLinea", () => {
  it("sin descuento no redondea ni controla el costo", () => {
    expect(calcularLinea({ precioLista: 155, costo: 200, cantidad: 2, descuentoCentesimos: 0 })).toEqual({
      bruto: 310,
      descontado: 0,
      subtotal: 310,
      debajoDelCosto: false,
    });
  });

  it("libro de $10.000 con 15 % queda en $8.500 con $1.500 descontados (PDF)", () => {
    expect(calcularLinea({ precioLista: 10000, costo: 4000, cantidad: 1, descuentoCentesimos: 1500 })).toEqual({
      bruto: 10000,
      descontado: 1500,
      subtotal: 8500,
      debajoDelCosto: false,
    });
  });

  it("redondea el subtotal con descuento a la decena", () => {
    expect(calcularLinea({ precioLista: 150, costo: 50, cantidad: 1, descuentoCentesimos: 1500 }).subtotal).toBe(130);
    expect(calcularLinea({ precioLista: 1220, costo: 50, cantidad: 1, descuentoCentesimos: 9000 }).subtotal).toBe(120);
  });

  it("marca debajo del costo evaluando después de redondear", () => {
    // 1000 con 50 % = 500; costo 500 → no está debajo
    expect(calcularLinea({ precioLista: 1000, costo: 500, cantidad: 1, descuentoCentesimos: 5000 }).debajoDelCosto).toBe(false);
    // 1000 con 50,5 % = 495 → redondea a 500 (mitad arriba) → no está debajo
    expect(calcularLinea({ precioLista: 1000, costo: 500, cantidad: 1, descuentoCentesimos: 5050 }).debajoDelCosto).toBe(false);
    // 1000 con 51 % = 490 → debajo de 500
    expect(calcularLinea({ precioLista: 1000, costo: 500, cantidad: 1, descuentoCentesimos: 5100 }).debajoDelCosto).toBe(true);
  });

  it("el control de costo multiplica por la cantidad", () => {
    expect(calcularLinea({ precioLista: 100, costo: 80, cantidad: 3, descuentoCentesimos: 1000 })).toMatchObject({
      subtotal: 270,
      debajoDelCosto: false,
    });
    expect(calcularLinea({ precioLista: 100, costo: 95, cantidad: 3, descuentoCentesimos: 1000 }).debajoDelCosto).toBe(true);
  });

  it("100 % solo pasa si el costo es 0", () => {
    expect(calcularLinea({ precioLista: 500, costo: 0, cantidad: 1, descuentoCentesimos: 10000 })).toMatchObject({
      subtotal: 0,
      debajoDelCosto: false,
    });
    expect(calcularLinea({ precioLista: 500, costo: 1, cantidad: 1, descuentoCentesimos: 10000 }).debajoDelCosto).toBe(true);
  });
});

describe("calcularVenta", () => {
  it("producto A al 10 % y B sin descuento (PDF)", () => {
    const r = calcularVenta([
      { precioLista: 2000, costo: 1000, cantidad: 1, descuentoCentesimos: 1000 },
      { precioLista: 555, costo: 300, cantidad: 2, descuentoCentesimos: 0 },
    ]);
    expect(r.lineas.map((l) => l.subtotal)).toEqual([1800, 1110]);
    expect(r.lineas[0].descontado).toBe(200);
    expect(r.total).toBe(2910);
    expect(r.hayDebajoDelCosto).toBe(false);
  });
});

describe("validarDescuento", () => {
  it("acepta enteros de 0 a 10000", () => {
    expect(validarDescuento(0)).toBeNull();
    expect(validarDescuento(1)).toBeNull();
    expect(validarDescuento(10000)).toBeNull();
  });
  it("rechaza fuera de rango o con decimales", () => {
    expect(validarDescuento(10001)).not.toBeNull();
    expect(validarDescuento(-1)).not.toBeNull();
    expect(validarDescuento(12.5)).not.toBeNull();
  });
});

describe("validarPagos", () => {
  const efectivo = (monto: number) => ({ medioId: 1, monto });
  it("acepta pagos que suman exacto", () => {
    expect(validarPagos(8500, [efectivo(5000), { medioId: 2, monto: 3500 }])).toBeNull();
  });
  it("rechaza de menos y de más", () => {
    expect(validarPagos(8500, [efectivo(8000)])).toBe("Los pagos suman $ 8.000 y el total es $ 8.500");
    expect(validarPagos(8500, [efectivo(10000)])).toBe("Los pagos suman $ 10.000 y el total es $ 8.500");
  });
  it("rechaza un medio repetido", () => {
    expect(validarPagos(200, [efectivo(100), efectivo(100)])).toBe("No se puede repetir un medio de pago");
  });
  it("rechaza montos en 0, negativos o con decimales", () => {
    expect(validarPagos(100, [efectivo(0), { medioId: 2, monto: 100 }])).toBe("Cada pago tiene que ser un monto entero mayor a 0");
    expect(validarPagos(100, [efectivo(100.5)])).toBe("Cada pago tiene que ser un monto entero mayor a 0");
  });
  it("sin pagos solo vale si el total es 0", () => {
    expect(validarPagos(0, [])).toBeNull();
    expect(validarPagos(100, [])).toBe("Falta cargar el pago");
  });
});

describe("porcentajeACentesimos", () => {
  it("acepta punto o coma y hasta dos decimales", () => {
    expect(porcentajeACentesimos("15")).toBe(1500);
    expect(porcentajeACentesimos("12,5")).toBe(1250);
    expect(porcentajeACentesimos(" 12.75 ")).toBe(1275);
    expect(porcentajeACentesimos("0,01")).toBe(1);
    expect(porcentajeACentesimos("100")).toBe(10000);
  });
  it("vacío es sin descuento", () => {
    expect(porcentajeACentesimos("")).toBe(0);
    expect(porcentajeACentesimos("  ")).toBe(0);
  });
  it("rechaza más de 100, tres decimales o texto", () => {
    expect(porcentajeACentesimos("100,01")).toBeNull();
    expect(porcentajeACentesimos("1,234")).toBeNull();
    expect(porcentajeACentesimos("abc")).toBeNull();
    expect(porcentajeACentesimos("-5")).toBeNull();
  });
});

describe("formatos", () => {
  it("formatea pesos y porcentajes en castellano", () => {
    expect(formatearPesos(8500)).toBe("$ 8.500");
    expect(formatearPesos(0)).toBe("$ 0");
    expect(centesimosATexto(1250)).toBe("12,5 %");
    expect(centesimosATexto(1500)).toBe("15 %");
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npx vitest run src/lib/ventas/calculos.test.ts`
Expected: FAIL ("Failed to resolve import ./calculos").

- [ ] **Step 3: Implementar**

```ts
// Cálculos de venta sin dependencias: los usan el formulario (vista en vivo) y la API (fuente de verdad).

export const MAX_DESCUENTO = 10000;
export const MENSAJE_DEBAJO_COSTO = "El descuento excede el costo del producto.";

export interface LineaEntrada {
  precioLista: number;
  costo: number;
  cantidad: number;
  descuentoCentesimos: number;
}

export interface LineaCalculada {
  bruto: number;
  descontado: number;
  subtotal: number;
  debajoDelCosto: boolean;
}

export interface PagoEntrada {
  medioId: number;
  monto: number;
}

// Decena más cercana, la mitad hacia arriba.
export function redondearDecena(n: number): number {
  return Math.floor((n + 5) / 10) * 10;
}

export function calcularLinea({ precioLista, costo, cantidad, descuentoCentesimos }: LineaEntrada): LineaCalculada {
  const bruto = precioLista * cantidad;
  if (descuentoCentesimos === 0) return { bruto, descontado: 0, subtotal: bruto, debajoDelCosto: false };
  // Todo en enteros para no arrastrar errores de punto flotante: bruto × (10000 − d) / 10000, redondeado a la decena.
  const subtotal = Math.floor((bruto * (MAX_DESCUENTO - descuentoCentesimos) + 50000) / 100000) * 10;
  return { bruto, descontado: bruto - subtotal, subtotal, debajoDelCosto: subtotal < costo * cantidad };
}

export function calcularVenta(lineas: LineaEntrada[]) {
  const calculadas = lineas.map(calcularLinea);
  return {
    lineas: calculadas,
    total: calculadas.reduce((suma, l) => suma + l.subtotal, 0),
    hayDebajoDelCosto: calculadas.some((l) => l.debajoDelCosto),
  };
}

export function validarDescuento(d: number): string | null {
  return Number.isInteger(d) && d >= 0 && d <= MAX_DESCUENTO ? null : "El descuento debe estar entre 0,01 % y 100 %";
}

export function validarPagos(total: number, pagos: PagoEntrada[]): string | null {
  if (pagos.some((p) => !Number.isInteger(p.monto) || p.monto <= 0)) {
    return "Cada pago tiene que ser un monto entero mayor a 0";
  }
  if (new Set(pagos.map((p) => p.medioId)).size !== pagos.length) return "No se puede repetir un medio de pago";
  if (pagos.length === 0) return total === 0 ? null : "Falta cargar el pago";
  const suma = pagos.reduce((s, p) => s + p.monto, 0);
  return suma === total ? null : `Los pagos suman ${formatearPesos(suma)} y el total es ${formatearPesos(total)}`;
}

// "12,5" → 1250. Vacío → 0 (sin descuento). null si no es un porcentaje válido.
export function porcentajeACentesimos(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (limpio === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const centesimos = Math.round(Number(limpio) * 100);
  return centesimos <= MAX_DESCUENTO ? centesimos : null;
}

export function centesimosATexto(c: number): string {
  return `${(c / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;
}

export function formatearPesos(n: number): string {
  return `$ ${n.toLocaleString("es-AR")}`;
}
```

- [ ] **Step 4: Correr y ver que pasa**

Run: `npx vitest run src/lib/ventas/calculos.test.ts`
Expected: PASS (todos).

- [ ] **Step 5: Commit**

```bash
git add src/lib/ventas/calculos.ts src/lib/ventas/calculos.test.ts
git commit -m "Cálculos de venta: descuento con redondeo a la decena, control de costo y pagos exactos" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Lógica pura de facturación

**Files:**
- Create: `src/lib/ventas/facturacion.ts`
- Test: `src/lib/ventas/facturacion.test.ts`

**Interfaces:**
- Produces:
  - `type EstadoFacturacion = "PENDIENTE" | "PARCIAL" | "FACTURADA"`
  - `AVISO_NOTA_CREDITO = "Esta venta ya fue facturada en ARCA: recordá emitir la nota de crédito."`
  - `estadoFacturacion(pagos: { facturado: boolean }[]): EstadoFacturacion` (sin pagos → `"FACTURADA"`)
  - `diaArgentina(fecha: Date): string` (`"AAAA-MM-DD"`)
  - `interface PagoParaAgrupar { pagoId: number; ventaId: number; fecha: Date; medioId: number; medioNombre: string; monto: number }`
  - `interface GrupoFacturacion { dia: string; medioId: number; medioNombre: string; cantidadVentas: number; total: number; pagoIds: number[]; ventaIds: number[] }`
  - `agruparPorDiaYMedio(pagos: PagoParaAgrupar[]): GrupoFacturacion[]` (día descendente, luego medio por nombre)

- [ ] **Step 1: Escribir los tests**

```ts
import { describe, expect, it } from "vitest";
import { agruparPorDiaYMedio, diaArgentina, estadoFacturacion, type PagoParaAgrupar } from "./facturacion";

describe("estadoFacturacion", () => {
  it("pendiente, parcial o facturada según sus pagos", () => {
    expect(estadoFacturacion([{ facturado: false }, { facturado: false }])).toBe("PENDIENTE");
    expect(estadoFacturacion([{ facturado: true }, { facturado: false }])).toBe("PARCIAL");
    expect(estadoFacturacion([{ facturado: true }])).toBe("FACTURADA");
  });
  it("una venta de total 0 sin pagos no tiene nada que facturar", () => {
    expect(estadoFacturacion([])).toBe("FACTURADA");
  });
});

describe("diaArgentina", () => {
  it("usa la hora de Argentina aunque en UTC ya sea el día siguiente", () => {
    // 10/10 23:30 en Argentina = 11/10 02:30 UTC
    expect(diaArgentina(new Date("2026-10-11T02:30:00Z"))).toBe("2026-10-10");
    expect(diaArgentina(new Date("2026-10-11T03:00:00Z"))).toBe("2026-10-11");
  });
});

describe("agruparPorDiaYMedio", () => {
  const pago = (p: Partial<PagoParaAgrupar>): PagoParaAgrupar => ({
    pagoId: 1,
    ventaId: 1,
    fecha: new Date("2026-10-10T15:00:00Z"),
    medioId: 1,
    medioNombre: "EFECTIVO",
    monto: 100,
    ...p,
  });

  it("suma por día y medio, cuenta ventas distintas y ordena del día más nuevo al más viejo", () => {
    const grupos = agruparPorDiaYMedio([
      pago({ pagoId: 1, ventaId: 10, monto: 6000 }),
      pago({ pagoId: 2, ventaId: 10, medioId: 2, medioNombre: "POSNET", monto: 4000 }),
      pago({ pagoId: 3, ventaId: 11, monto: 500 }),
      pago({ pagoId: 4, ventaId: 12, fecha: new Date("2026-10-11T15:00:00Z"), monto: 700 }),
    ]);
    expect(grupos).toEqual([
      { dia: "2026-10-11", medioId: 1, medioNombre: "EFECTIVO", cantidadVentas: 1, total: 700, pagoIds: [4], ventaIds: [12] },
      { dia: "2026-10-10", medioId: 1, medioNombre: "EFECTIVO", cantidadVentas: 2, total: 6500, pagoIds: [1, 3], ventaIds: [10, 11] },
      { dia: "2026-10-10", medioId: 2, medioNombre: "POSNET", cantidadVentas: 1, total: 4000, pagoIds: [2], ventaIds: [10] },
    ]);
  });

  it("sin pagos no hay grupos", () => {
    expect(agruparPorDiaYMedio([])).toEqual([]);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npx vitest run src/lib/ventas/facturacion.test.ts`
Expected: FAIL (import no resuelto).

- [ ] **Step 3: Implementar**

```ts
// Facturación por renglón de pago, agrupada por día (hora de Argentina) y medio de pago.

export type EstadoFacturacion = "PENDIENTE" | "PARCIAL" | "FACTURADA";

export const AVISO_NOTA_CREDITO = "Esta venta ya fue facturada en ARCA: recordá emitir la nota de crédito.";

export function estadoFacturacion(pagos: { facturado: boolean }[]): EstadoFacturacion {
  const facturados = pagos.filter((p) => p.facturado).length;
  if (facturados === pagos.length) return "FACTURADA";
  return facturados === 0 ? "PENDIENTE" : "PARCIAL";
}

const FORMATO_DIA = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function diaArgentina(fecha: Date): string {
  return FORMATO_DIA.format(fecha);
}

export interface PagoParaAgrupar {
  pagoId: number;
  ventaId: number;
  fecha: Date;
  medioId: number;
  medioNombre: string;
  monto: number;
}

export interface GrupoFacturacion {
  dia: string;
  medioId: number;
  medioNombre: string;
  cantidadVentas: number;
  total: number;
  pagoIds: number[];
  ventaIds: number[];
}

export function agruparPorDiaYMedio(pagos: PagoParaAgrupar[]): GrupoFacturacion[] {
  const grupos = new Map<string, GrupoFacturacion>();
  for (const p of pagos) {
    const dia = diaArgentina(p.fecha);
    const clave = `${dia}|${p.medioId}`;
    const grupo =
      grupos.get(clave) ??
      { dia, medioId: p.medioId, medioNombre: p.medioNombre, cantidadVentas: 0, total: 0, pagoIds: [], ventaIds: [] };
    grupo.total += p.monto;
    grupo.pagoIds.push(p.pagoId);
    if (!grupo.ventaIds.includes(p.ventaId)) grupo.ventaIds.push(p.ventaId);
    grupo.cantidadVentas = grupo.ventaIds.length;
    grupos.set(clave, grupo);
  }
  return [...grupos.values()].sort((a, b) =>
    a.dia === b.dia ? a.medioNombre.localeCompare(b.medioNombre) : b.dia.localeCompare(a.dia)
  );
}
```

- [ ] **Step 4: Correr y ver que pasa**

Run: `npx vitest run src/lib/ventas/facturacion.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ventas/facturacion.ts src/lib/ventas/facturacion.test.ts
git commit -m "Facturación: estado por pagos y agrupado por día argentino y medio" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Esquema y migración `fase2_ventas` (con ensayo en `gema_test`)

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/<timestamp>_fase2_ventas/migration.sql` (generado + datos)
- Create: `scripts/verificar-fase2.mjs`

**Interfaces:**
- Produces (Prisma): enum `EstadoVenta { ACTIVA ANULADA }`; en `ventas`: `estado`, `anuladaEn`, `anuladaPorId`, `motivoAnulacion`, `requiereNotaCredito`, `solicitaFactura`, `facturaEmail`, `facturaCuitRazon`, `modificadaEn`, `modificadaPorId`, relaciones `pagos`, `anuladaPor`, `modificadaPor`; `mediosdepago Int?`; en `detalledeventas`: `descuentoCentesimos`, `subtotal`, `costounitario`; modelo `pagosventa` con relaciones `venta`, `medio`, `facturadoPor`.

- [ ] **Step 1: Frenar `npm run dev` si está corriendo.**

- [ ] **Step 2: Editar `prisma/schema.prisma`**

Reemplazar el modelo `detalledeventas` por:

```prisma
model detalledeventas {
  id                  Int    @id @default(autoincrement())
  ventacodigo         Int
  productocodigo      String
  cantidad            Int
  preciounitario      Int
  descuentoCentesimos Int    @default(0)
  subtotal            Int    @default(0)
  costounitario       Int    @default(0)

  venta    ventas    @relation(fields: [ventacodigo], references: [id])
  producto productos @relation(fields: [productocodigo], references: [id])
}
```

En `mediosdepago`, agregar la línea `pagos  pagosventa[]` debajo de `ventas ventas[]`.

Reemplazar el modelo `ventas` por:

```prisma
enum EstadoVenta {
  ACTIVA
  ANULADA
}

model ventas {
  id                  Int         @id @default(autoincrement())
  mediosdepago        Int?
  total               Int
  fecha               DateTime    @db.DateTime(3)
  usuarioId           Int?
  estado              EstadoVenta @default(ACTIVA)
  anuladaEn           DateTime?   @db.DateTime(3)
  anuladaPorId        Int?
  motivoAnulacion     String?     @db.VarChar(255)
  requiereNotaCredito Boolean     @default(false)
  solicitaFactura     Boolean     @default(false)
  facturaEmail        String?     @db.VarChar(191)
  facturaCuitRazon    String?     @db.VarChar(191)
  modificadaEn        DateTime?   @db.DateTime(3)
  modificadaPorId     Int?

  mediodepago   mediosdepago?     @relation(fields: [mediosdepago], references: [id])
  detalles      detalledeventas[]
  pagos         pagosventa[]
  usuario       usuarios?         @relation("VentaUsuario", fields: [usuarioId], references: [id], onDelete: Restrict)
  anuladaPor    usuarios?         @relation("VentaAnuladaPor", fields: [anuladaPorId], references: [id], onDelete: Restrict)
  modificadaPor usuarios?         @relation("VentaModificadaPor", fields: [modificadaPorId], references: [id], onDelete: Restrict)
}

model pagosventa {
  id             Int       @id @default(autoincrement())
  ventaId        Int
  medioId        Int
  monto          Int
  facturado      Boolean   @default(false)
  facturadoEn    DateTime? @db.DateTime(3)
  facturadoPorId Int?

  venta        ventas       @relation(fields: [ventaId], references: [id])
  medio        mediosdepago @relation(fields: [medioId], references: [id])
  facturadoPor usuarios?    @relation(fields: [facturadoPorId], references: [id], onDelete: Restrict)

  @@index([ventaId])
  @@index([facturado, medioId])
}
```

En `usuarios`, reemplazar `ventas ventas[]` por:

```prisma
  ventas            ventas[]     @relation("VentaUsuario")
  ventasAnuladas    ventas[]     @relation("VentaAnuladaPor")
  ventasModificadas ventas[]     @relation("VentaModificadaPor")
  pagosFacturados   pagosventa[]
```

- [ ] **Step 3: Generar la migración sin aplicarla**

Run: `npx prisma migrate dev --create-only --name fase2_ventas`
Expected: crea `prisma/migrations/<timestamp>_fase2_ventas/migration.sql`.

Revisar el SQL: solo puede contener `CREATE TABLE`, `ALTER TABLE … ADD COLUMN`, `MODIFY \`mediosdepago\` INTEGER NULL`, `CREATE INDEX`, `DROP FOREIGN KEY`/`ADD CONSTRAINT` de claves foráneas. Si aparece `DROP TABLE`, `DROP COLUMN` o un `DROP FOREIGN KEY` de `ventas_usuarioId_fkey` sin volver a crearlo, **parar** y revisar el esquema.

- [ ] **Step 4: Agregar la migración de datos al final de `migration.sql`**

```sql
-- Datos existentes: un renglón de pago por venta, ya facturado.
INSERT INTO `pagosventa` (`ventaId`, `medioId`, `monto`, `facturado`, `facturadoEn`)
  SELECT `id`, `mediosdepago`, `total`, true, `fecha` FROM `ventas` WHERE `mediosdepago` IS NOT NULL;

-- Subtotal sin descuento y costo histórico aproximado (costo actual del producto).
UPDATE `detalledeventas` d JOIN `productos` p ON p.`id` = d.`productocodigo`
  SET d.`subtotal` = d.`preciounitario` * d.`cantidad`,
      d.`costounitario` = p.`preciocompra`;
```

- [ ] **Step 5: Escribir `scripts/verificar-fase2.mjs`**

```js
// Verifica la migración fase2_ventas. Uso:
//   node --env-file=.env.local scripts/verificar-fase2.mjs --antes   (antes de migrar: solo conteos)
//   node --env-file=.env.local scripts/verificar-fase2.mjs           (después de migrar)
// DATABASE_URL del entorno manda sobre .env.local.
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const antes = process.argv.includes("--antes");
try {
  const conteo = async (tabla) => Number((await prisma.$queryRawUnsafe(`SELECT COUNT(*) AS n FROM \`${tabla}\``))[0].n);
  const conteos = {
    ventas: await conteo("ventas"),
    detalledeventas: await conteo("detalledeventas"),
    productos: await conteo("productos"),
  };
  if (!antes) conteos.pagosventa = await conteo("pagosventa");
  console.log("Conteos:", conteos);

  if (!antes) {
    const pagosMal = await prisma.$queryRaw`
      SELECT v.id FROM ventas v LEFT JOIN pagosventa p ON p.ventaId = v.id
      GROUP BY v.id
      HAVING COUNT(p.id) <> 1 OR SUM(p.monto) <> MAX(v.total) OR MIN(p.facturado) = 0`;
    console.log(pagosMal.length === 0 ? "OK: cada venta tiene un pago igual al total y facturado" : "ERROR pagos:", pagosMal);

    const descuadradas = await prisma.$queryRaw`
      SELECT v.id, v.total, SUM(d.subtotal) AS suma FROM ventas v JOIN detalledeventas d ON d.ventacodigo = v.id
      GROUP BY v.id, v.total HAVING SUM(d.subtotal) <> v.total`;
    console.log(
      descuadradas.length === 0 ? "OK: los subtotales suman el total en todas las ventas" : "AVISO (datos viejos, no se modifican):",
      descuadradas.map((d) => ({ id: d.id, total: d.total, suma: Number(d.suma) }))
    );
  }
} finally {
  await prisma.$disconnect();
}
```

- [ ] **Step 6: Clonar `gema_dev` en `gema_test` con un respaldo**

En PowerShell (genera el respaldo con el script de la Fase 0, apuntando a `host.docker.internal`):

```powershell
$sp = "$env:TEMP\gema-ensayo"; New-Item -ItemType Directory -Force $sp | Out-Null
(Get-Content .env.local | Where-Object { $_ -match '^DATABASE_URL=' }) -replace '@localhost:', '@host.docker.internal:' | Set-Content "$sp\env.respaldo" -Encoding utf8
& .\scripts\respaldar.ps1 -EnvFile "$sp\env.respaldo"
Remove-Item "$sp\env.respaldo"
```

Expected: `Respaldo creado: …\respaldos\gema-AAAAMMDD-HHMMSS.sql`.

En bash (renombra la base dentro del archivo y lo carga; la clave va por variable de entorno, no por línea de comandos):

```bash
ARCHIVO=$(ls -t respaldos/gema-*.sql | head -1)
sed 's/`gema_dev`/`gema_test`/g' "$ARCHIVO" > "$TEMP/gema_test.sql"
URL=$(grep '^DATABASE_URL' .env.local | cut -d= -f2- | tr -d '"')
export MYSQL_PWD=$(node -e "console.log(decodeURIComponent(new URL(process.argv[1]).password))" "$URL")
docker run --rm -i -e MYSQL_PWD mysql:8.4 mysql -h host.docker.internal -u "$(node -e "console.log(new URL(process.argv[1]).username)" "$URL")" < "$TEMP/gema_test.sql"
unset MYSQL_PWD
```

Expected: sin errores.

- [ ] **Step 7: Ensayar en `gema_test`**

```bash
URL=$(grep '^DATABASE_URL' .env.local | cut -d= -f2- | tr -d '"')
export DATABASE_URL="${URL/\/gema_dev/\/gema_test}"
node scripts/verificar-fase2.mjs --antes
npx prisma migrate deploy
node scripts/verificar-fase2.mjs
unset DATABASE_URL
```

Expected: los conteos de `ventas`, `detalledeventas` y `productos` son iguales antes y después; `pagosventa` = `ventas`; "OK: cada venta tiene un pago igual al total y facturado". La línea de subtotales es OK o un AVISO informativo (anotar los ids en el resumen final; no se corrigen).

- [ ] **Step 8: Aplicar en `gema_dev` y regenerar el cliente**

```bash
node --env-file=.env.local scripts/verificar-fase2.mjs --antes
npx prisma migrate deploy
node --env-file=.env.local scripts/verificar-fase2.mjs
npx prisma generate
```

Expected: mismos resultados que en el ensayo.

- [ ] **Step 9: Compilar**

Run: `npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "products/\|productsSlice\|validator.ts"`
Expected: errores solo en archivos de ventas que se reescriben en las Tareas 6–7 (`src/pages/api/sales/*.ts`, por `mediosdepago` opcional y la relación renombrada). Anotarlos; no corregirlos acá.

- [ ] **Step 10: Commit**

```bash
git add prisma/schema.prisma prisma/migrations scripts/verificar-fase2.mjs
git commit -m "Migración fase2_ventas: pagos por venta, descuento, subtotal, costo histórico, anulación y factura" -m "Las ventas existentes reciben un pago facturado; no se borra ningún dato." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Tipos de lectura, esquemas Zod y consultas sin costo

**Files:**
- Create: `src/types/ventas.ts`
- Create: `src/types/ventasSchemas.ts`
- Create: `src/lib/ventas/consultas.ts`
- Test: `src/lib/ventas/consultas.test.ts`
- Test: `src/types/ventasSchemas.test.ts`

**Interfaces:**
- Consumes: `estadoFacturacion` (Tarea 3).
- Produces:
  - `src/types/ventas.ts`:
    ```ts
    export interface RefUsuario { id: number; nombre: string }
    export interface DetalleVentaLectura { productocodigo: string; nombre: string; cantidad: number; preciounitario: number; descuentoCentesimos: number; subtotal: number }
    export interface PagoVentaLectura { id: number; medio: { id: number; nombre: string }; monto: number; facturado: boolean }
    export interface VentaLectura { id: number; fecha: string; total: number; estado: "ACTIVA" | "ANULADA"; anuladaEn: string | null; motivoAnulacion: string | null; anuladaPor: RefUsuario | null; requiereNotaCredito: boolean; solicitaFactura: boolean; facturaEmail: string | null; facturaCuitRazon: string | null; usuario: RefUsuario | null; estadoFacturacion: "PENDIENTE" | "PARCIAL" | "FACTURADA"; detalles: DetalleVentaLectura[]; pagos: PagoVentaLectura[] }
    ```
  - `src/types/ventasSchemas.ts`: `crearVentaSchema`, `modificarVentaSchema`, `anularVentaSchema`, `facturarSchema`, tipos `CrearVentaDatos`, `ModificarVentaDatos`, `primerError(e: z.ZodError): string`.
  - `src/lib/ventas/consultas.ts`: `SELECT_VENTA`, `type VentaConsultada`, `aVentaLectura(v: VentaConsultada): VentaLectura`.

- [ ] **Step 1: Escribir los tests**

`src/lib/ventas/consultas.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { aVentaLectura, type VentaConsultada } from "./consultas";

const ventaVieja: VentaConsultada = {
  id: 470,
  fecha: new Date("2026-06-24T12:43:15.495Z"),
  total: 400,
  estado: "ACTIVA",
  anuladaEn: null,
  motivoAnulacion: null,
  requiereNotaCredito: false,
  solicitaFactura: false,
  facturaEmail: null,
  facturaCuitRazon: null,
  usuario: null,
  anuladaPor: null,
  detalles: [
    { productocodigo: "10020101", cantidad: 2, preciounitario: 150, descuentoCentesimos: 0, subtotal: 300, producto: { nombre: "COPIA DOBLE FAZ" } },
    { productocodigo: "100101010", cantidad: 1, preciounitario: 100, descuentoCentesimos: 0, subtotal: 100, producto: { nombre: "COPIA SIMPLE" } },
  ],
  pagos: [{ id: 1, monto: 400, facturado: true, medio: { id: 3, nombre: "POSNET" } }],
};

describe("aVentaLectura", () => {
  it("convierte una venta migrada (sin descuentos, un pago facturado)", () => {
    expect(aVentaLectura(ventaVieja)).toEqual({
      id: 470,
      fecha: "2026-06-24T12:43:15.495Z",
      total: 400,
      estado: "ACTIVA",
      anuladaEn: null,
      motivoAnulacion: null,
      anuladaPor: null,
      requiereNotaCredito: false,
      solicitaFactura: false,
      facturaEmail: null,
      facturaCuitRazon: null,
      usuario: null,
      estadoFacturacion: "FACTURADA",
      detalles: [
        { productocodigo: "10020101", nombre: "COPIA DOBLE FAZ", cantidad: 2, preciounitario: 150, descuentoCentesimos: 0, subtotal: 300 },
        { productocodigo: "100101010", nombre: "COPIA SIMPLE", cantidad: 1, preciounitario: 100, descuentoCentesimos: 0, subtotal: 100 },
      ],
      pagos: [{ id: 1, monto: 400, facturado: true, medio: { id: 3, nombre: "POSNET" } }],
    });
  });

  it("nunca expone el costo", () => {
    const texto = JSON.stringify(aVentaLectura(ventaVieja));
    expect(texto).not.toMatch(/costo|preciocompra/i);
  });

  it("calcula el estado de facturación parcial", () => {
    const venta = { ...ventaVieja, pagos: [...ventaVieja.pagos, { id: 2, monto: 1, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } }] };
    expect(aVentaLectura(venta).estadoFacturacion).toBe("PARCIAL");
  });
});
```

`src/types/ventasSchemas.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { anularVentaSchema, crearVentaSchema, facturarSchema, modificarVentaSchema, primerError } from "./ventasSchemas";

describe("crearVentaSchema", () => {
  const base = { lineas: [{ productoId: "123", cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: 1, monto: 100 }] };
  it("acepta una venta mínima y recorta el código", () => {
    const r = crearVentaSchema.parse({ ...base, lineas: [{ productoId: " 123 ", cantidad: 1, descuentoCentesimos: 0 }] });
    expect(r.lineas[0].productoId).toBe("123");
  });
  it("rechaza sin líneas, cantidad 0 y descuento fuera de rango", () => {
    expect(crearVentaSchema.safeParse({ ...base, lineas: [] }).success).toBe(false);
    expect(crearVentaSchema.safeParse({ ...base, lineas: [{ productoId: "1", cantidad: 0, descuentoCentesimos: 0 }] }).success).toBe(false);
    expect(crearVentaSchema.safeParse({ ...base, lineas: [{ productoId: "1", cantidad: 1, descuentoCentesimos: 10001 }] }).success).toBe(false);
  });
  it("si pide factura exige un email válido", () => {
    const r = crearVentaSchema.safeParse({ ...base, factura: { email: "no-es-mail" } });
    expect(r.success).toBe(false);
    if (!r.success) expect(primerError(r.error)).toBe("Email inválido");
    expect(crearVentaSchema.safeParse({ ...base, factura: { email: "a@b.com" } }).success).toBe(true);
  });
  it("ignora precios o fecha que mande el navegador", () => {
    const r = crearVentaSchema.parse({ ...base, total: 1, fecha: "2020-01-01", lineas: [{ ...base.lineas[0], preciounitario: 1 }] });
    expect(r).not.toHaveProperty("total");
    expect(r.lineas[0]).not.toHaveProperty("preciounitario");
  });
});

describe("otros esquemas", () => {
  it("anular exige motivo no vacío", () => {
    expect(anularVentaSchema.safeParse({ motivo: "   " }).success).toBe(false);
    expect(anularVentaSchema.parse({ motivo: " error de carga " }).motivo).toBe("error de carga");
  });
  it("modificar exige al menos un cambio y acepta factura null", () => {
    expect(modificarVentaSchema.safeParse({}).success).toBe(false);
    expect(modificarVentaSchema.safeParse({ factura: null }).success).toBe(true);
  });
  it("facturar exige ids", () => {
    expect(facturarSchema.safeParse({ pagoIds: [], facturado: true }).success).toBe(false);
    expect(facturarSchema.safeParse({ pagoIds: [1, 2], facturado: false }).success).toBe(true);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npx vitest run src/lib/ventas/consultas.test.ts src/types/ventasSchemas.test.ts`
Expected: FAIL (imports no resueltos).

- [ ] **Step 3: Implementar**

`src/types/ventas.ts`:

```ts
// Forma en que la API devuelve una venta. La comparten el servidor y la interfaz; no incluye costos.
import type { EstadoFacturacion } from "@/lib/ventas/facturacion";

export interface RefUsuario {
  id: number;
  nombre: string;
}

export interface DetalleVentaLectura {
  productocodigo: string;
  nombre: string;
  cantidad: number;
  preciounitario: number;
  descuentoCentesimos: number;
  subtotal: number;
}

export interface PagoVentaLectura {
  id: number;
  medio: { id: number; nombre: string };
  monto: number;
  facturado: boolean;
}

export interface VentaLectura {
  id: number;
  fecha: string;
  total: number;
  estado: "ACTIVA" | "ANULADA";
  anuladaEn: string | null;
  motivoAnulacion: string | null;
  anuladaPor: RefUsuario | null;
  requiereNotaCredito: boolean;
  solicitaFactura: boolean;
  facturaEmail: string | null;
  facturaCuitRazon: string | null;
  usuario: RefUsuario | null;
  estadoFacturacion: EstadoFacturacion;
  detalles: DetalleVentaLectura[];
  pagos: PagoVentaLectura[];
}
```

`src/types/ventasSchemas.ts`:

```ts
import { z } from "zod";

const linea = z.object({
  productoId: z.string().trim().min(1, "Falta el código del producto"),
  cantidad: z.number().int().positive("La cantidad tiene que ser mayor a 0"),
  descuentoCentesimos: z.number().int().min(0).max(10000, "El descuento debe estar entre 0,01 % y 100 %"),
});

const pago = z.object({
  medioId: z.number().int().positive("Elegí el medio de pago"),
  monto: z.number().int().positive("Cada pago tiene que ser un monto entero mayor a 0"),
});

const factura = z.object({
  email: z.string().trim().email("Email inválido"),
  cuitRazon: z.string().trim().max(191).optional(),
});

export const crearVentaSchema = z.object({
  lineas: z.array(linea).min(1, "La venta no tiene productos"),
  pagos: z.array(pago),
  factura: factura.optional(),
});

export const modificarVentaSchema = z
  .object({ pagos: z.array(pago).optional(), factura: factura.nullable().optional() })
  .refine((d) => d.pagos !== undefined || d.factura !== undefined, "No hay cambios para guardar");

export const anularVentaSchema = z.object({
  motivo: z.string().trim().min(1, "El motivo es obligatorio").max(255, "El motivo es demasiado largo"),
});

export const facturarSchema = z.object({
  pagoIds: z.array(z.number().int().positive()).min(1, "No hay pagos seleccionados"),
  facturado: z.boolean(),
});

export type CrearVentaDatos = z.infer<typeof crearVentaSchema>;
export type ModificarVentaDatos = z.infer<typeof modificarVentaSchema>;

export function primerError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos inválidos";
}
```

`src/lib/ventas/consultas.ts`:

```ts
// Lectura de ventas: un único select para toda la API, sin costo ni precio de compra.
import type { Prisma } from "@prisma/client";
import type { VentaLectura } from "@/types/ventas";
import { estadoFacturacion } from "./facturacion";

export const SELECT_VENTA = {
  id: true,
  fecha: true,
  total: true,
  estado: true,
  anuladaEn: true,
  motivoAnulacion: true,
  requiereNotaCredito: true,
  solicitaFactura: true,
  facturaEmail: true,
  facturaCuitRazon: true,
  usuario: { select: { id: true, nombre: true } },
  anuladaPor: { select: { id: true, nombre: true } },
  detalles: {
    select: {
      productocodigo: true,
      cantidad: true,
      preciounitario: true,
      descuentoCentesimos: true,
      subtotal: true,
      producto: { select: { nombre: true } },
    },
    orderBy: { id: "asc" },
  },
  pagos: {
    select: { id: true, monto: true, facturado: true, medio: { select: { id: true, nombre: true } } },
    orderBy: { id: "asc" },
  },
} satisfies Prisma.ventasSelect;

export type VentaConsultada = Prisma.ventasGetPayload<{ select: typeof SELECT_VENTA }>;

export function aVentaLectura(v: VentaConsultada): VentaLectura {
  return {
    id: v.id,
    fecha: v.fecha.toISOString(),
    total: v.total,
    estado: v.estado,
    anuladaEn: v.anuladaEn ? v.anuladaEn.toISOString() : null,
    motivoAnulacion: v.motivoAnulacion,
    anuladaPor: v.anuladaPor,
    requiereNotaCredito: v.requiereNotaCredito,
    solicitaFactura: v.solicitaFactura,
    facturaEmail: v.facturaEmail,
    facturaCuitRazon: v.facturaCuitRazon,
    usuario: v.usuario,
    estadoFacturacion: estadoFacturacion(v.pagos),
    detalles: v.detalles.map((d) => ({
      productocodigo: d.productocodigo,
      nombre: d.producto.nombre,
      cantidad: d.cantidad,
      preciounitario: d.preciounitario,
      descuentoCentesimos: d.descuentoCentesimos,
      subtotal: d.subtotal,
    })),
    pagos: v.pagos.map((p) => ({ id: p.id, monto: p.monto, facturado: p.facturado, medio: p.medio })),
  };
}
```

- [ ] **Step 4: Correr y ver que pasa**

Run: `npx vitest run src/lib/ventas/consultas.test.ts src/types/ventasSchemas.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/types/ventas.ts src/types/ventasSchemas.ts src/types/ventasSchemas.test.ts src/lib/ventas/consultas.ts src/lib/ventas/consultas.test.ts
git commit -m "Tipos de lectura de ventas, esquemas Zod y consulta única sin costos" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Crear y leer ventas (servicio + API)

**Files:**
- Create: `src/lib/ventas/servicio.ts`
- Rewrite: `src/pages/api/sales/index.ts`
- Test: `src/lib/ventas/servicio.db.test.ts`

**Interfaces:**
- Consumes: `calcularVenta`, `validarDescuento`, `validarPagos`, `MENSAJE_DEBAJO_COSTO` (Tarea 2); `SELECT_VENTA`, `aVentaLectura` (Tarea 5); `CrearVentaDatos`, `crearVentaSchema`, `primerError` (Tarea 5).
- Produces (en `servicio.ts`):
  - `class ErrorDeVenta extends Error { status: 400 | 404 | 409 }`
  - `crearVenta(datos: CrearVentaDatos, usuarioId: number): Promise<number>` (id)
  - `obtenerVenta(id: number): Promise<VentaLectura | null>`
  - `listarVentas(): Promise<VentaLectura[]>` (fecha descendente)
  - `responderErrorDeVenta(res: NextApiResponse, error: unknown)`: 4xx si es `ErrorDeVenta`, si no `responderErrorInterno`.

- [ ] **Step 1: Escribir los tests de integración**

`src/lib/ventas/servicio.db.test.ts` (se completa en las Tareas 7 y 8):

```ts
// Prueba de integración contra la base de desarrollo (usa DATABASE_URL de .env.local).
// Se corre con: npm run test:db. Crea y borra sus propios productos, medios y usuario.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { MENSAJE_DEBAJO_COSTO } from "./calculos";
import { crearVenta, ErrorDeVenta, obtenerVenta } from "./servicio";

const PREFIJO = "PRUEBA-F2";
const ctx = { usuarioId: 0, efectivo: 0, tarjeta: 0 };

async function limpiar() {
  const ventas = await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: PREFIJO } } } }, select: { id: true } });
  const ids = ventas.map((v) => v.id);
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ids } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ids } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ids } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: PREFIJO } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

async function stockDe(id: string) {
  return (await prisma.productos.findUniqueOrThrow({ where: { id } })).stock;
}

beforeAll(async () => {
  await limpiar();
  const categoria = await prisma.categorias.findFirstOrThrow();
  const proveedor = await prisma.proveedor.findFirstOrThrow();
  const base = { categoria: categoria.id, proveedor: proveedor.id, stockminimo: 0, tiendaonline: 0, fechamodificacion: new Date() };
  await prisma.productos.createMany({
    data: [
      { ...base, id: `${PREFIJO}-A`, nombre: "Libro prueba A", precioventa: 10000, preciocompra: 4000, stock: 5 },
      { ...base, id: `${PREFIJO}-B`, nombre: "Lápiz prueba B", precioventa: 1000, preciocompra: 500, stock: 1 },
    ],
  });
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo` } })).id;
  ctx.tarjeta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Tarjeta` } })).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

beforeEach(async () => {
  await prisma.productos.update({ where: { id: `${PREFIJO}-A` }, data: { stock: 5 } });
  await prisma.productos.update({ where: { id: `${PREFIJO}-B` }, data: { stock: 1 } });
});

afterAll(async () => {
  await limpiar();
  await prisma.$disconnect();
});

describe("crearVenta", () => {
  it("graba dos pagos, descuenta stock, guarda costo histórico y calcula el total en el servidor", async () => {
    const id = await crearVenta(
      {
        lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 1, descuentoCentesimos: 1500 }],
        pagos: [
          { medioId: ctx.efectivo, monto: 5000 },
          { medioId: ctx.tarjeta, monto: 3500 },
        ],
      },
      ctx.usuarioId
    );
    const venta = await obtenerVenta(id);
    expect(venta?.total).toBe(8500);
    expect(venta?.detalles[0]).toMatchObject({ preciounitario: 10000, descuentoCentesimos: 1500, subtotal: 8500 });
    expect(venta?.pagos.map((p) => p.monto)).toEqual([5000, 3500]);
    expect(venta?.estadoFacturacion).toBe("PENDIENTE");
    expect(await stockDe(`${PREFIJO}-A`)).toBe(4);
    const detalle = await prisma.detalledeventas.findFirstOrThrow({ where: { ventacodigo: id } });
    expect(detalle.costounitario).toBe(4000);
  });

  it("rechaza un descuento debajo del costo sin tocar el stock", async () => {
    const intento = crearVenta(
      { lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 1, descuentoCentesimos: 7000 }], pagos: [{ medioId: ctx.efectivo, monto: 3000 }] },
      ctx.usuarioId
    );
    await expect(intento).rejects.toThrow(MENSAJE_DEBAJO_COSTO);
    await expect(intento).rejects.toBeInstanceOf(ErrorDeVenta);
    expect(await stockDe(`${PREFIJO}-A`)).toBe(5);
  });

  it("rechaza pagos que no cuadran", async () => {
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: ctx.efectivo, monto: 900 }] }, ctx.usuarioId)
    ).rejects.toThrow("Los pagos suman $ 900 y el total es $ 1.000");
  });

  it("rechaza productos inexistentes y repetidos", async () => {
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-NO`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [] }, ctx.usuarioId)
    ).rejects.toThrow(`Producto no encontrado [${PREFIJO}-NO]`);
    const linea = { productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 };
    await expect(crearVenta({ lineas: [linea, linea], pagos: [{ medioId: ctx.efectivo, monto: 2000 }] }, ctx.usuarioId)).rejects.toThrow(
      "Hay productos repetidos en la venta"
    );
  });

  it("dos ventas simultáneas por la última unidad: pasa una sola", async () => {
    const vender = () =>
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: ctx.efectivo, monto: 1000 }] }, ctx.usuarioId);
    const resultados = await Promise.allSettled([vender(), vender()]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rechazo = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(String(rechazo.reason.message)).toContain("Stock insuficiente");
    expect(await stockDe(`${PREFIJO}-B`)).toBe(0);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npm run test:db -- servicio`
Expected: FAIL (`./servicio` no existe).

- [ ] **Step 3: Implementar `src/lib/ventas/servicio.ts`**

```ts
// Escrituras y lecturas de ventas. Toda la lógica que toca varias tablas vive acá, dentro de transacciones.
import type { NextApiResponse } from "next";
import { prisma } from "@/lib/prisma";
import { responderErrorInterno } from "@/lib/errores";
import type { CrearVentaDatos } from "@/types/ventasSchemas";
import type { VentaLectura } from "@/types/ventas";
import { calcularVenta, MENSAJE_DEBAJO_COSTO, validarDescuento, validarPagos } from "./calculos";
import { aVentaLectura, SELECT_VENTA } from "./consultas";

export class ErrorDeVenta extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeVenta";
  }
}

export function responderErrorDeVenta(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeVenta) return res.status(error.status).json({ error: error.message });
  return responderErrorInterno(res, error);
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function validarMedios(tx: Tx, medioIds: number[]) {
  if (medioIds.length === 0) return;
  const existentes = await tx.mediosdepago.count({ where: { id: { in: medioIds } } });
  if (existentes !== new Set(medioIds).size) throw new ErrorDeVenta(400, "Medio de pago inexistente");
}

export async function crearVenta(datos: CrearVentaDatos, usuarioId: number): Promise<number> {
  const ids = datos.lineas.map((l) => l.productoId);
  if (new Set(ids).size !== ids.length) throw new ErrorDeVenta(400, "Hay productos repetidos en la venta");

  return prisma.$transaction(async (tx) => {
    const productos = await tx.productos.findMany({
      where: { id: { in: ids } },
      select: { id: true, nombre: true, precioventa: true, preciocompra: true },
    });
    const porId = new Map(productos.map((p) => [p.id, p]));
    const faltante = ids.find((id) => !porId.has(id));
    if (faltante) throw new ErrorDeVenta(400, `Producto no encontrado [${faltante}]`);

    for (const l of datos.lineas) {
      const error = validarDescuento(l.descuentoCentesimos);
      if (error) throw new ErrorDeVenta(400, error);
    }

    // Precio y costo salen de la base, nunca del navegador.
    const calculo = calcularVenta(
      datos.lineas.map((l) => {
        const p = porId.get(l.productoId)!;
        return { precioLista: p.precioventa, costo: p.preciocompra, cantidad: l.cantidad, descuentoCentesimos: l.descuentoCentesimos };
      })
    );
    const debajo = calculo.lineas.findIndex((l) => l.debajoDelCosto);
    if (debajo >= 0) throw new ErrorDeVenta(400, `${MENSAJE_DEBAJO_COSTO} [${datos.lineas[debajo].productoId}]`);

    const errorPagos = validarPagos(calculo.total, datos.pagos);
    if (errorPagos) throw new ErrorDeVenta(400, errorPagos);
    await validarMedios(tx, datos.pagos.map((p) => p.medioId));

    // Descuento atómico: si dos ventas compiten por la última unidad, la segunda no encuentra stock suficiente.
    for (const l of datos.lineas) {
      const actualizado = await tx.productos.updateMany({
        where: { id: l.productoId, stock: { gte: l.cantidad } },
        data: { stock: { decrement: l.cantidad }, fechamodificacion: new Date() },
      });
      if (actualizado.count === 0) throw new ErrorDeVenta(400, `Stock insuficiente para ${porId.get(l.productoId)!.nombre}`);
    }

    const venta = await tx.ventas.create({
      data: {
        fecha: new Date(),
        total: calculo.total,
        usuarioId,
        solicitaFactura: datos.factura !== undefined,
        facturaEmail: datos.factura?.email ?? null,
        facturaCuitRazon: datos.factura?.cuitRazon || null,
        detalles: {
          create: datos.lineas.map((l, i) => {
            const p = porId.get(l.productoId)!;
            return {
              productocodigo: l.productoId,
              cantidad: l.cantidad,
              preciounitario: p.precioventa,
              costounitario: p.preciocompra,
              descuentoCentesimos: l.descuentoCentesimos,
              subtotal: calculo.lineas[i].subtotal,
            };
          }),
        },
        pagos: { create: datos.pagos.map((p) => ({ medioId: p.medioId, monto: p.monto })) },
      },
      select: { id: true },
    });
    return venta.id;
  });
}

export async function obtenerVenta(id: number): Promise<VentaLectura | null> {
  const venta = await prisma.ventas.findUnique({ where: { id }, select: SELECT_VENTA });
  return venta ? aVentaLectura(venta) : null;
}

export async function listarVentas(): Promise<VentaLectura[]> {
  const ventas = await prisma.ventas.findMany({ select: SELECT_VENTA, orderBy: { fecha: "desc" } });
  return ventas.map(aVentaLectura);
}
```

- [ ] **Step 4: Reescribir `src/pages/api/sales/index.ts`**

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { crearVenta, listarVentas, obtenerVenta, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { crearVentaSchema, primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") return res.status(200).json(await listarVentas());

    const parsed = crearVentaSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    const id = await crearVenta(parsed.data, req.usuario.id);
    return res.status(201).json(await obtenerVenta(id));
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ GET: "ventas.leer", POST: "ventas.crear" }, handler);
```

- [ ] **Step 5: Correr y ver que pasa**

Run: `npm run test:db -- servicio && npx vitest run`
Expected: PASS (5 tests de `crearVenta`); la suite unitaria completa sigue en verde.

- [ ] **Step 6: Commit**

```bash
git add src/lib/ventas/servicio.ts src/lib/ventas/servicio.db.test.ts src/pages/api/sales/index.ts
git commit -m "Crear venta en el servidor: precios de la base, pagos múltiples y stock atómico" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Anular y modificar ventas (servicio + API)

**Files:**
- Modify: `src/lib/ventas/servicio.ts`
- Rewrite: `src/pages/api/sales/[id].ts`
- Create: `src/pages/api/sales/[id]/anular.ts`
- Test: `src/lib/ventas/servicio.db.test.ts` (agregar)

**Interfaces:**
- Consumes: `ErrorDeVenta`, `obtenerVenta`, `validarMedios` (Tarea 6); `validarPagos` (Tarea 2); `ModificarVentaDatos`, `modificarVentaSchema`, `anularVentaSchema` (Tarea 5).
- Produces:
  - `anularVenta(id: number, motivo: string, usuarioId: number): Promise<{ requiereNotaCredito: boolean }>`
  - `modificarVenta(id: number, datos: ModificarVentaDatos, usuarioId: number): Promise<void>`
  - `MENSAJE_PAGOS_FACTURADOS = "Hay pagos ya facturados: desmarcalos en Facturación antes de cambiarlos."`
  - API: `GET /api/sales/[id]` → `VentaLectura`; `PUT /api/sales/[id]` → `VentaLectura`; `POST /api/sales/[id]/anular` → `VentaLectura` (trae `requiereNotaCredito`).

- [ ] **Step 1: Agregar los tests**

Al final de `src/lib/ventas/servicio.db.test.ts`, y agregar `anularVenta, modificarVenta, MENSAJE_PAGOS_FACTURADOS` al import de `./servicio`:

```ts
async function ventaDeA(descuentoCentesimos = 0) {
  return crearVenta(
    { lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 2, descuentoCentesimos }], pagos: [{ medioId: ctx.efectivo, monto: 20000 }] },
    ctx.usuarioId
  );
}

describe("anularVenta", () => {
  it("devuelve el stock, guarda motivo y usuario, y no permite anular dos veces", async () => {
    const id = await ventaDeA();
    expect(await stockDe(`${PREFIJO}-A`)).toBe(3);
    expect(await anularVenta(id, "Error de carga", ctx.usuarioId)).toEqual({ requiereNotaCredito: false });
    expect(await stockDe(`${PREFIJO}-A`)).toBe(5);
    const venta = await obtenerVenta(id);
    expect(venta).toMatchObject({ estado: "ANULADA", motivoAnulacion: "Error de carga", anuladaPor: { id: ctx.usuarioId } });
    await expect(anularVenta(id, "otra vez", ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
    expect(await stockDe(`${PREFIJO}-A`)).toBe(5);
  });

  it("si algún pago estaba facturado marca que requiere nota de crédito", async () => {
    const id = await ventaDeA();
    await prisma.pagosventa.updateMany({ where: { ventaId: id }, data: { facturado: true } });
    expect(await anularVenta(id, "Devolución", ctx.usuarioId)).toEqual({ requiereNotaCredito: true });
    expect((await obtenerVenta(id))?.requiereNotaCredito).toBe(true);
  });

  it("una venta inexistente da 404", async () => {
    await expect(anularVenta(999999999, "x", ctx.usuarioId)).rejects.toMatchObject({ status: 404 });
  });
});

describe("modificarVenta", () => {
  it("cambia el reparto de pagos y los datos de factura, y registra quién", async () => {
    const id = await ventaDeA();
    await modificarVenta(
      id,
      { pagos: [{ medioId: ctx.efectivo, monto: 15000 }, { medioId: ctx.tarjeta, monto: 5000 }], factura: { email: "cliente@mail.com" } },
      ctx.usuarioId
    );
    const venta = await obtenerVenta(id);
    expect(venta?.pagos.map((p) => [p.medio.id, p.monto])).toEqual([[ctx.efectivo, 15000], [ctx.tarjeta, 5000]]);
    expect(venta).toMatchObject({ solicitaFactura: true, facturaEmail: "cliente@mail.com" });
    const fila = await prisma.ventas.findUniqueOrThrow({ where: { id } });
    expect(fila.modificadaPorId).toBe(ctx.usuarioId);
  });

  it("rechaza pagos que no suman el total", async () => {
    const id = await ventaDeA();
    await expect(modificarVenta(id, { pagos: [{ medioId: ctx.efectivo, monto: 100 }] }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
  });

  it("no permite tocar pagos ni factura si hay renglones facturados", async () => {
    const id = await ventaDeA();
    await prisma.pagosventa.updateMany({ where: { ventaId: id }, data: { facturado: true } });
    await expect(modificarVenta(id, { pagos: [{ medioId: ctx.tarjeta, monto: 20000 }] }, ctx.usuarioId)).rejects.toThrow(MENSAJE_PAGOS_FACTURADOS);
    await expect(modificarVenta(id, { factura: null }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });

  it("no permite modificar una venta anulada", async () => {
    const id = await ventaDeA();
    await anularVenta(id, "x", ctx.usuarioId);
    await expect(modificarVenta(id, { factura: null }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npm run test:db -- servicio`
Expected: FAIL (`anularVenta` no exportado).

- [ ] **Step 3: Implementar en `servicio.ts`**

Agregar al import de tipos: `import type { CrearVentaDatos, ModificarVentaDatos } from "@/types/ventasSchemas";`. Agregar al final:

```ts
export const MENSAJE_PAGOS_FACTURADOS = "Hay pagos ya facturados: desmarcalos en Facturación antes de cambiarlos.";

export async function anularVenta(id: number, motivo: string, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    // updateMany con estado ACTIVA: dos anulaciones simultáneas no devuelven el stock dos veces.
    const anulada = await tx.ventas.updateMany({
      where: { id, estado: "ACTIVA" },
      data: { estado: "ANULADA", anuladaEn: new Date(), anuladaPorId: usuarioId, motivoAnulacion: motivo },
    });
    if (anulada.count === 0) {
      const existe = await tx.ventas.findUnique({ where: { id }, select: { id: true } });
      throw existe ? new ErrorDeVenta(409, "La venta ya está anulada") : new ErrorDeVenta(404, "Venta no encontrada");
    }
    const detalles = await tx.detalledeventas.findMany({ where: { ventacodigo: id } });
    for (const d of detalles) {
      await tx.productos.update({
        where: { id: d.productocodigo },
        data: { stock: { increment: d.cantidad }, fechamodificacion: new Date() },
      });
    }
    const requiereNotaCredito = (await tx.pagosventa.count({ where: { ventaId: id, facturado: true } })) > 0;
    if (requiereNotaCredito) await tx.ventas.update({ where: { id }, data: { requiereNotaCredito: true } });
    return { requiereNotaCredito };
  });
}

export async function modificarVenta(id: number, datos: ModificarVentaDatos, usuarioId: number) {
  await prisma.$transaction(async (tx) => {
    const venta = await tx.ventas.findUnique({ where: { id }, include: { pagos: true } });
    if (!venta) throw new ErrorDeVenta(404, "Venta no encontrada");
    if (venta.estado === "ANULADA") throw new ErrorDeVenta(409, "No se puede modificar una venta anulada");
    if (venta.pagos.some((p) => p.facturado)) throw new ErrorDeVenta(409, MENSAJE_PAGOS_FACTURADOS);

    if (datos.pagos) {
      const error = validarPagos(venta.total, datos.pagos);
      if (error) throw new ErrorDeVenta(400, error);
      await validarMedios(tx, datos.pagos.map((p) => p.medioId));
      // Solo se borran renglones sin facturar; si alguien facturó en el medio, la cuenta no coincide y se aborta.
      const borrados = await tx.pagosventa.deleteMany({ where: { ventaId: id, facturado: false } });
      if (borrados.count !== venta.pagos.length) throw new ErrorDeVenta(409, MENSAJE_PAGOS_FACTURADOS);
      await tx.pagosventa.createMany({ data: datos.pagos.map((p) => ({ ventaId: id, medioId: p.medioId, monto: p.monto })) });
    }

    await tx.ventas.update({
      where: { id },
      data: {
        modificadaEn: new Date(),
        modificadaPorId: usuarioId,
        ...(datos.factura === undefined
          ? {}
          : datos.factura === null
            ? { solicitaFactura: false, facturaEmail: null, facturaCuitRazon: null }
            : { solicitaFactura: true, facturaEmail: datos.factura.email, facturaCuitRazon: datos.factura.cuitRazon || null }),
      },
    });
  });
}
```

- [ ] **Step 4: Reescribir `src/pages/api/sales/[id].ts`**

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { modificarVenta, obtenerVenta, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { modificarVentaSchema, primerError } from "@/types/ventasSchemas";

export function idDeVenta(req: ReqConUsuario): number | null {
  const id = Number(req.query.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeVenta(req);
  if (id === null) return res.status(400).json({ error: "El ID de la venta no es válido" });
  try {
    if (req.method === "PUT") {
      const parsed = modificarVentaSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
      await modificarVenta(id, parsed.data, req.usuario.id);
    }
    const venta = await obtenerVenta(id);
    if (!venta) return res.status(404).json({ error: "Venta no encontrada" });
    return res.status(200).json(venta);
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ GET: "ventas.leer", PUT: "ventas.modificar" }, handler);
```

- [ ] **Step 5: Crear `src/pages/api/sales/[id]/anular.ts`**

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { anularVenta, obtenerVenta, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { anularVentaSchema, primerError } from "@/types/ventasSchemas";
import { idDeVenta } from "../[id]";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeVenta(req);
  if (id === null) return res.status(400).json({ error: "El ID de la venta no es válido" });
  const parsed = anularVentaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    await anularVenta(id, parsed.data.motivo, req.usuario.id);
    return res.status(200).json(await obtenerVenta(id));
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ POST: "ventas.anular" }, handler);
```

- [ ] **Step 6: Correr y ver que pasa**

Run: `npm run test:db -- servicio && npx tsc --noEmit -p . 2>&1 | grep "src/pages/api\|src/lib"`
Expected: PASS (12 tests); sin errores de tipos en `src/pages/api` ni `src/lib`.

- [ ] **Step 7: Commit**

```bash
git add src/lib/ventas/servicio.ts src/lib/ventas/servicio.db.test.ts "src/pages/api/sales/[id].ts" "src/pages/api/sales/[id]/anular.ts"
git commit -m "Anular venta (devuelve stock, nota de crédito) y modificar pagos o datos de factura" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Facturación (servicio + API) y borrado de medios en uso

**Files:**
- Modify: `src/lib/ventas/servicio.ts`
- Create: `src/pages/api/facturacion/index.ts`
- Modify: `src/pages/api/paymentmethods/[id].ts`
- Test: `src/lib/ventas/servicio.db.test.ts` (agregar)

**Interfaces:**
- Consumes: `agruparPorDiaYMedio`, `GrupoFacturacion`, `PagoParaAgrupar` (Tarea 3); `facturarSchema` (Tarea 5).
- Produces:
  - `interface DatosFacturacion { grupos: GrupoFacturacion[]; solicitadas: VentaLectura[]; facturados: GrupoFacturacion[] }` (exportada desde `servicio.ts`)
  - `listarFacturacion(ahora?: Date): Promise<DatosFacturacion>`
  - `marcarFacturado(pagoIds: number[], facturado: boolean, usuarioId: number): Promise<number>` (renglones actualizados)
  - API: `GET /api/facturacion` → `DatosFacturacion`; `POST /api/facturacion` `{ pagoIds, facturado }` → `{ actualizados: number }`.

- [ ] **Step 1: Agregar los tests**

Agregar `listarFacturacion, marcarFacturado` al import de `./servicio`, `import type { NextApiRequest, NextApiResponse } from "next";`, `import { firmarSesion, secretoSesion } from "@/lib/auth/sesion";` y `import borrarMedio from "@/pages/api/paymentmethods/[id]";`. Al final del archivo:

```ts
describe("facturación", () => {
  it("lista pendientes por grupo, excluye anuladas y manda las que piden factura a su lista", async () => {
    const comun = await ventaDeA();
    const anulada = await ventaDeA();
    await anularVenta(anulada, "x", ctx.usuarioId);
    const conFactura = await crearVenta(
      {
        lineas: [{ productoId: `${PREFIJO}-B`, cantidad: 1, descuentoCentesimos: 0 }],
        pagos: [{ medioId: ctx.tarjeta, monto: 1000 }],
        factura: { email: "a@b.com" },
      },
      ctx.usuarioId
    );
    const datos = await listarFacturacion();
    const ventasEnGrupos = datos.grupos.flatMap((g) => g.ventaIds);
    expect(ventasEnGrupos).toContain(comun);
    expect(ventasEnGrupos).not.toContain(anulada);
    expect(ventasEnGrupos).not.toContain(conFactura);
    expect(datos.solicitadas.map((v) => v.id)).toContain(conFactura);
  });

  it("marcar y desmarcar cambia solo esos renglones", async () => {
    const a = await ventaDeA();
    const b = await ventaDeA();
    const pagoA = await prisma.pagosventa.findFirstOrThrow({ where: { ventaId: a } });
    expect(await marcarFacturado([pagoA.id], true, ctx.usuarioId)).toBe(1);
    expect((await obtenerVenta(a))?.estadoFacturacion).toBe("FACTURADA");
    expect((await obtenerVenta(b))?.estadoFacturacion).toBe("PENDIENTE");
    const marcado = await prisma.pagosventa.findUniqueOrThrow({ where: { id: pagoA.id } });
    expect(marcado.facturadoPorId).toBe(ctx.usuarioId);
    expect((await listarFacturacion()).facturados.flatMap((g) => g.pagoIds)).toContain(pagoA.id);

    expect(await marcarFacturado([pagoA.id], false, ctx.usuarioId)).toBe(1);
    expect((await obtenerVenta(a))?.estadoFacturacion).toBe("PENDIENTE");
  });

  it("no marca como facturados pagos de ventas anuladas", async () => {
    const id = await ventaDeA();
    await anularVenta(id, "x", ctx.usuarioId);
    const pago = await prisma.pagosventa.findFirstOrThrow({ where: { ventaId: id } });
    expect(await marcarFacturado([pago.id], true, ctx.usuarioId)).toBe(0);
  });
});

describe("borrar un medio de pago", () => {
  it("si tiene ventas responde 409 con un mensaje claro", async () => {
    await ventaDeA();
    const u = await prisma.usuarios.findFirstOrThrow({ where: { rol: "DUENO", activo: true } });
    const token = await firmarSesion({ id: u.id, rol: u.rol, version: u.sesionVersion }, secretoSesion());
    const res = {
      statusCode: 200,
      body: undefined as unknown,
      status(c: number) { res.statusCode = c; return res; },
      json(b: unknown) { res.body = b; return res; },
      setHeader() { return res; },
    };
    const req = { method: "DELETE", query: { id: String(ctx.efectivo) }, cookies: { gema_sesion: token } } as unknown as NextApiRequest;
    await borrarMedio(req, res as unknown as NextApiResponse);
    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({ error: "Ese medio de pago tiene ventas registradas" });
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npm run test:db -- servicio`
Expected: FAIL (`listarFacturacion` no exportado).

- [ ] **Step 3: Implementar en `servicio.ts`**

Agregar al principio: `import { agruparPorDiaYMedio, type GrupoFacturacion } from "./facturacion";`. Agregar al final:

```ts
export interface DatosFacturacion {
  grupos: GrupoFacturacion[];
  solicitadas: VentaLectura[];
  facturados: GrupoFacturacion[];
}

const INCLUIR_PARA_AGRUPAR = { medio: { select: { nombre: true } }, venta: { select: { fecha: true } } } as const;

function paraAgrupar(p: { id: number; ventaId: number; medioId: number; monto: number; medio: { nombre: string }; venta: { fecha: Date } }) {
  return { pagoId: p.id, ventaId: p.ventaId, fecha: p.venta.fecha, medioId: p.medioId, medioNombre: p.medio.nombre, monto: p.monto };
}

export async function listarFacturacion(ahora = new Date()): Promise<DatosFacturacion> {
  const pendientes = await prisma.pagosventa.findMany({
    where: { facturado: false, venta: { estado: "ACTIVA", solicitaFactura: false } },
    include: INCLUIR_PARA_AGRUPAR,
  });
  const solicitadas = await prisma.ventas.findMany({
    where: { estado: "ACTIVA", solicitaFactura: true, pagos: { some: { facturado: false } } },
    select: SELECT_VENTA,
    orderBy: { fecha: "asc" },
  });
  const desde = new Date(ahora.getTime() - 30 * 24 * 60 * 60 * 1000);
  const facturados = await prisma.pagosventa.findMany({
    where: { facturado: true, facturadoEn: { gte: desde } },
    include: INCLUIR_PARA_AGRUPAR,
  });
  return {
    grupos: agruparPorDiaYMedio(pendientes.map(paraAgrupar)),
    solicitadas: solicitadas.map(aVentaLectura),
    facturados: agruparPorDiaYMedio(facturados.map(paraAgrupar)),
  };
}

export async function marcarFacturado(pagoIds: number[], facturado: boolean, usuarioId: number): Promise<number> {
  const resultado = await prisma.pagosventa.updateMany({
    where: { id: { in: pagoIds }, ...(facturado ? { venta: { estado: "ACTIVA" } } : {}) },
    data: facturado
      ? { facturado: true, facturadoEn: new Date(), facturadoPorId: usuarioId }
      : { facturado: false, facturadoEn: null, facturadoPorId: null },
  });
  return resultado.count;
}
```

- [ ] **Step 4: Crear `src/pages/api/facturacion/index.ts`**

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { listarFacturacion, marcarFacturado, responderErrorDeVenta } from "@/lib/ventas/servicio";
import { facturarSchema, primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") return res.status(200).json(await listarFacturacion());
    const parsed = facturarSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    const actualizados = await marcarFacturado(parsed.data.pagoIds, parsed.data.facturado, req.usuario.id);
    return res.status(200).json({ actualizados });
  } catch (error) {
    return responderErrorDeVenta(res, error);
  }
}

export default conPermiso({ GET: "ventas.facturar", POST: "ventas.facturar" }, handler);
```

- [ ] **Step 5: Mensaje claro al borrar un medio en uso**

Leer `src/pages/api/paymentmethods/[id].ts`. En su `catch`, antes de `return responderErrorInterno(res, error);`, agregar:

```ts
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return res.status(409).json({ error: "Ese medio de pago tiene ventas registradas" });
    }
```

y el import `import { Prisma } from "@prisma/client";`. Si el handler de `DELETE` no está envuelto en `try`, envolverlo para que el error llegue a ese `catch`.

- [ ] **Step 6: Correr y ver que pasa**

Run: `npm run test:db`
Expected: PASS en todos los archivos (`login`, `usuarios`, `servicio`).

- [ ] **Step 7: Commit**

```bash
git add src/lib/ventas/servicio.ts src/lib/ventas/servicio.db.test.ts src/pages/api/facturacion/index.ts "src/pages/api/paymentmethods/[id].ts"
git commit -m "Facturación por renglón de pago: grupos, solicitadas, marcar y desmarcar" -m "Borrar un medio de pago con ventas responde 409 con mensaje claro." -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Carrito y resumen (lógica pura del cliente)

**Files:**
- Create: `src/lib/ventas/carrito.ts`
- Create: `src/lib/ventas/resumen.ts`
- Test: `src/lib/ventas/carrito.test.ts`
- Test: `src/lib/ventas/resumen.test.ts`
- Modify: `src/types/CommonTypes.ts`

**Interfaces:**
- Consumes: `calcularLinea`, `LineaCalculada` (Tarea 2); `VentaLectura`, `DetalleVentaLectura` (Tarea 5).
- Produces:
  - `CommonTypes.ts`: `SalesTypes` = `VentaLectura`, `SaleDetailTypes` = `DetalleVentaLectura` (re-export); se eliminan `ProductSaleDetailsTypes` y `SaleProductDetailsTypes`.
  - `carrito.ts`:
    - `interface LineaCarrito { productoId: string; cantidad: number; descuentoCentesimos: number }`
    - `interface PagoCarrito { medioId: number | null; monto: number }`
    - `type FilaCarrito = LineaCarrito & LineaCalculada & { nombre: string; precioLista: number }`
    - `ESPERA_ESCANER_MS = 150`, `LARGO_MINIMO_AVISO = 6`
    - `buscarPorCodigo<T extends { id: string }>(productos: T[], texto: string): T | undefined`
    - `agregarAlCarrito(lineas, producto: { id: string; nombre: string; stock: number }): { lineas: LineaCarrito[]; error?: string }`
    - `cambiarCantidad(lineas, productoId, cantidad): LineaCarrito[]` (0 quita)
    - `cambiarDescuento(lineas, productoId, descuentoCentesimos): LineaCarrito[]`
    - `calcularCarrito(lineas, productos: { id; nombre; precioventa; preciocompra }[]): { filas: FilaCarrito[]; total: number; hayDebajoDelCosto: boolean }`
    - `restante(total, pagos: PagoCarrito[]): number`
    - `emailValido(texto: string): boolean`
    - `interface DatosFacturaForm { solicita: boolean; email: string; cuitRazon: string }`, `FACTURA_VACIA: DatosFacturaForm`
  - `resumen.ts`:
    - `ventasActivas(ventas: VentaLectura[]): VentaLectura[]`
    - `resumenDelDia(ventas, medios: { id: string | number; nombre: string }[], hoy?: Date): { total: number; porMedio: { id: number; nombre: string; total: number }[] }`
    - `claveMes(fecha: Date): string`
    - `totalesPorMesYMedio(ventas): { porMes: Record<string, number>; porMesYMedio: Record<string, Record<number, number>> }`

- [ ] **Step 1: Escribir los tests**

`src/lib/ventas/carrito.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { agregarAlCarrito, buscarPorCodigo, calcularCarrito, cambiarCantidad, cambiarDescuento, emailValido, restante } from "./carrito";

const productos = [
  { id: "070330423473", nombre: "Lápiz", precioventa: 800, preciocompra: 400, stock: 2 },
  { id: "1001", nombre: "Copia", precioventa: 100, preciocompra: 10, stock: 99 },
  { id: "10010102", nombre: "Copia color", precioventa: 400, preciocompra: 100, stock: 99 },
];

describe("buscarPorCodigo", () => {
  it("coincide exacto tras quitar espacios de los extremos", () => {
    expect(buscarPorCodigo(productos, "  070330423473 ")?.nombre).toBe("Lápiz");
  });
  it("los ceros a la izquierda cuentan y un prefijo no alcanza", () => {
    expect(buscarPorCodigo(productos, "70330423473")).toBeUndefined();
    expect(buscarPorCodigo(productos, "1001")?.nombre).toBe("Copia");
    expect(buscarPorCodigo(productos, "100101")).toBeUndefined();
    expect(buscarPorCodigo(productos, "")).toBeUndefined();
  });
});

describe("agregarAlCarrito", () => {
  it("agrega con cantidad 1 y si ya estaba suma 1 en la misma fila", () => {
    let r = agregarAlCarrito([], productos[1]);
    r = agregarAlCarrito(r.lineas, productos[1]);
    r = agregarAlCarrito(r.lineas, productos[1]);
    expect(r.lineas).toEqual([{ productoId: "1001", cantidad: 3, descuentoCentesimos: 0 }]);
  });
  it("no pasa del stock", () => {
    let r = agregarAlCarrito([], productos[0]);
    r = agregarAlCarrito(r.lineas, productos[0]);
    const tercero = agregarAlCarrito(r.lineas, productos[0]);
    expect(tercero.error).toBe("No hay más stock de Lápiz");
    expect(tercero.lineas).toEqual(r.lineas);
    expect(agregarAlCarrito([], { ...productos[0], stock: 0 }).error).toBe("Sin stock de Lápiz");
  });
});

describe("cantidades y descuentos", () => {
  const lineas = [{ productoId: "1001", cantidad: 2, descuentoCentesimos: 0 }];
  it("cambia la cantidad y 0 quita la línea", () => {
    expect(cambiarCantidad(lineas, "1001", 5)[0].cantidad).toBe(5);
    expect(cambiarCantidad(lineas, "1001", 0)).toEqual([]);
  });
  it("cambia el descuento", () => {
    expect(cambiarDescuento(lineas, "1001", 1500)[0].descuentoCentesimos).toBe(1500);
  });
});

describe("calcularCarrito", () => {
  it("arma filas con nombre, precio y cálculo, y suma el total", () => {
    const r = calcularCarrito(
      [
        { productoId: "070330423473", cantidad: 1, descuentoCentesimos: 1000 },
        { productoId: "1001", cantidad: 3, descuentoCentesimos: 0 },
      ],
      productos
    );
    expect(r.filas[0]).toMatchObject({ nombre: "Lápiz", precioLista: 800, subtotal: 720, descontado: 80 });
    expect(r.total).toBe(1020);
    expect(r.hayDebajoDelCosto).toBe(false);
  });
  it("marca debajo del costo", () => {
    expect(calcularCarrito([{ productoId: "070330423473", cantidad: 1, descuentoCentesimos: 6000 }], productos).hayDebajoDelCosto).toBe(true);
  });
});

describe("restante y email", () => {
  it("calcula lo que falta cubrir", () => {
    expect(restante(1000, [{ medioId: 1, monto: 600 }, { medioId: null, monto: 100 }])).toBe(300);
  });
  it("valida emails simples", () => {
    expect(emailValido("a@b.com")).toBe(true);
    expect(emailValido("a@b")).toBe(false);
    expect(emailValido("")).toBe(false);
  });
});
```

`src/lib/ventas/resumen.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { VentaLectura } from "@/types/ventas";
import { claveMes, resumenDelDia, totalesPorMesYMedio } from "./resumen";

const venta = (v: Partial<VentaLectura>): VentaLectura => ({
  id: 1,
  fecha: "2026-10-11T15:00:00.000Z",
  total: 1000,
  estado: "ACTIVA",
  anuladaEn: null,
  motivoAnulacion: null,
  anuladaPor: null,
  requiereNotaCredito: false,
  solicitaFactura: false,
  facturaEmail: null,
  facturaCuitRazon: null,
  usuario: null,
  estadoFacturacion: "PENDIENTE",
  detalles: [],
  pagos: [{ id: 1, monto: 1000, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } }],
  ...v,
});

const medios = [
  { id: "1", nombre: "EFECTIVO" },
  { id: "2", nombre: "POSNET" },
];

describe("resumenDelDia", () => {
  it("suma el día por medio usando los renglones de pago y excluye anuladas", () => {
    const hoy = new Date("2026-10-11T18:00:00.000Z");
    const r = resumenDelDia(
      [
        venta({ id: 1 }),
        venta({
          id: 2,
          total: 10000,
          pagos: [
            { id: 2, monto: 6000, facturado: false, medio: { id: 1, nombre: "EFECTIVO" } },
            { id: 3, monto: 4000, facturado: false, medio: { id: 2, nombre: "POSNET" } },
          ],
        }),
        venta({ id: 3, estado: "ANULADA", total: 500 }),
        venta({ id: 4, fecha: "2026-10-01T15:00:00.000Z" }),
      ],
      medios,
      hoy
    );
    expect(r.total).toBe(11000);
    expect(r.porMedio).toEqual([
      { id: 1, nombre: "EFECTIVO", total: 7000 },
      { id: 2, nombre: "POSNET", total: 4000 },
    ]);
  });
});

describe("totalesPorMesYMedio", () => {
  it("agrupa por mes y medio sin anuladas", () => {
    const r = totalesPorMesYMedio([venta({ id: 1 }), venta({ id: 2, estado: "ANULADA" })]);
    const clave = claveMes(new Date("2026-10-11T15:00:00.000Z"));
    expect(r.porMes[clave]).toBe(1000);
    expect(r.porMesYMedio[clave][1]).toBe(1000);
  });
});
```

- [ ] **Step 2: Correr y ver que falla**

Run: `npx vitest run src/lib/ventas/carrito.test.ts src/lib/ventas/resumen.test.ts`
Expected: FAIL (imports no resueltos).

- [ ] **Step 3: Implementar**

`src/lib/ventas/carrito.ts`:

```ts
// Estado puro del formulario de venta. El hook useCarritoVenta lo envuelve con React.
import { calcularLinea, type LineaCalculada } from "./calculos";

export interface LineaCarrito {
  productoId: string;
  cantidad: number;
  descuentoCentesimos: number;
}

export interface PagoCarrito {
  medioId: number | null;
  monto: number;
}

export type FilaCarrito = LineaCarrito & LineaCalculada & { nombre: string; precioLista: number };

// El lector manda el código entero y Enter; al tipear a mano se espera este tiempo sin teclas.
export const ESPERA_ESCANER_MS = 150;
// Por debajo de este largo no se avisa "no encontrado" mientras se tipea (sí al apretar Enter).
export const LARGO_MINIMO_AVISO = 6;

export function buscarPorCodigo<T extends { id: string }>(productos: T[], texto: string): T | undefined {
  const codigo = texto.trim();
  if (!codigo) return undefined;
  return productos.find((p) => p.id === codigo);
}

export function agregarAlCarrito(
  lineas: LineaCarrito[],
  producto: { id: string; nombre: string; stock: number }
): { lineas: LineaCarrito[]; error?: string } {
  const existente = lineas.find((l) => l.productoId === producto.id);
  if (!existente) {
    if (producto.stock <= 0) return { lineas, error: `Sin stock de ${producto.nombre}` };
    return { lineas: [...lineas, { productoId: producto.id, cantidad: 1, descuentoCentesimos: 0 }] };
  }
  if (existente.cantidad >= producto.stock) return { lineas, error: `No hay más stock de ${producto.nombre}` };
  return { lineas: lineas.map((l) => (l === existente ? { ...l, cantidad: l.cantidad + 1 } : l)) };
}

export function cambiarCantidad(lineas: LineaCarrito[], productoId: string, cantidad: number): LineaCarrito[] {
  if (cantidad <= 0) return lineas.filter((l) => l.productoId !== productoId);
  return lineas.map((l) => (l.productoId === productoId ? { ...l, cantidad } : l));
}

export function cambiarDescuento(lineas: LineaCarrito[], productoId: string, descuentoCentesimos: number): LineaCarrito[] {
  return lineas.map((l) => (l.productoId === productoId ? { ...l, descuentoCentesimos } : l));
}

export function calcularCarrito(
  lineas: LineaCarrito[],
  productos: { id: string; nombre: string; precioventa: number; preciocompra: number }[]
) {
  const filas: FilaCarrito[] = [];
  for (const l of lineas) {
    const p = productos.find((x) => x.id === l.productoId);
    if (!p) continue;
    const calculo = calcularLinea({ precioLista: p.precioventa, costo: p.preciocompra, cantidad: l.cantidad, descuentoCentesimos: l.descuentoCentesimos });
    filas.push({ ...l, ...calculo, nombre: p.nombre, precioLista: p.precioventa });
  }
  return {
    filas,
    total: filas.reduce((s, f) => s + f.subtotal, 0),
    hayDebajoDelCosto: filas.some((f) => f.debajoDelCosto),
  };
}

export function restante(total: number, pagos: PagoCarrito[]): number {
  return total - pagos.reduce((s, p) => s + p.monto, 0);
}

export function emailValido(texto: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto.trim());
}

export interface DatosFacturaForm {
  solicita: boolean;
  email: string;
  cuitRazon: string;
}

export const FACTURA_VACIA: DatosFacturaForm = { solicita: false, email: "", cuitRazon: "" };
```

`src/lib/ventas/resumen.ts`:

```ts
// Totales para el panel "Resumen" de Ventas. Las ventas anuladas nunca suman.
import type { VentaLectura } from "@/types/ventas";

export function ventasActivas(ventas: VentaLectura[]): VentaLectura[] {
  return ventas.filter((v) => v.estado === "ACTIVA");
}

const mismoDia = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function resumenDelDia(
  ventas: VentaLectura[],
  medios: { id: string | number; nombre: string }[],
  hoy = new Date()
) {
  const delDia = ventasActivas(ventas).filter((v) => mismoDia(new Date(v.fecha), hoy));
  const porMedio = new Map<number, number>();
  delDia.forEach((v) => v.pagos.forEach((p) => porMedio.set(p.medio.id, (porMedio.get(p.medio.id) ?? 0) + p.monto)));
  return {
    total: delDia.reduce((s, v) => s + v.total, 0),
    porMedio: medios
      .filter((m) => porMedio.has(Number(m.id)))
      .map((m) => ({ id: Number(m.id), nombre: m.nombre, total: porMedio.get(Number(m.id)) ?? 0 })),
  };
}

export const claveMes = (fecha: Date) => `${fecha.getFullYear()}-${fecha.getMonth()}`;

export function totalesPorMesYMedio(ventas: VentaLectura[]) {
  const porMes: Record<string, number> = {};
  const porMesYMedio: Record<string, Record<number, number>> = {};
  ventasActivas(ventas).forEach((v) => {
    const clave = claveMes(new Date(v.fecha));
    porMes[clave] = (porMes[clave] ?? 0) + v.total;
    porMesYMedio[clave] = porMesYMedio[clave] ?? {};
    v.pagos.forEach((p) => {
      porMesYMedio[clave][p.medio.id] = (porMesYMedio[clave][p.medio.id] ?? 0) + p.monto;
    });
  });
  return { porMes, porMesYMedio };
}
```

En `src/types/CommonTypes.ts`, reemplazar las interfaces `ProductSaleDetailsTypes`, `SaleProductDetailsTypes`, `SalesTypes` y `SaleDetailTypes` (líneas 42–79 actuales) por:

```ts
export type { VentaLectura as SalesTypes, DetalleVentaLectura as SaleDetailTypes } from "./ventas";
```

(`UsuarioRefTypes` se mantiene.)

- [ ] **Step 4: Correr y ver que pasa**

Run: `npx vitest run src/lib/ventas`
Expected: PASS.

Desde este commit, `npx tsc --noEmit -p .` muestra errores en `salesSlice`, `SalesContext`, `useSalesPage`, `src/app/ventas/page.tsx` y `src/components/sales/**` por el cambio de `SalesTypes`. Es esperado: se resuelven en las Tareas 10–13 y `next build` no se bloquea por tipos (`ignoreBuildErrors`). Se commitea igual.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ventas/carrito.ts src/lib/ventas/carrito.test.ts src/lib/ventas/resumen.ts src/lib/ventas/resumen.test.ts src/types/CommonTypes.ts
git commit -m "Carrito y resumen de ventas: lógica pura del formulario y de los totales" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Estado de ventas en Redux y datos de la página

**Files:**
- Modify: `src/redux/slices/salesSlice.ts`
- Modify: `src/app/ventas/SalesContext.tsx`
- Rewrite: `src/hooks/pages/useSalesPage.ts`

**Interfaces:**
- Consumes: `CrearVentaDatos`, `ModificarVentaDatos` (Tarea 5); `resumenDelDia`, `totalesPorMesYMedio`, `claveMes`, `ventasActivas` (Tarea 9).
- Produces:
  - Thunks: `addSale(datos: CrearVentaDatos)` → `SalesTypes`; `anularVenta({ id, motivo })` → `SalesTypes`; `modificarVenta({ id, datos: ModificarVentaDatos })` → `SalesTypes`. Todos con `rejectValue: string` y toast del mensaje del servidor. Se elimina `deleteSale`.
  - `useSalesPage()` → `{ loading, paymentMethods, products, sales, statusSales, resumenAbierto, setResumenAbierto, resumenHoy, barChartData, barChartSeries, barChartMonthTotals, monthsToShow, setMonthsToShow }`.

- [ ] **Step 1: Thunks de ventas**

En `src/redux/slices/salesSlice.ts`:

Reemplazar los imports de tipos por:

```ts
import { PaymentMethodsTypes, SalesTypes } from "@/types/CommonTypes";
import type { CrearVentaDatos, ModificarVentaDatos } from "@/types/ventasSchemas";
```

Reemplazar los thunks `addSale` y `deleteSale` por:

```ts
const mensajeDeError = (e: unknown, porDefecto: string): string =>
  axios.isAxiosError(e) && typeof e.response?.data?.error === "string" ? e.response.data.error : porDefecto;

export const addSale = createAsyncThunk<SalesTypes, CrearVentaDatos, { rejectValue: string }>(
  "sales/addSale",
  async (datos, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/sales`, datos);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo registrar la venta");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const anularVenta = createAsyncThunk<SalesTypes, { id: number; motivo: string }, { rejectValue: string }>(
  "sales/anularVenta",
  async ({ id, motivo }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/sales/${id}/anular`, { motivo });
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo anular la venta");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const modificarVenta = createAsyncThunk<SalesTypes, { id: number; datos: ModificarVentaDatos }, { rejectValue: string }>(
  "sales/modificarVenta",
  async ({ id, datos }, { rejectWithValue }) => {
    try {
      const res = await axios.put(`${localURL}/api/sales/${id}`, datos);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo modificar la venta");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);
```

En `extraReducers`, reemplazar los bloques `// addSale` y `// deleteSale` por:

```ts
    // addSale: la venta nueva va primero (la lista está ordenada por fecha descendente)
    builder.addCase(addSale.fulfilled, (state, { payload }) => {
      state.sales.unshift(payload);
    });
    // anularVenta / modificarVenta: se reemplaza la venta por la versión del servidor
    const reemplazar = (state: salesSliceTypes, venta: SalesTypes) => {
      state.sales = state.sales.map((s) => (s.id === venta.id ? venta : s));
    };
    builder.addCase(anularVenta.fulfilled, (state, { payload }) => reemplazar(state, payload));
    builder.addCase(modificarVenta.fulfilled, (state, { payload }) => reemplazar(state, payload));
```

En `getSales.fulfilled`, quitar la línea `toast.success("Ventas obtenidas con exito");` (aparecía en cada recarga).

- [ ] **Step 2: `SalesContext.tsx` con subtotales, pagos y sin anuladas**

En `src/app/ventas/SalesContext.tsx`:

- Agregar `import { ventasActivas } from "@/lib/ventas/resumen";`.
- Después de `const { paymentMethods, sales } = useAppSelector((state) => state.ventas);` agregar `const activas = useMemo(() => ventasActivas(sales), [sales]);` y reemplazar **todas** las lecturas de `sales` dentro de las tres funciones `processData*` por `activas`.
- En `processDataByPaymentMethod`, reemplazar el cálculo de `totalByMethod` por:

```ts
      const totalByMethod = activas.reduce(
        (acc, sale) => acc + sale.pagos.filter((p) => p.medio.id === Number(method.id)).reduce((s, p) => s + p.monto, 0),
        0
      );
```

  y borrar la variable `salesByMethod`.
- En `processDataByProductCategory` y `processDataByProducts`, reemplazar `detail.cantidad * detail.preciounitario` por `detail.subtotal` (dos lugares).
- En el `useEffect` final, cambiar la dependencia `sales` por `activas`.

- [ ] **Step 3: Reescribir `src/hooks/pages/useSalesPage.ts`**

```ts
import { useEffect, useMemo, useState } from "react";
import { getPaymentMethods, getSales } from "@/redux/slices/salesSlice";
import { getCategories, getProducts } from "@/redux/slices/productsSlice";
import { claveMes, resumenDelDia, totalesPorMesYMedio } from "@/lib/ventas/resumen";
import { formatearPesos } from "@/lib/ventas/calculos";
import { status } from "@/utils/Utils";
import { useAppDispatch, useAppSelector } from "../reduxHooks";

/**
 * Datos de la página de ventas: carga inicial, resumen del día y gráfico por medio de pago.
 * El formulario de venta tiene su propio estado (useCarritoVenta).
 */
export const useSalesPage = () => {
  const dispatch = useAppDispatch();
  const [monthsToShow, setMonthsToShow] = useState(3);
  // El resumen arranca siempre cerrado: la pantalla está junto al mostrador.
  const [resumenAbierto, setResumenAbierto] = useState(false);
  const [cargado, setCargado] = useState(false);

  const { products, statusProducts } = useAppSelector((state) => state.productos);
  const { paymentMethods, sales, statusSales, statusPaymentMethods } = useAppSelector((state) => state.ventas);

  useEffect(() => {
    dispatch(getPaymentMethods());
    dispatch(getCategories());
    dispatch(getProducts());
    dispatch(getSales());
  }, [dispatch]);

  // El spinner de página solo se muestra en la carga inicial; las recargas posteriores
  // (por ejemplo, stock después de vender) no desmontan los diálogos abiertos.
  useEffect(() => {
    const terminado = (s: string) => s === status.succeded || s === status.failed;
    if (!cargado && terminado(statusSales) && terminado(statusProducts) && terminado(statusPaymentMethods)) setCargado(true);
  }, [cargado, statusSales, statusProducts, statusPaymentMethods]);

  const resumenHoy = useMemo(() => resumenDelDia(sales, paymentMethods), [sales, paymentMethods]);

  const { barChartData, barChartSeries, barChartMonthTotals } = useMemo(() => {
    const hoy = new Date();
    const meses = Array.from({ length: monthsToShow }, (_, i) => {
      const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - (monthsToShow - 1 - i), 1);
      return { key: claveMes(fecha), label: fecha.toLocaleString("es-ES", { month: "long", year: "numeric" }) };
    });
    const { porMes, porMesYMedio } = totalesPorMesYMedio(sales);

    const data = meses.map(({ key, label }) => ({
      month: label,
      ...paymentMethods.reduce<Record<string, unknown>>((fila, medio) => {
        fila[`pm_${medio.id}`] = porMesYMedio[key]?.[Number(medio.id)] ?? 0;
        return fila;
      }, {}),
    }));
    const series = paymentMethods.map((medio) => ({
      dataKey: `pm_${medio.id}`,
      label: medio.nombre,
      stack: "payments",
      valueFormatter: (value: number | string | null) => (typeof value === "number" ? formatearPesos(value) : ""),
    }));
    const totales = meses.reduce<Record<string, number>>((acc, { key, label }) => {
      acc[label] = porMes[key] ?? 0;
      return acc;
    }, {});
    return { barChartData: data, barChartSeries: series, barChartMonthTotals: totales };
  }, [sales, paymentMethods, monthsToShow]);

  return {
    loading: !cargado,
    paymentMethods,
    products,
    sales,
    statusSales,
    resumenAbierto,
    setResumenAbierto,
    resumenHoy,
    barChartData,
    barChartSeries,
    barChartMonthTotals,
    monthsToShow,
    setMonthsToShow,
  };
};
```

- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "products/\|productsSlice\|validator.ts"`
Expected: quedan errores solo en `src/app/ventas/page.tsx` y en `src/components/sales/**` (se reescriben en las Tareas 11–13). Ninguno en `salesSlice.ts`, `SalesContext.tsx` ni `useSalesPage.ts`.

- [ ] **Step 5: Commit**

```bash
git add src/redux/slices/salesSlice.ts src/app/ventas/SalesContext.tsx src/hooks/pages/useSalesPage.ts
git commit -m "Estado de ventas: thunks de crear, anular y modificar; totales desde los pagos y sin anuladas" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Formulario de venta (escáner, descuentos, pagos, factura, modal)

**Files:**
- Create: `src/hooks/useCarritoVenta.ts`
- Create: `src/components/sales/salesDialogs/CampoCodigo.tsx`
- Create: `src/components/sales/salesDialogs/BuscadorPorNombre.tsx`
- Create: `src/components/sales/salesDialogs/LineaVenta.tsx`
- Create: `src/components/sales/salesDialogs/SeccionPagos.tsx`
- Create: `src/components/sales/salesDialogs/SeccionFactura.tsx`
- Create: `src/components/sales/salesDialogs/FormularioVenta.tsx`
- Create: `src/components/sales/salesDialogs/VentaRegistradaDialog.tsx`
- Rewrite: `src/components/sales/salesDialogs/AddSaleDialog.tsx`
- Rewrite: `src/components/sales/ChipSalesList.tsx`
- Delete: `src/components/sales/salesDialogs/ProductsList.tsx`, `src/components/sales/salesDialogs/AddedProductRow.tsx`

**Interfaces:**
- Consumes: carrito (Tarea 9), cálculos (Tarea 2), `addSale` (Tarea 10), `getProducts` (`productsSlice`), `ProductSelect` existente.
- Produces:
  - `useCarritoVenta(productos: ProductTypes[])` → `{ calculo, pagos, setPagos, factura, setFactura, agregar(p: ProductTypes), cambiarCantidad(id, n), cambiarDescuento(id, d), errorPagos: string | null, errorFactura: string | null, puedeConfirmar: boolean, datos(): CrearVentaDatos, reset() }`
  - `<SeccionPagos pagos onChange total medios />` y `<SeccionFactura valor onChange />`: los reutiliza la Tarea 12.
  - `<ChipSalesList paymentMethods />`

- [ ] **Step 1: `src/components/sales/salesDialogs/SeccionFactura.tsx`**

```tsx
import { Box, Checkbox, FormControlLabel, TextField } from "@mui/material";
import React from "react";
import { emailValido, type DatosFacturaForm } from "@/lib/ventas/carrito";

interface SeccionFacturaProps {
  valor: DatosFacturaForm;
  onChange: (valor: DatosFacturaForm) => void;
  deshabilitado?: boolean;
}

export const SeccionFactura = ({ valor, onChange, deshabilitado = false }: SeccionFacturaProps) => (
  <Box display="flex" flexDirection="column" gap={1}>
    <FormControlLabel
      control={
        <Checkbox
          checked={valor.solicita}
          disabled={deshabilitado}
          onChange={(e) => onChange({ ...valor, solicita: e.target.checked })}
        />
      }
      label="¿El cliente solicita factura?"
    />
    {valor.solicita && (
      <>
        <TextField
          size="small"
          label="Email"
          required
          disabled={deshabilitado}
          value={valor.email}
          onChange={(e) => onChange({ ...valor, email: e.target.value })}
          error={valor.email !== "" && !emailValido(valor.email)}
          helperText={valor.email !== "" && !emailValido(valor.email) ? "Email inválido" : " "}
        />
        <TextField
          size="small"
          label="CUIT o razón social (opcional)"
          disabled={deshabilitado}
          value={valor.cuitRazon}
          onChange={(e) => onChange({ ...valor, cuitRazon: e.target.value })}
        />
      </>
    )}
  </Box>
);
```

- [ ] **Step 2: `src/components/sales/salesDialogs/SeccionPagos.tsx`**

```tsx
import { Add, Close } from "@mui/icons-material";
import { Box, Button, IconButton, MenuItem, Select, TextField, Typography } from "@mui/material";
import React from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import { restante, type PagoCarrito } from "@/lib/ventas/carrito";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";

interface SeccionPagosProps {
  pagos: PagoCarrito[];
  onChange: (pagos: PagoCarrito[]) => void;
  total: number;
  medios: PaymentMethodsTypes[];
  deshabilitado?: boolean;
}

export const SeccionPagos = ({ pagos, onChange, total, medios, deshabilitado = false }: SeccionPagosProps) => {
  const falta = restante(total, pagos);
  const cambiar = (indice: number, cambio: Partial<PagoCarrito>) =>
    onChange(pagos.map((p, i) => (i === indice ? { ...p, ...cambio } : p)));
  const usados = new Set(pagos.map((p) => p.medioId));

  return (
    <Box display="flex" flexDirection="column" gap={1}>
      <Typography fontWeight={600}>Cobro</Typography>
      {pagos.map((pago, i) => (
        <Box key={i} display="flex" gap={1} alignItems="center">
          <Select
            size="small"
            displayEmpty
            disabled={deshabilitado}
            value={pago.medioId ?? ""}
            onChange={(e) => cambiar(i, { medioId: Number(e.target.value) })}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="" disabled>
              Medio de pago
            </MenuItem>
            {medios.map((m) => (
              <MenuItem key={m.id} value={Number(m.id)} disabled={usados.has(Number(m.id)) && pago.medioId !== Number(m.id)}>
                {m.nombre}
              </MenuItem>
            ))}
          </Select>
          <TextField
            size="small"
            label="Monto"
            disabled={deshabilitado}
            value={pago.monto || ""}
            onChange={(e) => cambiar(i, { monto: Number(e.target.value.replace(/\D/g, "")) })}
            inputProps={{ inputMode: "numeric" }}
            sx={{ width: 130 }}
          />
          {pagos.length > 1 && (
            <IconButton size="small" aria-label="Quitar pago" disabled={deshabilitado} onClick={() => onChange(pagos.filter((_, j) => j !== i))}>
              <Close fontSize="small" />
            </IconButton>
          )}
        </Box>
      ))}
      <Box display="flex" justifyContent="space-between" alignItems="center">
        <Button
          size="small"
          startIcon={<Add />}
          disabled={deshabilitado || pagos.length >= medios.length}
          onClick={() => onChange([...pagos, { medioId: null, monto: Math.max(falta, 0) }])}
        >
          Agregar pago
        </Button>
        <Typography fontSize={14} color={falta === 0 ? "success.main" : "error.main"}>
          {falta > 0 ? `Resta cubrir ${formatearPesos(falta)}` : falta < 0 ? `Sobran ${formatearPesos(-falta)}` : "Pagos completos"}
        </Typography>
      </Box>
    </Box>
  );
};
```

- [ ] **Step 3: `src/hooks/useCarritoVenta.ts`**

```ts
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { validarPagos } from "@/lib/ventas/calculos";
import {
  agregarAlCarrito,
  calcularCarrito,
  cambiarCantidad as cambiarCantidadPura,
  cambiarDescuento as cambiarDescuentoPuro,
  emailValido,
  FACTURA_VACIA,
  type DatosFacturaForm,
  type LineaCarrito,
  type PagoCarrito,
} from "@/lib/ventas/carrito";
import type { ProductTypes } from "@/types/CommonTypes";
import type { CrearVentaDatos } from "@/types/ventasSchemas";

const PAGO_INICIAL: PagoCarrito[] = [{ medioId: null, monto: 0 }];

export function useCarritoVenta(productos: ProductTypes[]) {
  const [lineas, setLineas] = useState<LineaCarrito[]>([]);
  const [pagos, setPagos] = useState<PagoCarrito[]>(PAGO_INICIAL);
  const [factura, setFactura] = useState<DatosFacturaForm>(FACTURA_VACIA);
  // Ref para que dos lecturas seguidas del escáner vean la lista actualizada sin esperar el render.
  const lineasRef = useRef(lineas);
  lineasRef.current = lineas;

  const calculo = useMemo(() => calcularCarrito(lineas, productos), [lineas, productos]);

  // Con un solo renglón de pago, su monto sigue al total.
  useEffect(() => {
    setPagos((prev) => (prev.length === 1 ? [{ ...prev[0], monto: calculo.total }] : prev));
  }, [calculo.total]);

  const agregar = useCallback((producto: ProductTypes) => {
    const r = agregarAlCarrito(lineasRef.current, producto);
    if (r.error) {
      toast.error(r.error);
      return;
    }
    lineasRef.current = r.lineas;
    setLineas(r.lineas);
  }, []);

  const cambiarCantidad = (productoId: string, cantidad: number) => setLineas((prev) => cambiarCantidadPura(prev, productoId, cantidad));
  const cambiarDescuento = (productoId: string, d: number) => setLineas((prev) => cambiarDescuentoPuro(prev, productoId, d));

  // Venta de total 0 (costo 0 con 100 %): no lleva pagos.
  const pagosAEnviar = calculo.total === 0 ? [] : pagos;
  const errorPagos = pagosAEnviar.some((p) => p.medioId === null)
    ? "Elegí el medio de pago"
    : validarPagos(calculo.total, pagosAEnviar.map((p) => ({ medioId: p.medioId as number, monto: p.monto })));
  const errorFactura = factura.solicita && !emailValido(factura.email) ? "Falta un email válido para la factura" : null;
  const puedeConfirmar = lineas.length > 0 && !calculo.hayDebajoDelCosto && !errorPagos && !errorFactura;

  const datos = (): CrearVentaDatos => ({
    lineas,
    pagos: pagosAEnviar.map((p) => ({ medioId: p.medioId as number, monto: p.monto })),
    ...(factura.solicita
      ? { factura: { email: factura.email.trim(), ...(factura.cuitRazon.trim() ? { cuitRazon: factura.cuitRazon.trim() } : {}) } }
      : {}),
  });

  const reset = () => {
    lineasRef.current = [];
    setLineas([]);
    setPagos(PAGO_INICIAL);
    setFactura(FACTURA_VACIA);
  };

  return { calculo, pagos, setPagos, factura, setFactura, agregar, cambiarCantidad, cambiarDescuento, errorPagos, errorFactura, puedeConfirmar, datos, reset };
}

export type CarritoVenta = ReturnType<typeof useCarritoVenta>;
```

- [ ] **Step 4: `src/components/sales/salesDialogs/CampoCodigo.tsx`**

```tsx
import { TextField } from "@mui/material";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { buscarPorCodigo, ESPERA_ESCANER_MS, LARGO_MINIMO_AVISO } from "@/lib/ventas/carrito";
import type { ProductTypes } from "@/types/CommonTypes";

interface CampoCodigoProps {
  productos: ProductTypes[];
  onEncontrado: (producto: ProductTypes) => void;
}

export const CampoCodigo = ({ productos, onEncontrado }: CampoCodigoProps) => {
  const [valor, setValor] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelarEspera = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const intentar = useCallback(
    (texto: string, forzado: boolean) => {
      const codigo = texto.trim();
      if (!codigo) return;
      const producto = buscarPorCodigo(productos, codigo);
      if (producto) {
        onEncontrado(producto);
        setValor("");
        ref.current?.focus();
        return;
      }
      if (forzado || codigo.length >= LARGO_MINIMO_AVISO) {
        toast.error(`Producto no encontrado [${codigo}]`);
        ref.current?.select();
      }
    },
    [productos, onEncontrado]
  );

  useEffect(() => {
    cancelarEspera();
    if (!valor.trim()) return;
    timer.current = setTimeout(() => intentar(valor, false), ESPERA_ESCANER_MS);
    return cancelarEspera;
  }, [valor, intentar]);

  return (
    <TextField
      inputRef={ref}
      autoFocus
      fullWidth
      size="small"
      label="Código (escáner o tipeo)"
      value={valor}
      onChange={(e) => setValor(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          cancelarEspera();
          intentar(valor, true);
        }
      }}
    />
  );
};
```

- [ ] **Step 5: `src/components/sales/salesDialogs/BuscadorPorNombre.tsx`**

(Conserva la búsqueda por nombre del `ProductsList` actual; ahora permite elegir un producto ya cargado, que suma 1.)

```tsx
import React, { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import { DebounceClass } from "@/utils/Classes";
import { matchProductByTerms } from "@/utils/Utils";
import type { ProductTypes } from "@/types/CommonTypes";
import { ProductSelect } from "./ProductSelect";

interface BuscadorPorNombreProps {
  productos: ProductTypes[];
  onElegir: (producto: ProductTypes) => void;
}

export const BuscadorPorNombre = ({ productos, onElegir }: BuscadorPorNombreProps) => {
  const [texto, setTexto] = useState("");
  const [encontrados, setEncontrados] = useState<ProductTypes[]>([]);
  const [buscando, setBuscando] = useState(false);

  const filtrar = useCallback(
    (valor: string) => {
      setEncontrados(valor.trim().length >= 3 ? productos.filter((p) => p.stock > 0 && matchProductByTerms(p, valor)) : []);
      setBuscando(false);
    },
    [productos]
  );
  const debouncer = useMemo(() => new DebounceClass(500, filtrar), [filtrar]);

  useEffect(() => {
    if (texto.trim()) {
      setBuscando(true);
      debouncer.execute(texto);
    } else {
      debouncer.cancel();
      setEncontrados([]);
      setBuscando(false);
    }
    return () => debouncer.cancel();
  }, [texto, debouncer]);

  return (
    <ProductSelect
      clearInput={() => setTexto("")}
      filteredList={encontrados}
      handleAddProduct={onElegir}
      handleInputChange={(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTexto(e.target.value.toLowerCase())}
      inputValue={texto}
      loading={buscando}
    />
  );
};
```

- [ ] **Step 6: `src/components/sales/salesDialogs/LineaVenta.tsx`**

```tsx
import { Add, Delete, Percent, Remove } from "@mui/icons-material";
import { Box, IconButton, TableCell, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import { centesimosATexto, formatearPesos, MENSAJE_DEBAJO_COSTO, porcentajeACentesimos } from "@/lib/ventas/calculos";
import type { FilaCarrito } from "@/lib/ventas/carrito";

interface LineaVentaProps {
  fila: FilaCarrito;
  stock: number;
  onCantidad: (cantidad: number) => void;
  onDescuento: (centesimos: number) => void;
}

export const LineaVenta = ({ fila, stock, onCantidad, onDescuento }: LineaVentaProps) => {
  const [editandoDescuento, setEditandoDescuento] = useState(fila.descuentoCentesimos > 0);
  const [textoDescuento, setTextoDescuento] = useState(
    fila.descuentoCentesimos ? String(fila.descuentoCentesimos / 100).replace(".", ",") : ""
  );
  const [errorDescuento, setErrorDescuento] = useState<string | null>(null);

  const escribirDescuento = (texto: string) => {
    setTextoDescuento(texto);
    const centesimos = porcentajeACentesimos(texto);
    if (centesimos === null) {
      setErrorDescuento("Entre 0,01 y 100");
      return;
    }
    setErrorDescuento(null);
    onDescuento(centesimos);
  };

  return (
    <>
      <TableRow hover>
        <TableCell>{fila.productoId}</TableCell>
        <TableCell>{fila.nombre}</TableCell>
        <TableCell>
          <Box display="flex" alignItems="center" gap={0.5}>
            <IconButton size="small" aria-label="Restar uno" onClick={() => onCantidad(fila.cantidad - 1)}>
              <Remove fontSize="small" />
            </IconButton>
            <TextField
              size="small"
              value={fila.cantidad}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/\D/g, ""));
                if (n >= 1) onCantidad(Math.min(n, stock));
              }}
              inputProps={{ inputMode: "numeric", style: { textAlign: "center", width: 36 } }}
            />
            <IconButton size="small" aria-label="Sumar uno" disabled={fila.cantidad >= stock} onClick={() => onCantidad(fila.cantidad + 1)}>
              <Add fontSize="small" />
            </IconButton>
          </Box>
        </TableCell>
        <TableCell>{formatearPesos(fila.precioLista)}</TableCell>
        <TableCell>
          {editandoDescuento ? (
            <TextField
              size="small"
              autoFocus
              value={textoDescuento}
              onChange={(e) => escribirDescuento(e.target.value)}
              error={!!errorDescuento}
              helperText={errorDescuento ?? " "}
              InputProps={{ endAdornment: "%" }}
              inputProps={{ inputMode: "decimal", style: { width: 56 } }}
            />
          ) : (
            <Tooltip title="Aplicar descuento">
              <IconButton size="small" aria-label="Aplicar descuento" onClick={() => setEditandoDescuento(true)}>
                <Percent fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </TableCell>
        <TableCell>
          <Typography fontWeight={600}>{formatearPesos(fila.subtotal)}</Typography>
          {fila.descontado > 0 && (
            <Typography fontSize={12} color="success.main">
              −{formatearPesos(fila.descontado)} ({centesimosATexto(fila.descuentoCentesimos)})
            </Typography>
          )}
        </TableCell>
        <TableCell>
          <IconButton size="small" aria-label="Quitar producto" onClick={() => onCantidad(0)}>
            <Delete fontSize="small" />
          </IconButton>
        </TableCell>
      </TableRow>
      {fila.debajoDelCosto && (
        <TableRow>
          <TableCell colSpan={7} sx={{ color: "error.main", borderBottom: "none", pt: 0 }}>
            {MENSAJE_DEBAJO_COSTO}
          </TableCell>
        </TableRow>
      )}
    </>
  );
};
```

- [ ] **Step 7: `src/components/sales/salesDialogs/FormularioVenta.tsx`**

```tsx
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import React from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { CarritoVenta } from "@/hooks/useCarritoVenta";
import type { PaymentMethodsTypes, ProductTypes } from "@/types/CommonTypes";
import { BuscadorPorNombre } from "./BuscadorPorNombre";
import { CampoCodigo } from "./CampoCodigo";
import { LineaVenta } from "./LineaVenta";
import { SeccionFactura } from "./SeccionFactura";
import { SeccionPagos } from "./SeccionPagos";

interface FormularioVentaProps {
  carrito: CarritoVenta;
  productos: ProductTypes[];
  medios: PaymentMethodsTypes[];
}

export const FormularioVenta = ({ carrito, productos, medios }: FormularioVentaProps) => {
  const stockDe = (id: string) => productos.find((p) => p.id === id)?.stock ?? 0;
  const { filas, total } = carrito.calculo;

  return (
    <Box display="flex" gap={3} height="100%">
      <Box flex={2} display="flex" flexDirection="column" gap={1} minWidth={0}>
        <CampoCodigo productos={productos} onEncontrado={carrito.agregar} />
        <TableContainer sx={{ flex: 1, overflow: "auto" }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Código</TableCell>
                <TableCell>Producto</TableCell>
                <TableCell>Cantidad</TableCell>
                <TableCell>Precio</TableCell>
                <TableCell>Desc.</TableCell>
                <TableCell>Subtotal</TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {filas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ borderBottom: "none" }}>
                    <Typography color="text.secondary">Escaneá un código o buscá un producto por nombre</Typography>
                  </TableCell>
                </TableRow>
              ) : (
                filas.map((fila) => (
                  <LineaVenta
                    key={fila.productoId}
                    fila={fila}
                    stock={stockDe(fila.productoId)}
                    onCantidad={(c) => carrito.cambiarCantidad(fila.productoId, c)}
                    onDescuento={(d) => carrito.cambiarDescuento(fila.productoId, d)}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <BuscadorPorNombre productos={productos} onElegir={carrito.agregar} />
      </Box>
      <Box flex={1} display="flex" flexDirection="column" gap={2} minWidth={300}>
        <Typography variant="h5">Total: {formatearPesos(total)}</Typography>
        {total > 0 && <SeccionPagos pagos={carrito.pagos} onChange={carrito.setPagos} total={total} medios={medios} />}
        <SeccionFactura valor={carrito.factura} onChange={carrito.setFactura} />
        {(carrito.errorPagos || carrito.errorFactura) && filas.length > 0 && (
          <Typography fontSize={13} color="error.main">
            {carrito.errorPagos ?? carrito.errorFactura}
          </Typography>
        )}
      </Box>
    </Box>
  );
};
```

- [ ] **Step 8: `src/components/sales/salesDialogs/VentaRegistradaDialog.tsx`**

```tsx
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import React from "react";

interface VentaRegistradaDialogProps {
  ventaId: number | null;
  onClose: () => void;
}

export const VentaRegistradaDialog = ({ ventaId, onClose }: VentaRegistradaDialogProps) => (
  <Dialog open={ventaId !== null} onClose={onClose}>
    <DialogTitle>Venta registrada · N° {ventaId}</DialogTitle>
    <DialogContent>
      <Typography>¿Imprimís el ticket?</Typography>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} color="inherit">
        No imprimir
      </Button>
      <Button
        variant="contained"
        autoFocus
        onClick={() => {
          window.open(`/ventas/${ventaId}/ticket`, "_blank");
          onClose();
        }}
      >
        Imprimir ticket A5
      </Button>
    </DialogActions>
  </Dialog>
);
```

- [ ] **Step 9: Reescribir `AddSaleDialog.tsx`**

```tsx
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import { useCarritoVenta } from "@/hooks/useCarritoVenta";
import { formatearPesos } from "@/lib/ventas/calculos";
import { addSale } from "@/redux/slices/salesSlice";
import { getProducts } from "@/redux/slices/productsSlice";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";
import { FormularioVenta } from "./FormularioVenta";
import { VentaRegistradaDialog } from "./VentaRegistradaDialog";

export const AddSaleDialog = ({ paymentMethods }: { paymentMethods: PaymentMethodsTypes[] }) => {
  const dispatch = useAppDispatch();
  const { products } = useAppSelector((state) => state.productos);
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [ventaRegistrada, setVentaRegistrada] = useState<number | null>(null);
  const carrito = useCarritoVenta(products);

  const confirmar = async () => {
    setEnviando(true);
    const resultado = await dispatch(addSale(carrito.datos()));
    setEnviando(false);
    if (addSale.fulfilled.match(resultado)) {
      carrito.reset();
      setAbierto(false);
      setVentaRegistrada(resultado.payload.id);
      dispatch(getProducts());
    }
  };

  return (
    <>
      <Tooltip disableInteractive title={paymentMethods.length === 0 ? "No hay métodos de pago añadidos" : ""}>
        <Typography component="span">
          <Button variant="contained" color="success" disabled={paymentMethods.length === 0} onClick={() => setAbierto(true)}>
            Agregar venta
          </Button>
        </Typography>
      </Tooltip>
      <Dialog open={abierto} onClose={() => setAbierto(false)} fullWidth maxWidth="lg" PaperProps={{ sx: { height: "90svh" } }}>
        <DialogTitle>Agregar una venta</DialogTitle>
        <Divider />
        <DialogContent sx={{ pt: 2 }}>
          <FormularioVenta carrito={carrito} productos={products} medios={paymentMethods} />
        </DialogContent>
        <DialogActions sx={{ justifyContent: "space-between" }}>
          <Button color="info" variant="contained" onClick={carrito.reset} disabled={carrito.calculo.filas.length === 0}>
            Limpiar
          </Button>
          <Box display="flex" gap={1}>
            <Button onClick={() => setAbierto(false)} color="inherit">
              Cancelar
            </Button>
            <Button color="success" variant="contained" disabled={!carrito.puedeConfirmar || enviando} onClick={confirmar}>
              Confirmar venta · {formatearPesos(carrito.calculo.total)}
            </Button>
          </Box>
        </DialogActions>
      </Dialog>
      <VentaRegistradaDialog ventaId={ventaRegistrada} onClose={() => setVentaRegistrada(null)} />
    </>
  );
};
```

(Cerrar el diálogo con Cancelar no borra el carrito: se pierde solo con "Limpiar" o al confirmar.)

- [ ] **Step 10: Reescribir `ChipSalesList.tsx` y borrar los componentes viejos**

```tsx
import React from "react";
import { Box } from "@mui/material";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";
import { AddSaleDialog } from "./salesDialogs/AddSaleDialog";
import { PaymentMethodsDialogs } from "./paymentMethodsDialogs/PaymentMethodsDialogs";

export const ChipSalesList = ({ paymentMethods }: { paymentMethods: PaymentMethodsTypes[] }) => (
  <Box display="flex" gap={2} justifyContent="flex-end">
    <AddSaleDialog paymentMethods={paymentMethods} />
    <PaymentMethodsDialogs paymentMethods={paymentMethods} />
  </Box>
);
```

```bash
git rm src/components/sales/salesDialogs/ProductsList.tsx src/components/sales/salesDialogs/AddedProductRow.tsx
```

- [ ] **Step 11: Verificar tipos**

Run: `npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "products/\|productsSlice\|validator.ts"`
Expected: sin errores en `src/hooks/useCarritoVenta.ts` ni en `src/components/sales/salesDialogs/*` salvo `DeleteSaleDialog`/`SaleProductsListDialog` (Tarea 12). Puede quedar `src/app/ventas/page.tsx` (Tarea 13).

- [ ] **Step 12: Commit**

```bash
git add src/hooks/useCarritoVenta.ts src/components/sales/salesDialogs src/components/sales/ChipSalesList.tsx
git commit -m "Formulario de venta: escáner, descuento por línea, pagos múltiples, factura y modal de ticket" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Lista de ventas con acciones (anular, modificar, imprimir)

**Files:**
- Rewrite: `src/components/sales/SaleDetailRow.tsx`
- Rewrite: `src/components/sales/SaleProductDetail.tsx`
- Rewrite: `src/components/sales/salesDialogs/SaleProductsListDialog.tsx`
- Create: `src/components/sales/salesDialogs/DialogoAnularVenta.tsx`
- Create: `src/components/sales/salesDialogs/DialogoModificarVenta.tsx`
- Create: `src/components/sales/EtiquetasVenta.tsx`
- Modify: `src/components/sales/SalesDetailsList.tsx`
- Delete: `src/components/sales/salesDialogs/DeleteSaleDialog.tsx`

**Interfaces:**
- Consumes: `anularVenta`, `modificarVenta` (Tarea 10); `SeccionPagos`, `SeccionFactura` (Tarea 11); `DatosFacturaForm` (Tarea 9); `AVISO_NOTA_CREDITO` (Tarea 3); `formatearPesos`, `centesimosATexto`, `validarPagos` (Tarea 2); `emailValido` (Tarea 9).
- Produces: `<SalesDetailsList paymentMethods sales statusSales />` (ya sin `products` ni `handleSaleDelete`).

- [ ] **Step 1: `EtiquetasVenta.tsx`**

```tsx
import { Box, Chip, Tooltip } from "@mui/material";
import React from "react";
import type { SalesTypes } from "@/types/CommonTypes";

const TEXTO_FACTURACION = { PENDIENTE: "Pendiente de facturar", PARCIAL: "Facturada parcial", FACTURADA: "Facturada" } as const;

export const EtiquetasVenta = ({ venta }: { venta: SalesTypes }) => (
  <Box display="flex" gap={0.5} flexWrap="wrap">
    {venta.estado === "ANULADA" ? (
      <Tooltip title={`${venta.motivoAnulacion ?? ""} · ${venta.anuladaPor?.nombre ?? ""}`}>
        <Chip size="small" label="Anulada" />
      </Tooltip>
    ) : (
      <Chip
        size="small"
        variant="outlined"
        color={venta.estadoFacturacion === "FACTURADA" ? "success" : "warning"}
        label={TEXTO_FACTURACION[venta.estadoFacturacion]}
      />
    )}
    {venta.solicitaFactura && <Chip size="small" variant="outlined" label="Pidió factura" />}
    {venta.requiereNotaCredito && <Chip size="small" color="error" label="Requiere nota de crédito" />}
  </Box>
);
```

- [ ] **Step 2: `SaleProductDetail.tsx`**

```tsx
import { Box, Typography } from "@mui/material";
import React from "react";
import { centesimosATexto, formatearPesos } from "@/lib/ventas/calculos";
import type { SaleDetailTypes } from "@/types/CommonTypes";

export const SaleProductDetail = ({ detail, isModal = false }: { detail: SaleDetailTypes; isModal?: boolean }) => (
  <Box display="flex" justifyContent="space-between" gap={1} px={isModal ? 1 : 0} py={isModal ? 0.5 : 0}>
    <Box display="flex" gap={1}>
      <Typography fontSize="13px">{detail.nombre}</Typography>
      <Typography fontSize="13px">x{detail.cantidad}</Typography>
    </Box>
    <Box textAlign="right">
      <Typography fontSize="13px">{formatearPesos(detail.subtotal)}</Typography>
      {detail.descuentoCentesimos > 0 && (
        <Typography fontSize="11px" color="success.main">
          {centesimosATexto(detail.descuentoCentesimos)} sobre {formatearPesos(detail.preciounitario)} c/u
        </Typography>
      )}
    </Box>
  </Box>
);
```

- [ ] **Step 3: `SaleProductsListDialog.tsx`**

```tsx
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider } from "@mui/material";
import React, { useState } from "react";
import type { SaleDetailTypes } from "@/types/CommonTypes";
import { SaleProductDetail } from "../SaleProductDetail";

export const SaleProductsListDialog = ({ details }: { details: SaleDetailTypes[] }) => {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button size="small" onClick={() => setAbierto(true)}>
        Ver todos los productos
      </Button>
      <Dialog open={abierto} onClose={() => setAbierto(false)} PaperProps={{ sx: (theme) => ({ minWidth: theme.spacing(50) }) }}>
        <DialogTitle>Productos vendidos</DialogTitle>
        <Divider />
        <DialogContent sx={{ display: "flex", flexWrap: "wrap", pt: 1, px: 1 }}>
          {details.map((d) => (
            <Box key={d.productocodigo} width="50%">
              <SaleProductDetail detail={d} isModal />
            </Box>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAbierto(false)} color="error" variant="contained">
            Cerrar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
```

- [ ] **Step 4: `DialogoAnularVenta.tsx`**

```tsx
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import React, { useState } from "react";
import { toast } from "sonner";
import { useAppDispatch } from "@/hooks/reduxHooks";
import { AVISO_NOTA_CREDITO } from "@/lib/ventas/facturacion";
import { anularVenta } from "@/redux/slices/salesSlice";
import { getProducts } from "@/redux/slices/productsSlice";
import type { SalesTypes } from "@/types/CommonTypes";

interface DialogoAnularVentaProps {
  venta: SalesTypes;
  abierto: boolean;
  onClose: () => void;
}

export const DialogoAnularVenta = ({ venta, abierto, onClose }: DialogoAnularVentaProps) => {
  const dispatch = useAppDispatch();
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const facturada = venta.pagos.some((p) => p.facturado);

  const confirmar = async () => {
    setEnviando(true);
    const r = await dispatch(anularVenta({ id: venta.id, motivo: motivo.trim() }));
    setEnviando(false);
    if (anularVenta.fulfilled.match(r)) {
      if (r.payload.requiereNotaCredito) toast.warning(AVISO_NOTA_CREDITO, { duration: 10000 });
      else toast.success(`Venta N° ${venta.id} anulada`);
      setMotivo("");
      onClose();
      dispatch(getProducts());
    }
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Anular venta N° {venta.id}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {facturada && <Alert severity="warning">{AVISO_NOTA_CREDITO}</Alert>}
        <Alert severity="info">El stock de los productos vuelve al inventario y la venta deja de sumar en los totales.</Alert>
        <TextField
          label="Motivo"
          required
          multiline
          minRows={2}
          autoFocus
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          inputProps={{ maxLength: 255 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button color="error" variant="contained" disabled={!motivo.trim() || enviando} onClick={confirmar}>
          Anular venta
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Step 5: `DialogoModificarVenta.tsx`**

```tsx
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAppDispatch } from "@/hooks/reduxHooks";
import { formatearPesos, validarPagos } from "@/lib/ventas/calculos";
import { emailValido, type DatosFacturaForm, type PagoCarrito } from "@/lib/ventas/carrito";
import { modificarVenta } from "@/redux/slices/salesSlice";
import type { PaymentMethodsTypes, SalesTypes } from "@/types/CommonTypes";
import { SeccionFactura } from "./SeccionFactura";
import { SeccionPagos } from "./SeccionPagos";

interface DialogoModificarVentaProps {
  venta: SalesTypes;
  medios: PaymentMethodsTypes[];
  abierto: boolean;
  onClose: () => void;
}

const facturaDe = (v: SalesTypes): DatosFacturaForm => ({
  solicita: v.solicitaFactura,
  email: v.facturaEmail ?? "",
  cuitRazon: v.facturaCuitRazon ?? "",
});

export const DialogoModificarVenta = ({ venta, medios, abierto, onClose }: DialogoModificarVentaProps) => {
  const dispatch = useAppDispatch();
  const [pagos, setPagos] = useState<PagoCarrito[]>([]);
  const [factura, setFactura] = useState<DatosFacturaForm>(facturaDe(venta));
  const [enviando, setEnviando] = useState(false);
  const hayFacturados = venta.pagos.some((p) => p.facturado);

  useEffect(() => {
    if (!abierto) return;
    setPagos(venta.pagos.map((p) => ({ medioId: p.medio.id, monto: p.monto })));
    setFactura(facturaDe(venta));
  }, [abierto, venta]);

  const errorPagos = pagos.some((p) => p.medioId === null)
    ? "Elegí el medio de pago"
    : validarPagos(venta.total, pagos.map((p) => ({ medioId: p.medioId as number, monto: p.monto })));
  const errorFactura = factura.solicita && !emailValido(factura.email) ? "Falta un email válido para la factura" : null;

  const guardar = async () => {
    setEnviando(true);
    const r = await dispatch(
      modificarVenta({
        id: venta.id,
        datos: {
          pagos: pagos.map((p) => ({ medioId: p.medioId as number, monto: p.monto })),
          factura: factura.solicita
            ? { email: factura.email.trim(), ...(factura.cuitRazon.trim() ? { cuitRazon: factura.cuitRazon.trim() } : {}) }
            : null,
        },
      })
    );
    setEnviando(false);
    if (modificarVenta.fulfilled.match(r)) {
      toast.success(`Venta N° ${venta.id} modificada`);
      onClose();
    }
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Modificar venta N° {venta.id}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography>Total: {formatearPesos(venta.total)}</Typography>
        <Alert severity="info">Para cambiar productos o cantidades, anulá la venta y cargá una nueva.</Alert>
        {hayFacturados && <Alert severity="warning">Hay pagos ya facturados: desmarcalos en Facturación antes de cambiarlos.</Alert>}
        <SeccionPagos pagos={pagos} onChange={setPagos} total={venta.total} medios={medios} deshabilitado={hayFacturados} />
        <SeccionFactura valor={factura} onChange={setFactura} deshabilitado={hayFacturados} />
        {!hayFacturados && (errorPagos || errorFactura) && (
          <Typography fontSize={13} color="error.main">
            {errorPagos ?? errorFactura}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={hayFacturados || !!errorPagos || !!errorFactura || enviando} onClick={guardar}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Step 6: Reescribir `SaleDetailRow.tsx`**

```tsx
import { Block, Edit, ExpandMore, Print } from "@mui/icons-material";
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, TableCell, TableRow, Typography } from "@mui/material";
import { lighten, useTheme } from "@mui/material/styles";
import React, { SyntheticEvent, useState } from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { PaymentMethodsTypes, SalesTypes } from "@/types/CommonTypes";
import { months } from "@/utils/Commons";
import { EtiquetasVenta } from "./EtiquetasVenta";
import { SaleProductDetail } from "./SaleProductDetail";
import { DialogoAnularVenta } from "./salesDialogs/DialogoAnularVenta";
import { DialogoModificarVenta } from "./salesDialogs/DialogoModificarVenta";
import { SaleProductsListDialog } from "./salesDialogs/SaleProductsListDialog";

interface SaleDetailRowProps {
  expanded: string | false;
  handleChange: (panel: string) => (event: SyntheticEvent, expanded: boolean) => void;
  index: number;
  isFirstSaleOfMonth?: boolean;
  esUltima: boolean;
  paymentMethods: PaymentMethodsTypes[];
  sale: SalesTypes;
}

export const SaleDetailRow = ({ expanded, handleChange, index, isFirstSaleOfMonth = false, esUltima, paymentMethods, sale }: SaleDetailRowProps) => {
  const theme = useTheme();
  const [anularAbierto, setAnularAbierto] = useState(false);
  const [modificarAbierto, setModificarAbierto] = useState(false);
  const fecha = new Date(sale.fecha);
  const mes = fecha.getMonth();
  const hora = fecha.toLocaleTimeString("es-AR", { hourCycle: "h23" });
  const anulada = sale.estado === "ANULADA";
  const borde = esUltima ? "none" : "1px solid rgba(224, 224, 224, 1)";
  const panel = `panel${index}`;
  const textoPagos = sale.pagos.map((p) => `${p.medio.nombre} ${formatearPesos(p.monto)}`).join(" · ");

  return (
    <>
      <TableRow hover sx={{ opacity: anulada ? 0.55 : 1 }}>
        <TableCell sx={{ position: "relative", borderBottom: borde, minWidth: "140px", p: 0 }}>
          {isFirstSaleOfMonth && (
            <Box
              sx={{
                position: "absolute",
                left: theme.spacing(1),
                top: "50%",
                transform: "translateY(-50%)",
                width: theme.spacing(1.25),
                height: theme.spacing(5),
                borderRadius: `${theme.shape.borderRadius}px 2px 2px ${theme.shape.borderRadius}px`,
                backgroundColor: lighten(theme.palette.primary.main, Math.min(0.9, 0.12 + mes * 0.06)),
              }}
            />
          )}
          <Box display="flex" flexDirection="column" alignItems="center" pl={`calc(${theme.spacing(1.25)} + ${theme.spacing(2)})`}>
            <Typography variant="h6">
              {fecha.getDate()} de {months[mes].slice(0, 3).toUpperCase()}
            </Typography>
            <Typography>{hora}</Typography>
            <Typography fontSize="12px" color="text.secondary">
              N° {sale.id} · {sale.usuario?.nombre ?? "—"}
            </Typography>
          </Box>
        </TableCell>
        <TableCell sx={{ borderBottom: borde }}>
          <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} px={1}>
            <Box width="70%">
              <Accordion expanded={expanded === panel} onChange={handleChange(panel)}>
                <AccordionSummary expandIcon={<ExpandMore />}>
                  <Box display="flex" flexDirection="column" gap={0.5}>
                    <Typography component="span" fontSize="12px">
                      {sale.detalles.length} productos
                    </Typography>
                    <EtiquetasVenta venta={sale} />
                  </Box>
                </AccordionSummary>
                <AccordionDetails>
                  {sale.detalles.slice(0, 4).map((d) => (
                    <SaleProductDetail key={d.productocodigo} detail={d} />
                  ))}
                  {sale.detalles.length > 4 && <SaleProductsListDialog details={sale.detalles} />}
                  {anulada && (
                    <Typography fontSize="12px" color="text.secondary" mt={1}>
                      Anulada por {sale.anuladaPor?.nombre ?? "—"}: {sale.motivoAnulacion}
                    </Typography>
                  )}
                  <Box display="flex" gap={1} mt={1.5} flexWrap="wrap">
                    <Button size="small" startIcon={<Print />} onClick={() => window.open(`/ventas/${sale.id}/ticket`, "_blank")}>
                      Imprimir ticket
                    </Button>
                    {!anulada && (
                      <>
                        <Button size="small" startIcon={<Edit />} onClick={() => setModificarAbierto(true)}>
                          Modificar
                        </Button>
                        <Button size="small" color="error" startIcon={<Block />} onClick={() => setAnularAbierto(true)}>
                          Anular
                        </Button>
                      </>
                    )}
                  </Box>
                </AccordionDetails>
              </Accordion>
            </Box>
            <Box width="30%">
              <Typography fontSize="15px" fontWeight={600} sx={{ textDecoration: anulada ? "line-through" : "none" }}>
                {formatearPesos(sale.total)}
              </Typography>
              <Typography fontSize="13px">{textoPagos}</Typography>
            </Box>
          </Box>
        </TableCell>
      </TableRow>
      {!anulada && (
        <>
          <DialogoAnularVenta venta={sale} abierto={anularAbierto} onClose={() => setAnularAbierto(false)} />
          <DialogoModificarVenta venta={sale} medios={paymentMethods} abierto={modificarAbierto} onClose={() => setModificarAbierto(false)} />
        </>
      )}
    </>
  );
};
```

- [ ] **Step 7: Ajustar `SalesDetailsList.tsx`**

- Props: quitar `products` y `handleSaleDelete` de la interfaz, de la desestructuración y del import de `ProductTypes`.
- Encabezado: borrar la tercera `TableCell` (`X`).
- En el `TableRow` de "No hay ventas agregadas", `colSpan={2}`.
- Reemplazar el `<SaleDetailRow … />` por:

```tsx
                      <SaleDetailRow
                        expanded={expanded}
                        handleChange={handleChange}
                        index={index}
                        key={s.id}
                        esUltima={index === paginatedSales.length - 1}
                        paymentMethods={paymentMethods}
                        sale={s}
                        isFirstSaleOfMonth={firstSaleOfMonthIds.has(s.id)}
                      />
```

- [ ] **Step 8: Borrar el diálogo de eliminación**

```bash
git rm src/components/sales/salesDialogs/DeleteSaleDialog.tsx
```

- [ ] **Step 9: Verificar tipos**

Run: `npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "products/\|productsSlice\|validator.ts"`
Expected: solo `src/app/ventas/page.tsx` (Tarea 13).

- [ ] **Step 10: Commit**

```bash
git add src/components/sales
git commit -m "Lista de ventas: etiquetas de estado, anular con motivo, modificar pagos y factura, imprimir ticket" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Página de Ventas con el resumen en panel lateral

**Files:**
- Create: `src/components/sales/PanelResumen.tsx`
- Rewrite: `src/app/ventas/page.tsx`

**Interfaces:**
- Consumes: `useSalesPage` (Tarea 10), `ChipSalesList` (Tarea 11), `SalesDetailsList` (Tarea 12), `BarChartComponent` existente.
- Produces: página `/ventas` donde el resumen solo se ve tras apretar "Resumen".

- [ ] **Step 1: `src/components/sales/PanelResumen.tsx`**

```tsx
import { Close } from "@mui/icons-material";
import { Box, Divider, Drawer, FormControl, IconButton, InputLabel, MenuItem, Select, Typography } from "@mui/material";
import React from "react";
import { BarChartComponent } from "@/components/commons/BarChartComponent";
import { formatearPesos } from "@/lib/ventas/calculos";

interface PanelResumenProps {
  abierto: boolean;
  onClose: () => void;
  resumenHoy: { total: number; porMedio: { id: number; nombre: string; total: number }[] };
  monthsToShow: number;
  setMonthsToShow: (n: number) => void;
  barChartData: Record<string, unknown>[];
  barChartSeries: { dataKey: string; label: string; stack: string; valueFormatter: (v: number | string | null) => string }[];
  barChartMonthTotals: Record<string, number>;
}

// Persistente y sin fondo oscuro: no bloquea la lista mientras está abierto.
export const PanelResumen = ({
  abierto,
  onClose,
  resumenHoy,
  monthsToShow,
  setMonthsToShow,
  barChartData,
  barChartSeries,
  barChartMonthTotals,
}: PanelResumenProps) => (
  <Drawer variant="persistent" anchor="right" open={abierto} PaperProps={{ sx: { width: 460, p: 2, boxShadow: 6 } }}>
    <Box display="flex" justifyContent="space-between" alignItems="center">
      <Typography variant="h5">Resumen</Typography>
      <IconButton aria-label="Cerrar resumen" onClick={onClose}>
        <Close />
      </IconButton>
    </Box>
    <Divider sx={{ my: 1 }} />
    <Typography variant="h6">Total del día: {formatearPesos(resumenHoy.total)}</Typography>
    <Box ml={2} mb={2}>
      {resumenHoy.porMedio.length === 0 ? (
        <Typography color="text.secondary">Todavía no hay ventas hoy</Typography>
      ) : (
        resumenHoy.porMedio.map((m) => (
          <Typography key={m.id} color="text.secondary" fontWeight={500}>
            {m.nombre}: {formatearPesos(m.total)}
          </Typography>
        ))
      )}
    </Box>
    <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap" mb={2}>
      <Typography variant="subtitle1">Ingresos por método de pago</Typography>
      <FormControl size="small" sx={{ minWidth: 160 }}>
        <InputLabel id="resumen-meses-label">Meses</InputLabel>
        <Select labelId="resumen-meses-label" value={String(monthsToShow)} label="Meses" onChange={(e) => setMonthsToShow(Number(e.target.value))}>
          {[1, 3, 6, 9, 12].map((n) => (
            <MenuItem key={n} value={n}>
              {n === 1 ? "Último mes" : `Últimos ${n} meses`}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
    {barChartSeries.length > 0 && (
      <BarChartComponent
        width={420}
        height={340}
        data={barChartData}
        xAxis={[
          {
            dataKey: "month",
            valueFormatter: (value: string, context: { location: string }) =>
              context.location === "tooltip"
                ? `Total ${String(value).split(" ")[0]}: ${formatearPesos(barChartMonthTotals[String(value)] ?? 0)}`
                : String(value),
          },
        ]}
        yAxis={[{ min: 0, width: 40 }]}
        series={barChartSeries}
        slotProps={{ tooltip: { trigger: "axis", sort: "desc" } }}
      />
    )}
  </Drawer>
);
```

Si `BarChartComponent` tiene props tipadas distinto (por ejemplo `data` como otro tipo), leer `src/components/commons/BarChartComponent.tsx` y ajustar solo las anotaciones de tipo de `PanelResumenProps` para que coincidan; no cambiar el componente.

- [ ] **Step 2: Reescribir `src/app/ventas/page.tsx`**

```tsx
"use client";

import React from "react";
import { Box, Button } from "@mui/material";
import { Visibility, VisibilityOff } from "@mui/icons-material";
import { ChipSalesList } from "@/components/sales/ChipSalesList";
import { PanelResumen } from "@/components/sales/PanelResumen";
import { PageSpinner } from "@/components/commons/PageSpinner";
import { SalesDetailsList } from "@/components/sales/SalesDetailsList";
import { useSalesPage } from "@/hooks/pages/useSalesPage";

export default function SalesPage() {
  const {
    loading,
    paymentMethods,
    sales,
    statusSales,
    resumenAbierto,
    setResumenAbierto,
    resumenHoy,
    barChartData,
    barChartSeries,
    barChartMonthTotals,
    monthsToShow,
    setMonthsToShow,
  } = useSalesPage();

  if (loading) return <PageSpinner />;

  return (
    <Box mt={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center">
        <Button
          variant={resumenAbierto ? "contained" : "outlined"}
          startIcon={resumenAbierto ? <VisibilityOff /> : <Visibility />}
          onClick={() => setResumenAbierto(!resumenAbierto)}
        >
          Resumen
        </Button>
        <ChipSalesList paymentMethods={paymentMethods} />
      </Box>
      <SalesDetailsList paymentMethods={paymentMethods} sales={sales} statusSales={statusSales} />
      <PanelResumen
        abierto={resumenAbierto}
        onClose={() => setResumenAbierto(false)}
        resumenHoy={resumenHoy}
        monthsToShow={monthsToShow}
        setMonthsToShow={setMonthsToShow}
        barChartData={barChartData}
        barChartSeries={barChartSeries}
        barChartMonthTotals={barChartMonthTotals}
      />
    </Box>
  );
}
```

- [ ] **Step 3: Verificar tipos, lint y tests**

Run: `npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "products/\|productsSlice\|validator.ts"; npx eslint src/app src/components/sales src/hooks src/lib src/redux/slices/salesSlice.ts; npx vitest run`
Expected: sin errores de tipos fuera de los preexistentes; lint limpio; tests PASS.

- [ ] **Step 4: Commit**

```bash
git add src/components/sales/PanelResumen.tsx src/app/ventas/page.tsx
git commit -m "Ventas: resumen del día y gráfico en panel lateral oculto por defecto" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Ticket A5

**Files:**
- Create: `src/lib/ventas/local.ts`
- Create: `src/app/ventas/[id]/ticket/page.tsx`
- Modify: `src/components/commons/PageLayout.tsx`

**Interfaces:**
- Consumes: `GET /api/sales/[id]` (Tarea 7); `formatearPesos`, `centesimosATexto` (Tarea 2).
- Produces: `DATOS_LOCAL = { nombre, direccion, telefono }`; página imprimible `/ventas/[id]/ticket` sin menú.

- [ ] **Step 1: `src/lib/ventas/local.ts`**

```ts
// Datos del local que van en el encabezado del ticket.
export const DATOS_LOCAL = {
  nombre: "GEMA COPIAS Y ÚTILES",
  direccion: "Mitre 1124",
  telefono: "2317461999",
} as const;
```

- [ ] **Step 2: Sin menú en la página del ticket**

En `src/components/commons/PageLayout.tsx`, reemplazar:

```tsx
  if (pathname && RUTAS_PUBLICAS.includes(pathname)) return <>{children}</>;
```

por:

```tsx
  // Login, setup y el ticket imprimible se muestran sin menú lateral.
  if (pathname && (RUTAS_PUBLICAS.includes(pathname) || /^\/ventas\/\d+\/ticket$/.test(pathname))) return <>{children}</>;
```

- [ ] **Step 3: `src/app/ventas/[id]/ticket/page.tsx`**

```tsx
"use client";

import React, { use, useEffect, useState } from "react";
import { centesimosATexto, formatearPesos } from "@/lib/ventas/calculos";
import { DATOS_LOCAL } from "@/lib/ventas/local";
import type { SalesTypes } from "@/types/CommonTypes";

const ESTILOS = `
  @page { size: A5; margin: 10mm; }
  body { margin: 0; background: white; }
  .ticket { font-family: Arial, Helvetica, sans-serif; color: #000; width: 128mm; margin: 0 auto; font-size: 11pt; position: relative; }
  .ticket h1 { font-size: 15pt; margin: 0; text-align: center; }
  .ticket .centro { text-align: center; }
  .ticket table { width: 100%; border-collapse: collapse; margin-top: 4mm; }
  .ticket th, .ticket td { padding: 1mm 0; text-align: left; vertical-align: top; }
  .ticket th { border-bottom: 1px solid #000; font-size: 9pt; }
  .ticket .num { text-align: right; white-space: nowrap; }
  .ticket .total { border-top: 1px solid #000; font-weight: bold; font-size: 13pt; }
  .ticket .legal { font-size: 8.5px; text-align: center; margin-top: 6mm; color: #333; }
  .ticket .anulada { position: absolute; top: 40%; left: 0; right: 0; text-align: center; font-size: 48pt; color: rgba(200,0,0,0.25); transform: rotate(-25deg); pointer-events: none; }
  @media screen { body { background: #eee; } .ticket { background: white; padding: 10mm; margin-top: 10mm; box-shadow: 0 0 6px #999; } }
`;

export default function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [venta, setVenta] = useState<SalesTypes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/sales/${id}`)
      .then(async (r) => {
        const datos = await r.json();
        if (!r.ok) throw new Error(datos.error ?? "No se pudo cargar la venta");
        setVenta(datos);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!venta) return;
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [venta]);

  if (error) return <p style={{ padding: 24 }}>{error}</p>;
  if (!venta) return <p style={{ padding: 24 }}>Cargando ticket…</p>;

  const fecha = new Date(venta.fecha).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" });

  return (
    <>
      <style>{ESTILOS}</style>
      <div className="ticket">
        {venta.estado === "ANULADA" && <div className="anulada">ANULADA</div>}
        <h1>{DATOS_LOCAL.nombre}</h1>
        <div className="centro">
          {DATOS_LOCAL.direccion} · Tel. {DATOS_LOCAL.telefono}
        </div>
        <div className="centro">
          {fecha} · Venta N° {venta.id}
        </div>
        <div className="centro">Atendió: {venta.usuario?.nombre ?? "—"}</div>

        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th className="num">Cant.</th>
              <th className="num">P. unit.</th>
              <th className="num">Desc.</th>
              <th className="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {venta.detalles.map((d) => (
              <tr key={d.productocodigo}>
                <td>{d.nombre}</td>
                <td className="num">{d.cantidad}</td>
                <td className="num">{formatearPesos(d.preciounitario)}</td>
                <td className="num">
                  {d.descuentoCentesimos > 0
                    ? `${centesimosATexto(d.descuentoCentesimos)} (−${formatearPesos(d.preciounitario * d.cantidad - d.subtotal)})`
                    : "—"}
                </td>
                <td className="num">{formatearPesos(d.subtotal)}</td>
              </tr>
            ))}
            <tr className="total">
              <td colSpan={4}>TOTAL</td>
              <td className="num">{formatearPesos(venta.total)}</td>
            </tr>
          </tbody>
        </table>

        <table>
          <thead>
            <tr>
              <th>Pagos</th>
              <th className="num">Monto</th>
            </tr>
          </thead>
          <tbody>
            {venta.pagos.map((p) => (
              <tr key={p.id}>
                <td>{p.medio.nombre}</td>
                <td className="num">{formatearPesos(p.monto)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="legal">Documento No Válido como Factura - Comprobante de uso interno / Resumen de venta</div>
      </div>
    </>
  );
}
```

- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit -p . 2>&1 | grep "ticket\|PageLayout"`
Expected: sin salida.

- [ ] **Step 5: Commit**

```bash
git add src/lib/ventas/local.ts "src/app/ventas/[id]/ticket/page.tsx" src/components/commons/PageLayout.tsx
git commit -m "Ticket A5 imprimible con descuentos, pagos y leyenda no fiscal" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 15: Página de Facturación y menú

**Files:**
- Create: `src/app/facturacion/page.tsx`
- Modify: `src/components/navbar/Navbar.tsx`

**Interfaces:**
- Consumes: `GET/POST /api/facturacion` (Tarea 8); `DatosFacturacion`, `GrupoFacturacion` (tipos de Tareas 3 y 8); `formatearPesos`.

- [ ] **Step 1: `src/app/facturacion/page.tsx`**

```tsx
"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import { toast } from "sonner";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { GrupoFacturacion } from "@/lib/ventas/facturacion";
import type { SalesTypes } from "@/types/CommonTypes";

interface DatosFacturacion {
  grupos: GrupoFacturacion[];
  solicitadas: SalesTypes[];
  facturados: GrupoFacturacion[];
}

const fechaCorta = (dia: string) => {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
};

function TablaGrupos({ grupos, accion, onAccion, ocupado }: { grupos: GrupoFacturacion[]; accion: string; onAccion: (g: GrupoFacturacion) => void; ocupado: boolean }) {
  if (grupos.length === 0) return <Typography color="text.secondary">No hay nada para mostrar.</Typography>;
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Día</TableCell>
          <TableCell>Medio de pago</TableCell>
          <TableCell>Ventas</TableCell>
          <TableCell align="right">Total</TableCell>
          <TableCell />
        </TableRow>
      </TableHead>
      <TableBody>
        {grupos.map((g) => (
          <TableRow key={`${g.dia}-${g.medioId}`} hover>
            <TableCell>{fechaCorta(g.dia)}</TableCell>
            <TableCell>{g.medioNombre}</TableCell>
            <TableCell title={`N° ${g.ventaIds.join(", ")}`}>{g.cantidadVentas}</TableCell>
            <TableCell align="right">{formatearPesos(g.total)}</TableCell>
            <TableCell align="right">
              <Button size="small" variant="outlined" disabled={ocupado} onClick={() => onAccion(g)}>
                {accion}
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function FacturacionPage() {
  const [datos, setDatos] = useState<DatosFacturacion | null>(null);
  const [pestana, setPestana] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/facturacion");
    if (r.ok) setDatos(await r.json());
    else toast.error("No se pudo cargar la facturación");
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const marcar = async (pagoIds: number[], facturado: boolean, mensaje: string) => {
    setOcupado(true);
    const r = await fetch("/api/facturacion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pagoIds, facturado }),
    });
    setOcupado(false);
    if (r.ok) {
      toast.success(mensaje);
      await cargar();
    } else {
      toast.error((await r.json()).error ?? "No se pudo actualizar");
    }
  };

  if (!datos) return <CircularProgress sx={{ display: "block", m: "30svh auto" }} />;

  return (
    <Box mt={2}>
      <Typography variant="h4" mb={2}>
        Facturación
      </Typography>
      <Tabs value={pestana} onChange={(_, v) => setPestana(v)} sx={{ mb: 2 }}>
        <Tab label={`Pendientes (${datos.grupos.length})`} />
        <Tab label={`Facturas solicitadas (${datos.solicitadas.length})`} />
        <Tab label="Facturados (30 días)" />
      </Tabs>
      <Paper sx={{ p: 2 }}>
        {pestana === 0 && (
          <TablaGrupos
            grupos={datos.grupos}
            accion="Marcar facturado"
            ocupado={ocupado}
            onAccion={(g) => marcar(g.pagoIds, true, `${g.medioNombre} del ${fechaCorta(g.dia)} marcado como facturado`)}
          />
        )}
        {pestana === 1 &&
          (datos.solicitadas.length === 0 ? (
            <Typography color="text.secondary">No hay facturas solicitadas pendientes.</Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Venta</TableCell>
                  <TableCell>Fecha</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>CUIT / razón social</TableCell>
                  <TableCell>Pagos</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {datos.solicitadas.map((v) => (
                  <TableRow key={v.id} hover>
                    <TableCell>N° {v.id}</TableCell>
                    <TableCell>{new Date(v.fecha).toLocaleString("es-AR", { hourCycle: "h23" })}</TableCell>
                    <TableCell>{v.facturaEmail}</TableCell>
                    <TableCell>{v.facturaCuitRazon ?? "—"}</TableCell>
                    <TableCell>{v.pagos.map((p) => `${p.medio.nombre} ${formatearPesos(p.monto)}`).join(" · ")}</TableCell>
                    <TableCell align="right">{formatearPesos(v.total)}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={ocupado}
                        onClick={() => marcar(v.pagos.map((p) => p.id), true, `Venta N° ${v.id} marcada como facturada`)}
                      >
                        Marcar facturada
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ))}
        {pestana === 2 && (
          <TablaGrupos
            grupos={datos.facturados}
            accion="Desmarcar"
            ocupado={ocupado}
            onAccion={(g) => marcar(g.pagoIds, false, `${g.medioNombre} del ${fechaCorta(g.dia)} vuelve a pendiente`)}
          />
        )}
      </Paper>
    </Box>
  );
}
```

- [ ] **Step 2: Ítem en el menú**

En `src/components/navbar/Navbar.tsx`:
- Agregar `import ReceiptLongIcon from "@mui/icons-material/ReceiptLong";`.
- En `menuOptions`, después de la entrada "Ventas":

```tsx
  { name: "Facturación", link: "/facturacion", icon: <ReceiptLongIcon sx={{ width: "32px" }} />, permiso: "ventas.facturar" },
```

- [ ] **Step 3: Verificar**

Run: `npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "products/\|productsSlice\|validator.ts"; npx eslint src/app/facturacion src/components/navbar`
Expected: sin salida de errores.

- [ ] **Step 4: Commit**

```bash
git add src/app/facturacion/page.tsx src/components/navbar/Navbar.tsx
git commit -m "Página de Facturación: pendientes por día y medio, solicitadas y facturados" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 16: Verificación completa y prueba en el navegador

**Files:**
- Modify (solo si aparece un bug): los archivos involucrados, con su test.
- Modify: memoria `gema-fase-2-decisiones.md` (estado final).

- [ ] **Step 1: Suite completa**

Run: `npx vitest run && npm run test:db && npx eslint src && npx next build`
Expected: todo PASS; build "Compiled successfully". `tsc` con solo los 4 errores preexistentes.

- [ ] **Step 2: Levantar la app**

Run: `npm run dev` (en segundo plano) y abrir `http://localhost:3000`.

- [ ] **Step 3: Recorrido con Empleado Prueba (PIN `0123`)**

1. Ventas: la lista ocupa todo el ancho y **no** se ve el resumen. "Resumen" lo abre; la X o el botón lo cierran; al recargar arranca cerrado.
2. "Agregar venta": el foco está en el campo de código. Escribir un código existente completo y esperar → se agrega; repetir → la misma fila pasa a cantidad 2. Escribir `1001` cuando existe `10010102`: con Enter agrega `1001` solo si existe exacto; si no, aviso "Producto no encontrado [1001]" y el texto queda seleccionado.
3. Descuento: `15` en un producto de $10.000 → $8.500 y "−$ 1.500 (15 %)". Un descuento que deje la línea debajo del costo → texto rojo y "Confirmar" deshabilitado.
4. Pagos: dos renglones (efectivo + otro) que no suman → "Resta cubrir"; al cuadrar → "Pagos completos" y se habilita.
5. Marcar "¿El cliente solicita factura?" con un email inválido → no deja confirmar; corregir y confirmar.
6. Aparece "Venta registrada · N° X": "Imprimir ticket A5" abre la pestaña del ticket con el diálogo de impresión; revisar encabezado, descuento, pagos y leyenda; tamaño A5 en la vista previa.
7. En la lista: la venta nueva tiene "Pendiente de facturar" y "Pidió factura". Expandir → "Modificar": cambiar el reparto de pagos y guardar.
8. "Anular" otra venta con motivo → queda gris, "Anulada", el total del día en el resumen baja y el stock del producto vuelve.

- [ ] **Step 4: Recorrido de Facturación**

1. Facturación → "Pendientes": aparecen grupos por día y medio, sin la venta anulada ni la que pidió factura.
2. "Facturas solicitadas": está la venta con email; "Marcar facturada" → desaparece de la lista y en Ventas figura "Facturada".
3. Marcar un grupo pendiente; en "Facturados (30 días)" aparece y "Desmarcar" lo devuelve.
4. Intentar "Modificar" una venta facturada → aviso y campos deshabilitados. Anularla → aviso de nota de crédito y etiqueta "Requiere nota de crédito".

- [ ] **Step 5: Roles**

Con Dueño Prueba (`nueva12345`) y Gerente Prueba (PIN `1111`): mismas acciones disponibles; el dueño sigue viendo el filtro por usuario. En ningún rol aparece el costo en Ventas, en el ticket ni en Facturación (revisar la respuesta de `/api/sales` en la consola: `JSON.stringify(await (await fetch('/api/sales')).json()).includes('costo')` → `false`).

- [ ] **Step 6: Corregir lo que aparezca**

Por cada bug: test que lo reproduzca (unitario o `*.db.test.ts`), arreglo, suite verde, commit con mensaje descriptivo.

- [ ] **Step 7: Actualizar memoria**

En `gema-fase-2-decisiones.md`, agregar el estado: rama `fase-2-ventas` terminada y probada, sin merge; pendiente decidir merge y actualizar el local (la migración `fase2_ventas` corre sola con `start.bat`, y en el local marca todas las ventas existentes como facturadas). Anotar los ids de ventas descuadradas que haya informado `verificar-fase2.mjs`, si hubo.
