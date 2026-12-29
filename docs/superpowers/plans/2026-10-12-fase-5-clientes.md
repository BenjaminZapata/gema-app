# Fase 5 (clientes y cuenta corriente) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clientes con cuenta corriente: ficha, venta a cuenta con validaciones del PDF, cobros que entran a caja, ajustes, historial exportable a Excel y alerta de morosidad.

**Architecture:** Reglas puras en `src/lib/clientes/reglas.ts`; escrituras en `src/lib/clientes/servicio.ts`, cada una bloqueando la fila del cliente y registrando un movimiento con el saldo resultante. Ventas llama a `registrarCompra`/`registrarAnulacion` dentro de su transacción; la caja suma los cobros en efectivo como ingresos.

**Tech Stack:** Next.js 15, React 19, MUI 5, Redux Toolkit, Prisma 6 + MySQL 8, Zod 3, Vitest 3, exceljs (nuevo).

**Spec:** `docs/superpowers/specs/2026-10-12-fase-5-clientes-design.md`

## Global Constraints

- Rama `fase-5-clientes` (sale de `fase-4-caja`). Commits locales, sin push.
- Registro de avance: un commit por tarea, ledger del plan y una línea por tarea en la memoria `gema-fase-5-decisiones.md`.
- Ninguna migración borra datos. `prisma migrate dev --create-only` una vez por migración (borrar la carpeta antes de regenerar una no aplicada); aplicar con `migrate deploy`. Frenar `npm run dev` antes de `generate`/`migrate`.
- Textos exactos de rechazo:
  - `Venta rechazada: El monto supera el límite de crédito disponible ($X disponibles).` con `$X` = `formatearPesos(disponible)`
  - `Venta rechazada: El cliente presenta más de 30 días sin registrar pagos. Debe abonar la deuda pendiente antes de fiar nuevamente.`
  - `Venta rechazada: El cliente se encuentra Suspendido.`
  - Alerta: `Cuenta con Deuda Morosa: +30 días sin pagos`
- Moroso: `saldo > 0` y más de 30 días (30 × 24 h) desde la fecha más reciente entre `ultimoPagoEn` y `deudaDesde`.
- Permisos: `clientes.ver`, `clientes.editar`, `clientes.cobrar`, `clientes.exportar` (los tres roles); `clientes.suspender`, `clientes.ajustar` (dueño y gerente).
- Archivos con CRLF: editar con Edit o scripts de Node que conserven CRLF; reemplazos con función, no con `$1`.
- Commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Anular una venta a cuenta cuando el cliente ya la pagó**: el saldo puede quedar negativo (saldo a favor); `deudaDesde` queda vacío y el cliente no figura moroso. Test en Tarea 5.
2. **Dos ventas a cuenta simultáneas al mismo cliente cerca del límite**: pasa una sola. Test en Tarea 5.
3. **Cobro en efectivo sin caja abierta**: queda pendiente y la próxima apertura lo absorbe (no se pierde). Test en Tarea 5.
4. **Medio "Cuenta Corriente" elegido para cobrar una deuda**: se rechaza (no se puede pagar deuda con más deuda). Test en Tarea 4.
5. **Exportación con rango de fechas sin movimientos**: devuelve un Excel válido con solo los encabezados. Test en Tarea 6.

---

### Task 1: Permisos

**Files:** Modify `src/lib/auth/permisos.ts`, `src/lib/auth/permisos.test.ts`

- [ ] **Step 1: Test** — en `ESPERADO`, después de `"caja.historial": [true, true, true],`:

```ts
  "clientes.ver": [true, true, true],
  "clientes.editar": [true, true, true],
  "clientes.cobrar": [true, true, true],
  "clientes.exportar": [true, true, true],
  "clientes.suspender": [true, true, false],
  "clientes.ajustar": [true, true, false],
```

- [ ] **Step 2:** `npx vitest run src/lib/auth/permisos.test.ts` → FAIL.
- [ ] **Step 3:** en `permisos.ts`, después de `"caja.historial": TODOS,`:

```ts
  "clientes.ver": TODOS,
  "clientes.editar": TODOS,
  "clientes.cobrar": TODOS,
  "clientes.exportar": TODOS,
  "clientes.suspender": DUENO_Y_GERENTE,
  "clientes.ajustar": DUENO_Y_GERENTE,
```

- [ ] **Step 4:** test → PASS.
- [ ] **Step 5: Commit** — `git add src/lib/auth && git commit -m "Permisos de clientes y cuenta corriente" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 2: Reglas de cuenta corriente

**Files:** Create `src/lib/clientes/reglas.ts`, Test `src/lib/clientes/reglas.test.ts`

**Interfaces:**
- Produces:
  - `DIAS_MOROSIDAD = 30`, `MENSAJE_SUSPENDIDO`, `MENSAJE_MOROSO`, `mensajeLimite(disponible: number): string`, `ALERTA_MOROSA`
  - `interface EstadoCuenta { estado: "ACTIVO" | "SUSPENDIDO"; saldo: number; limiteCredito: number; deudaDesde: Date | null; ultimoPagoEn: Date | null }`
  - `esMoroso(c: Pick<EstadoCuenta, "saldo" | "deudaDesde" | "ultimoPagoEn">, ahora: Date): boolean`
  - `disponible(c: Pick<EstadoCuenta, "limiteCredito" | "saldo">): number`
  - `validarVentaACuenta(c: EstadoCuenta, monto: number, ahora: Date): string | null`
  - `nuevaDeudaDesde(saldoAnterior: number, saldoNuevo: number, deudaDesdeAnterior: Date | null, ahora: Date): Date | null`
  - `validarCobro(saldo: number, monto: number): string | null`
  - `validarAjuste(saldo: number, monto: number, observacion: string): string | null`

- [ ] **Step 1: Test**

```ts
import { describe, expect, it } from "vitest";
import {
  disponible,
  esMoroso,
  MENSAJE_MOROSO,
  MENSAJE_SUSPENDIDO,
  mensajeLimite,
  nuevaDeudaDesde,
  validarAjuste,
  validarCobro,
  validarVentaACuenta,
} from "./reglas";

const ahora = new Date("2026-10-12T15:00:00Z");
const diasAtras = (n: number) => new Date(ahora.getTime() - n * 24 * 60 * 60 * 1000);

describe("esMoroso", () => {
  it("sin deuda nunca es moroso", () => {
    expect(esMoroso({ saldo: 0, deudaDesde: diasAtras(90), ultimoPagoEn: null }, ahora)).toBe(false);
  });
  it("deuda reciente no es morosa", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(10), ultimoPagoEn: null }, ahora)).toBe(false);
  });
  it("nunca pagó y la deuda tiene 31 días: moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(31), ultimoPagoEn: null }, ahora)).toBe(true);
  });
  it("la deuda es vieja pero pagó hace 5 días: no es moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(90), ultimoPagoEn: diasAtras(5) }, ahora)).toBe(false);
  });
  it("pagó hace 40 días y sigue debiendo desde hace 60: moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(60), ultimoPagoEn: diasAtras(40) }, ahora)).toBe(true);
  });
  it("pagó todo hace un año y volvió a deber hace 3 días: no es moroso", () => {
    expect(esMoroso({ saldo: 500, deudaDesde: diasAtras(3), ultimoPagoEn: diasAtras(365) }, ahora)).toBe(false);
  });
});

describe("validarVentaACuenta", () => {
  const base = { estado: "ACTIVO" as const, saldo: 3000, limiteCredito: 10000, deudaDesde: diasAtras(3), ultimoPagoEn: null };
  it("dentro del límite pasa", () => {
    expect(validarVentaACuenta(base, 7000, ahora)).toBeNull();
    expect(disponible(base)).toBe(7000);
  });
  it("supera el límite: mensaje con lo disponible", () => {
    expect(validarVentaACuenta(base, 7001, ahora)).toBe(mensajeLimite(7000));
    expect(mensajeLimite(7000)).toBe("Venta rechazada: El monto supera el límite de crédito disponible ($ 7.000 disponibles).");
  });
  it("orden: suspendido antes que moroso, moroso antes que límite", () => {
    const moroso = { ...base, deudaDesde: diasAtras(45) };
    expect(validarVentaACuenta({ ...moroso, estado: "SUSPENDIDO" }, 99999, ahora)).toBe(MENSAJE_SUSPENDIDO);
    expect(validarVentaACuenta(moroso, 99999, ahora)).toBe(MENSAJE_MOROSO);
    expect(MENSAJE_SUSPENDIDO).toBe("Venta rechazada: El cliente se encuentra Suspendido.");
  });
  it("límite 0: no se le fía y lo disponible nunca es negativo", () => {
    expect(validarVentaACuenta({ ...base, saldo: 0, limiteCredito: 0, deudaDesde: null }, 1, ahora)).toBe(mensajeLimite(0));
    expect(disponible({ limiteCredito: 1000, saldo: 5000 })).toBe(0);
  });
});

describe("nuevaDeudaDesde", () => {
  const antes = diasAtras(20);
  it("empieza a deber: ahora", () => {
    expect(nuevaDeudaDesde(0, 500, null, ahora)).toEqual(ahora);
    expect(nuevaDeudaDesde(-200, 100, null, ahora)).toEqual(ahora);
  });
  it("sigue debiendo: conserva la fecha", () => {
    expect(nuevaDeudaDesde(500, 800, antes, ahora)).toEqual(antes);
  });
  it("queda sin deuda: vacía", () => {
    expect(nuevaDeudaDesde(500, 0, antes, ahora)).toBeNull();
    expect(nuevaDeudaDesde(500, -100, antes, ahora)).toBeNull();
  });
});

describe("validaciones de cobro y ajuste", () => {
  it("cobro: entero positivo y no más que la deuda", () => {
    expect(validarCobro(1000, 1000)).toBeNull();
    expect(validarCobro(1000, 0)).toBe("El monto tiene que ser un entero mayor a 0");
    expect(validarCobro(1000, 1500)).toBe("El pago no puede superar la deuda ($ 1.000)");
  });
  it("ajuste: distinto de 0, con observación y sin dejar saldo negativo", () => {
    expect(validarAjuste(1000, -300, "Redondeo")).toBeNull();
    expect(validarAjuste(1000, 0, "x")).toBe("El ajuste tiene que ser un entero distinto de 0");
    expect(validarAjuste(1000, 200, "  ")).toBe("La observación es obligatoria");
    expect(validarAjuste(1000, -1500, "x")).toBe("El saldo no puede quedar negativo");
  });
});
```

- [ ] **Step 2:** `npx vitest run src/lib/clientes/reglas.test.ts` → FAIL.
- [ ] **Step 3: Implementar**

```ts
// Reglas de cuenta corriente sin dependencias de la base: las usan el servidor y el formulario de venta.
import { formatearPesos } from "@/lib/ventas/calculos";

export const DIAS_MOROSIDAD = 30;
const MS_POR_DIA = 24 * 60 * 60 * 1000;

export const MENSAJE_SUSPENDIDO = "Venta rechazada: El cliente se encuentra Suspendido.";
export const MENSAJE_MOROSO =
  "Venta rechazada: El cliente presenta más de 30 días sin registrar pagos. Debe abonar la deuda pendiente antes de fiar nuevamente.";
export const ALERTA_MOROSA = "Cuenta con Deuda Morosa: +30 días sin pagos";

export function mensajeLimite(disponibleActual: number): string {
  return `Venta rechazada: El monto supera el límite de crédito disponible (${formatearPesos(disponibleActual)} disponibles).`;
}

export interface EstadoCuenta {
  estado: "ACTIVO" | "SUSPENDIDO";
  saldo: number;
  limiteCredito: number;
  deudaDesde: Date | null;
  ultimoPagoEn: Date | null;
}

// Moroso: debe y pasaron más de 30 días desde lo más reciente entre su último pago y el momento en que empezó a deber.
export function esMoroso(c: Pick<EstadoCuenta, "saldo" | "deudaDesde" | "ultimoPagoEn">, ahora: Date): boolean {
  if (c.saldo <= 0) return false;
  const fechas = [c.deudaDesde, c.ultimoPagoEn].filter((f): f is Date => f !== null).map((f) => f.getTime());
  if (fechas.length === 0) return false;
  return ahora.getTime() - Math.max(...fechas) > DIAS_MOROSIDAD * MS_POR_DIA;
}

export function disponible(c: Pick<EstadoCuenta, "limiteCredito" | "saldo">): number {
  return Math.max(0, c.limiteCredito - c.saldo);
}

export function validarVentaACuenta(c: EstadoCuenta, monto: number, ahora: Date): string | null {
  if (c.estado === "SUSPENDIDO") return MENSAJE_SUSPENDIDO;
  if (esMoroso(c, ahora)) return MENSAJE_MOROSO;
  if (monto > disponible(c)) return mensajeLimite(disponible(c));
  return null;
}

export function nuevaDeudaDesde(saldoAnterior: number, saldoNuevo: number, deudaDesdeAnterior: Date | null, ahora: Date): Date | null {
  if (saldoNuevo <= 0) return null;
  if (saldoAnterior <= 0) return ahora;
  return deudaDesdeAnterior ?? ahora;
}

export function validarCobro(saldo: number, monto: number): string | null {
  if (!Number.isInteger(monto) || monto <= 0) return "El monto tiene que ser un entero mayor a 0";
  if (monto > saldo) return `El pago no puede superar la deuda (${formatearPesos(Math.max(saldo, 0))})`;
  return null;
}

export function validarAjuste(saldo: number, monto: number, observacion: string): string | null {
  if (!Number.isInteger(monto) || monto === 0) return "El ajuste tiene que ser un entero distinto de 0";
  if (!observacion.trim()) return "La observación es obligatoria";
  if (saldo + monto < 0) return "El saldo no puede quedar negativo";
  return null;
}
```

- [ ] **Step 4:** test → PASS.
- [ ] **Step 5: Commit** — `git add src/lib/clientes && git commit -m "Reglas de cuenta corriente: morosidad, límite, rechazos y validaciones de cobro y ajuste" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 3: Esquema y migraciones `fase5_clientes` + `fase5_clientes_datos`

**Files:** Modify `prisma/schema.prisma`; Create las dos migraciones y `scripts/verificar-fase5.mjs`

- [ ] **Step 1: Frenar `npm run dev`.**

- [ ] **Step 2: Esquema**

En `mediosdepago`, después de `esEfectivo …`: `  esCuentaCorriente Boolean @default(false)`; y en sus relaciones: `  movimientosCliente movimientoscliente[]`.

En `ventas`, después de `modificadaPorId     Int?`: `  clienteId           Int?`; y en sus relaciones: `  cliente       clientes?         @relation(fields: [clienteId], references: [id])` y `  movimientosCliente movimientoscliente[]`.

En `usuarios`, después de `movimientosCaja   movimientoscaja[]`:

```prisma
  clientesCreados     clientes[]
  movimientosCliente  movimientoscliente[]
```

En `cajas`, después de `gastos      gastos[]`: `  cobros      movimientoscliente[]`.

Al final:

```prisma
enum EstadoCliente {
  ACTIVO
  SUSPENDIDO
}

enum TipoMovimientoCliente {
  COMPRA
  PAGO
  AJUSTE
  ANULACION
}

model clientes {
  id                 Int           @id @default(autoincrement())
  nombre             String        @db.VarChar(191)
  telefono           String        @db.VarChar(50)
  email              String?       @db.VarChar(191)
  limiteCredito      Int           @default(0)
  saldo              Int           @default(0)
  estado             EstadoCliente @default(ACTIVO)
  deudaDesde         DateTime?     @db.DateTime(3)
  ultimoPagoEn       DateTime?     @db.DateTime(3)
  ultimoMovimientoEn DateTime?     @db.DateTime(3)
  creadoEn           DateTime      @db.DateTime(3)
  creadoPorId        Int?

  creadoPor   usuarios?            @relation(fields: [creadoPorId], references: [id])
  movimientos movimientoscliente[]
  ventas      ventas[]

  @@index([nombre])
  @@index([telefono])
}

model movimientoscliente {
  id          Int                   @id @default(autoincrement())
  clienteId   Int
  tipo        TipoMovimientoCliente
  monto       Int
  saldoNuevo  Int
  ventaId     Int?
  medioId     Int?
  cajaId      Int?
  observacion String?               @db.VarChar(255)
  usuarioId   Int
  fecha       DateTime              @db.DateTime(3)

  cliente clientes      @relation(fields: [clienteId], references: [id])
  venta   ventas?       @relation(fields: [ventaId], references: [id])
  medio   mediosdepago? @relation(fields: [medioId], references: [id], onDelete: Restrict)
  caja    cajas?        @relation(fields: [cajaId], references: [id])
  usuario usuarios      @relation(fields: [usuarioId], references: [id])

  @@index([clienteId, fecha])
  @@index([cajaId])
}
```

Run: `npx prisma format && npx prisma validate` → válido.

- [ ] **Step 3: Migración de estructura** — `npx prisma migrate dev --create-only --name fase5_clientes`. Revisar: solo `ADD COLUMN`, `CREATE TABLE`, índices, `ADD CONSTRAINT`. Sin `DROP`.

- [ ] **Step 4: Migración de datos** — carpeta `prisma/migrations/<timestamp + 1 s>_fase5_clientes_datos/migration.sql`:

```sql
-- Medio "Cuenta Corriente": se marca el existente o se crea.
UPDATE `mediosdepago` SET `esCuentaCorriente` = true WHERE UPPER(TRIM(`nombre`)) IN ('CUENTA CORRIENTE', 'CTA CTE', 'CTA. CTE.');

INSERT INTO `mediosdepago` (`nombre`, `observaciones`, `esEfectivo`, `esCuentaCorriente`)
  SELECT 'CUENTA CORRIENTE', 'Venta a cuenta de un cliente', false, true
  FROM DUAL
  WHERE NOT EXISTS (SELECT 1 FROM `mediosdepago` WHERE `esCuentaCorriente` = true);
```

- [ ] **Step 5: `scripts/verificar-fase5.mjs`**

```js
// Verifica las migraciones de la Fase 5. Uso: node --env-file=.env.local scripts/verificar-fase5.mjs [--antes]
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const q = async (sql) => (await prisma.$queryRawUnsafe(sql)).map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v])));
try {
  const conteo = async (t) => (await q(`SELECT COUNT(*) n FROM \`${t}\``))[0].n;
  console.log("Conteos:", { ventas: await conteo("ventas"), pagosventa: await conteo("pagosventa"), mediosdepago: await conteo("mediosdepago"), cajas: await conteo("cajas") });
  if (!process.argv.includes("--antes")) {
    console.log("Medios de cuenta corriente (debe haber exactamente 1):", await q("SELECT id, nombre FROM mediosdepago WHERE esCuentaCorriente = 1"));
    console.log("Clientes:", await conteo("clientes"));
  }
} finally {
  await prisma.$disconnect();
}
```

- [ ] **Step 6: Ensayo en `gema_test`**

```bash
URL=$(grep '^DATABASE_URL' .env.local | cut -d= -f2- | tr -d '"')
export DATABASE_URL="${URL/\/gema_dev/\/gema_test}"
node scripts/verificar-fase5.mjs --antes
npx prisma migrate deploy
node scripts/verificar-fase5.mjs
unset DATABASE_URL
```

Expected: conteos de ventas, pagosventa y cajas iguales; `mediosdepago` +1 (o igual si ya existía uno de cuenta corriente); exactamente un medio de cuenta corriente; 0 clientes.

- [ ] **Step 7: Aplicar en `gema_dev`** — `node --env-file=.env.local scripts/verificar-fase5.mjs --antes && npx prisma migrate deploy && node --env-file=.env.local scripts/verificar-fase5.mjs && npx prisma generate`.

- [ ] **Step 8: Commit** — `git add prisma scripts/verificar-fase5.mjs && git commit -m "Migraciones fase5: clientes, movimientos de cuenta corriente y medio Cuenta Corriente" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 4: Servicio de clientes y API

**Files:** Create `src/types/clientes.ts`, `src/types/clientesSchemas.ts`, `src/lib/clientes/servicio.ts`; Test `src/lib/clientes/servicio.db.test.ts`; Create `src/pages/api/clientes/index.ts`, `[id].ts`, `[id]/estado.ts`, `[id]/pago.ts`, `[id]/ajuste.ts`

**Interfaces:**
- Consumes: Tarea 2; `cajaAbiertaId` (`src/lib/caja/enganches.ts`).
- Produces:
  - `src/types/clientes.ts`:
    ```ts
    export interface ClienteLectura { id: number; nombre: string; telefono: string; email: string | null; limiteCredito: number; saldo: number; estado: "ACTIVO" | "SUSPENDIDO"; deudaDesde: string | null; ultimoPagoEn: string | null; ultimoMovimientoEn: string | null; moroso: boolean; disponible: number }
    export interface MovimientoClienteLectura { id: number; fecha: string; tipo: "COMPRA" | "PAGO" | "AJUSTE" | "ANULACION"; monto: number; saldoNuevo: number; ventaId: number | null; medio: string | null; observacion: string | null; usuario: string; productos: string | null }
    export interface FichaCliente { cliente: ClienteLectura; movimientos: MovimientoClienteLectura[] }
    ```
  - `clientesSchemas.ts`: `clienteSchema` (`nombre`, `telefono`, `email?`, `limiteCredito`), `estadoClienteSchema`, `pagoClienteSchema`, `ajusteClienteSchema`.
  - `servicio.ts`: `ErrorDeCliente`, `responderErrorDeCliente`, `listarClientes(q?)`, `crearCliente(datos, usuarioId)`, `editarCliente(id, datos)`, `cambiarEstado(id, estado)`, `fichaCliente(id)`, `cobrar(id, { monto, medioId }, usuarioId)`, `ajustar(id, { monto, observacion }, usuarioId)`, `registrarCompra(tx, { clienteId, ventaId, monto, usuarioId })`, `registrarAnulacion(tx, { ventaId, usuarioId })`, `aLectura(c, ahora?)`.

- [ ] **Step 1: Tipos y esquemas**

`src/types/clientes.ts`: el bloque de Interfaces de arriba.

`src/types/clientesSchemas.ts`:

```ts
import { z } from "zod";

export const clienteSchema = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio").max(191),
  telefono: z.string().trim().min(1, "El teléfono es obligatorio").max(50),
  email: z.string().trim().email("Email inválido").max(191).optional().or(z.literal("")).transform((v) => v || null),
  limiteCredito: z.number({ invalid_type_error: "El límite tiene que ser un número" }).int().nonnegative("El límite no puede ser negativo"),
});

export const estadoClienteSchema = z.object({ estado: z.enum(["ACTIVO", "SUSPENDIDO"]) });
export const pagoClienteSchema = z.object({ monto: z.number().int(), medioId: z.number().int().positive("Elegí el medio de pago") });
export const ajusteClienteSchema = z.object({ monto: z.number().int(), observacion: z.string().trim().max(255) });

export type ClienteDatos = z.infer<typeof clienteSchema>;
```

- [ ] **Step 2: Tests de integración** — `src/lib/clientes/servicio.db.test.ts`:

```ts
// Integración contra gema_dev (npm run test:db). Crea y borra sus propios clientes, medios y usuario (prefijo PRUEBA-F5).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { MENSAJE_SUSPENDIDO } from "./reglas";
import { ajustar, cambiarEstado, cobrar, crearCliente, editarCliente, fichaCliente, listarClientes } from "./servicio";

const PREFIJO = "PRUEBA-F5";
const ctx = { usuarioId: 0, efectivo: 0, tarjeta: 0, cuenta: 0 };

async function limpiar() {
  const clientes = (await prisma.clientes.findMany({ where: { nombre: { startsWith: PREFIJO } }, select: { id: true } })).map((c) => c.id);
  await prisma.movimientoscliente.deleteMany({ where: { clienteId: { in: clientes } } });
  await prisma.clientes.deleteMany({ where: { id: { in: clientes } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

beforeAll(async () => {
  await limpiar();
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo`, esEfectivo: true } })).id;
  ctx.tarjeta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Tarjeta` } })).id;
  ctx.cuenta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Cuenta`, esCuentaCorriente: true } })).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

afterAll(async () => {
  await limpiar();
  await prisma.$disconnect();
});

async function clienteConDeuda(nombre: string, deuda: number, limite = 100000) {
  const c = await crearCliente({ nombre: `${PREFIJO} ${nombre}`, telefono: "2317000000", email: null, limiteCredito: limite }, ctx.usuarioId);
  if (deuda) await ajustar(c.id, { monto: deuda, observacion: "Deuda inicial de prueba" }, ctx.usuarioId);
  return c.id;
}

describe("clientes", () => {
  it("alta, edición y búsqueda por nombre o teléfono", async () => {
    const c = await crearCliente({ nombre: `${PREFIJO} Ana`, telefono: "2317461999", email: "ana@mail.com", limiteCredito: 5000 }, ctx.usuarioId);
    expect(c).toMatchObject({ saldo: 0, estado: "ACTIVO", disponible: 5000, moroso: false });
    await editarCliente(c.id, { nombre: `${PREFIJO} Ana María`, telefono: "2317461999", email: null, limiteCredito: 8000 });
    expect((await listarClientes(`${PREFIJO} Ana`)).map((x) => x.nombre)).toContain(`${PREFIJO} Ana María`);
    expect((await listarClientes("2317461999")).some((x) => x.id === c.id)).toBe(true);
  });

  it("cobro: baja el saldo, registra el último pago y no deja pagar más que la deuda ni con cuenta corriente", async () => {
    const id = await clienteConDeuda("Beto", 3000);
    await expect(cobrar(id, { monto: 4000, medioId: ctx.tarjeta }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    await expect(cobrar(id, { monto: 1000, medioId: ctx.cuenta }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    await cobrar(id, { monto: 1000, medioId: ctx.tarjeta }, ctx.usuarioId);
    const ficha = await fichaCliente(id);
    expect(ficha.cliente.saldo).toBe(2000);
    expect(ficha.cliente.ultimoPagoEn).not.toBeNull();
    expect(ficha.movimientos.at(-1)).toMatchObject({ tipo: "PAGO", monto: -1000, saldoNuevo: 2000, medio: `${PREFIJO} Tarjeta` });
  });

  it("ajuste: requiere observación y no deja el saldo negativo", async () => {
    const id = await clienteConDeuda("Carla", 500);
    await expect(ajustar(id, { monto: -100, observacion: " " }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    await expect(ajustar(id, { monto: -600, observacion: "x" }, ctx.usuarioId)).rejects.toMatchObject({ status: 400 });
    await ajustar(id, { monto: -500, observacion: "Condonación por redondeo" }, ctx.usuarioId);
    const ficha = await fichaCliente(id);
    expect(ficha.cliente).toMatchObject({ saldo: 0, deudaDesde: null });
    expect(ficha.movimientos.at(-1)).toMatchObject({ tipo: "AJUSTE", observacion: "Condonación por redondeo" });
  });

  it("suspender y rehabilitar", async () => {
    const id = await clienteConDeuda("Dani", 0);
    expect((await cambiarEstado(id, "SUSPENDIDO")).estado).toBe("SUSPENDIDO");
    expect((await cambiarEstado(id, "ACTIVO")).estado).toBe("ACTIVO");
    expect(MENSAJE_SUSPENDIDO).toContain("Suspendido");
  });
});
```

Run: `npm run test:db -- clientes` → FAIL.

- [ ] **Step 3: `src/lib/clientes/servicio.ts`**

```ts
// Clientes y cuenta corriente: cada cambio de saldo bloquea la fila del cliente y deja un movimiento con el saldo resultante.
import type { NextApiResponse } from "next";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { esConflictoDeTransaccion, responderErrorInterno } from "@/lib/errores";
import { cajaAbiertaId } from "@/lib/caja/enganches";
import type { ClienteDatos } from "@/types/clientesSchemas";
import type { ClienteLectura, FichaCliente } from "@/types/clientes";
import { disponible, esMoroso, nuevaDeudaDesde, validarAjuste, validarCobro, validarVentaACuenta } from "./reglas";

export class ErrorDeCliente extends Error {
  constructor(public status: 400 | 404 | 409, mensaje: string) {
    super(mensaje);
    this.name = "ErrorDeCliente";
  }
}

export function responderErrorDeCliente(res: NextApiResponse, error: unknown) {
  if (error instanceof ErrorDeCliente) return res.status(error.status).json({ error: error.message });
  if (esConflictoDeTransaccion(error)) return res.status(409).json({ error: "Otra operación se hizo al mismo tiempo, volvé a intentar" });
  return responderErrorInterno(res, error);
}

type Tx = Prisma.TransactionClient;
type ClienteFila = Prisma.clientesGetPayload<object>;

export function aLectura(c: ClienteFila, ahora = new Date()): ClienteLectura {
  return {
    id: c.id,
    nombre: c.nombre,
    telefono: c.telefono,
    email: c.email,
    limiteCredito: c.limiteCredito,
    saldo: c.saldo,
    estado: c.estado,
    deudaDesde: c.deudaDesde?.toISOString() ?? null,
    ultimoPagoEn: c.ultimoPagoEn?.toISOString() ?? null,
    ultimoMovimientoEn: c.ultimoMovimientoEn?.toISOString() ?? null,
    moroso: esMoroso(c, ahora),
    disponible: disponible(c),
  };
}

export async function listarClientes(q?: string): Promise<ClienteLectura[]> {
  const filtro = q?.trim();
  const clientes = await prisma.clientes.findMany({
    where: filtro ? { OR: [{ nombre: { contains: filtro } }, { telefono: { contains: filtro } }] } : {},
    orderBy: { nombre: "asc" },
    take: 300,
  });
  const ahora = new Date();
  return clientes.map((c) => aLectura(c, ahora));
}

export async function crearCliente(d: ClienteDatos, usuarioId: number): Promise<ClienteLectura> {
  const c = await prisma.clientes.create({ data: { ...d, creadoEn: new Date(), creadoPorId: usuarioId } });
  return aLectura(c);
}

export async function editarCliente(id: number, d: ClienteDatos): Promise<ClienteLectura> {
  const existe = await prisma.clientes.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ErrorDeCliente(404, "Cliente no encontrado");
  return aLectura(await prisma.clientes.update({ where: { id }, data: d }));
}

export async function cambiarEstado(id: number, estado: "ACTIVO" | "SUSPENDIDO"): Promise<ClienteLectura> {
  const existe = await prisma.clientes.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ErrorDeCliente(404, "Cliente no encontrado");
  return aLectura(await prisma.clientes.update({ where: { id }, data: { estado } }));
}

async function bloquear(tx: Tx, id: number): Promise<ClienteFila> {
  const filas = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM clientes WHERE id = ${id} FOR UPDATE`;
  if (filas.length === 0) throw new ErrorDeCliente(404, "Cliente no encontrado");
  return tx.clientes.findUniqueOrThrow({ where: { id } });
}

async function aplicarMovimiento(
  tx: Tx,
  c: ClienteFila,
  m: { tipo: "COMPRA" | "PAGO" | "AJUSTE" | "ANULACION"; efecto: number; usuarioId: number; ventaId?: number; medioId?: number; cajaId?: number | null; observacion?: string }
) {
  const ahora = new Date();
  const saldoNuevo = c.saldo + m.efecto;
  await tx.clientes.update({
    where: { id: c.id },
    data: {
      saldo: saldoNuevo,
      deudaDesde: nuevaDeudaDesde(c.saldo, saldoNuevo, c.deudaDesde, ahora),
      ultimoMovimientoEn: ahora,
      ...(m.tipo === "PAGO" ? { ultimoPagoEn: ahora } : {}),
    },
  });
  await tx.movimientoscliente.create({
    data: {
      clienteId: c.id,
      tipo: m.tipo,
      monto: m.efecto,
      saldoNuevo,
      ventaId: m.ventaId ?? null,
      medioId: m.medioId ?? null,
      cajaId: m.cajaId ?? null,
      observacion: m.observacion ?? null,
      usuarioId: m.usuarioId,
      fecha: ahora,
    },
  });
}

// La usa crearVenta dentro de su transacción.
export async function registrarCompra(tx: Tx, d: { clienteId: number; ventaId: number; monto: number; usuarioId: number }) {
  const c = await bloquear(tx, d.clienteId);
  const rechazo = validarVentaACuenta(c, d.monto, new Date());
  if (rechazo) throw new ErrorDeCliente(400, rechazo);
  await aplicarMovimiento(tx, c, { tipo: "COMPRA", efecto: d.monto, usuarioId: d.usuarioId, ventaId: d.ventaId });
}

// La usa anularVenta: devuelve a la cuenta lo que se había fiado con esa venta.
export async function registrarAnulacion(tx: Tx, d: { ventaId: number; usuarioId: number }) {
  const compra = await tx.movimientoscliente.findFirst({ where: { ventaId: d.ventaId, tipo: "COMPRA" } });
  if (!compra) return;
  const c = await bloquear(tx, compra.clienteId);
  await aplicarMovimiento(tx, c, { tipo: "ANULACION", efecto: -compra.monto, usuarioId: d.usuarioId, ventaId: d.ventaId });
}

export async function cobrar(id: number, d: { monto: number; medioId: number }, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const c = await bloquear(tx, id);
    const error = validarCobro(c.saldo, d.monto);
    if (error) throw new ErrorDeCliente(400, error);
    const medio = await tx.mediosdepago.findUnique({ where: { id: d.medioId } });
    if (!medio) throw new ErrorDeCliente(400, "Medio de pago inexistente");
    if (medio.esCuentaCorriente) throw new ErrorDeCliente(400, "La deuda no se puede pagar con cuenta corriente");
    // En efectivo entra a la caja abierta; si no hay, queda pendiente y la absorbe la próxima apertura.
    const cajaId = medio.esEfectivo ? await cajaAbiertaId(tx) : null;
    await aplicarMovimiento(tx, c, { tipo: "PAGO", efecto: -d.monto, usuarioId, medioId: medio.id, cajaId });
    return aLectura(await tx.clientes.findUniqueOrThrow({ where: { id } }));
  });
}

export async function ajustar(id: number, d: { monto: number; observacion: string }, usuarioId: number) {
  return prisma.$transaction(async (tx) => {
    const c = await bloquear(tx, id);
    const error = validarAjuste(c.saldo, d.monto, d.observacion);
    if (error) throw new ErrorDeCliente(400, error);
    await aplicarMovimiento(tx, c, { tipo: "AJUSTE", efecto: d.monto, usuarioId, observacion: d.observacion.trim() });
    return aLectura(await tx.clientes.findUniqueOrThrow({ where: { id } }));
  });
}

export async function fichaCliente(id: number, desde?: Date, hasta?: Date): Promise<FichaCliente> {
  const c = await prisma.clientes.findUnique({ where: { id } });
  if (!c) throw new ErrorDeCliente(404, "Cliente no encontrado");
  const movimientos = await prisma.movimientoscliente.findMany({
    where: { clienteId: id, ...(desde || hasta ? { fecha: { ...(desde ? { gte: desde } : {}), ...(hasta ? { lte: hasta } : {}) } } : {}) },
    include: {
      medio: { select: { nombre: true } },
      usuario: { select: { nombre: true } },
      venta: { select: { detalles: { select: { cantidad: true, producto: { select: { nombre: true } } } } } },
    },
    orderBy: [{ fecha: "asc" }, { id: "asc" }],
  });
  return {
    cliente: aLectura(c),
    movimientos: movimientos.map((m) => ({
      id: m.id,
      fecha: m.fecha.toISOString(),
      tipo: m.tipo,
      monto: m.monto,
      saldoNuevo: m.saldoNuevo,
      ventaId: m.ventaId,
      medio: m.medio?.nombre ?? null,
      observacion: m.observacion,
      usuario: m.usuario.nombre,
      productos: m.venta ? m.venta.detalles.map((d) => `${d.cantidad} × ${d.producto.nombre}`).join(", ") : null,
    })),
  };
}
```

- [ ] **Step 4:** `npm run test:db -- clientes` → PASS (4 tests).

- [ ] **Step 5: API** (patrón de las fases anteriores; los 400 de Zod con `primerError` de `@/types/ventasSchemas`; ids con `Number(req.query.id)` validado entero > 0 → si no, 400 "Cliente inválido").

`src/pages/api/clientes/index.ts`:

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { crearCliente, listarClientes, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { clienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  try {
    if (req.method === "GET") return res.status(200).json(await listarClientes(typeof req.query.q === "string" ? req.query.q : undefined));
    const parsed = clienteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    return res.status(201).json(await crearCliente(parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ GET: "clientes.ver", POST: "clientes.editar" }, handler);
```

`src/pages/api/clientes/[id].ts`:

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { editarCliente, fichaCliente, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { clienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";

export function idDeCliente(req: ReqConUsuario): number | null {
  const id = Number(req.query.id);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  try {
    if (req.method === "GET") return res.status(200).json(await fichaCliente(id));
    const parsed = clienteSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
    return res.status(200).json(await editarCliente(id, parsed.data));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ GET: "clientes.ver", PUT: "clientes.editar" }, handler);
```

`src/pages/api/clientes/[id]/estado.ts`, `pago.ts`, `ajuste.ts` — mismo patrón, importando `idDeCliente` de `"../[id]"`:

```ts
// estado.ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { cambiarEstado, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { estadoClienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";
import { idDeCliente } from "../[id]";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  const parsed = estadoClienteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await cambiarEstado(id, parsed.data.estado));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ POST: "clientes.suspender" }, handler);
```

```ts
// pago.ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { cobrar, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { pagoClienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";
import { idDeCliente } from "../[id]";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  const parsed = pagoClienteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await cobrar(id, parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ POST: "clientes.cobrar" }, handler);
```

```ts
// ajuste.ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { ajustar, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { ajusteClienteSchema } from "@/types/clientesSchemas";
import { primerError } from "@/types/ventasSchemas";
import { idDeCliente } from "../[id]";

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  const parsed = ajusteClienteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: primerError(parsed.error) });
  try {
    return res.status(200).json(await ajustar(id, parsed.data, req.usuario.id));
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ POST: "clientes.ajustar" }, handler);
```

- [ ] **Step 6: Verificar y commit** — `npm run test:db && npx tsc --noEmit -p . 2>&1 | grep -c "error TS"` (no sube). `git add src/types/clientes.ts src/types/clientesSchemas.ts src/lib/clientes src/pages/api/clientes && git commit -m "Servicio y API de clientes: alta, edición, búsqueda, cobros, ajustes y suspensión" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 5: Enganches con ventas y caja

**Files:** Modify `src/lib/ventas/servicio.ts`, `src/types/ventasSchemas.ts`, `src/lib/caja/servicio.ts`, `src/types/caja.ts`, `src/lib/ventas/resumen.ts` (+ test); Test `src/lib/clientes/ventas.db.test.ts`

**Interfaces:**
- Consumes: `registrarCompra`, `registrarAnulacion`, `ErrorDeCliente` (Tarea 4).
- Produces: `crearVentaSchema` con `clienteId?: number`; `EstadoCaja.cobrosHoyPorMedio: { medioId: number; total: number }[]`; `DetalleCaja.cobros: { id: number; cliente: string; monto: number; fecha: string }[]`; `resumenDelDia(ventas, medios, hoy?, gastosPorMedio?, cobrosPorMedio?)`.

- [ ] **Step 1: Test unitario del resumen** — en `src/lib/ventas/resumen.test.ts`, dentro de `describe("resumenDelDia")`:

```ts
  it("suma los cobros de cuenta corriente del día a su medio", () => {
    const hoy = new Date("2026-10-11T18:00:00.000Z");
    const r = resumenDelDia([venta({ id: 1 })], medios, hoy, [], [{ medioId: 2, total: 400 }]);
    expect(r.porMedio).toEqual([
      { id: 1, nombre: "EFECTIVO", total: 1000 },
      { id: 2, nombre: "POSNET", total: 400 },
    ]);
  });
```

- [ ] **Step 2: Tests de integración** — `src/lib/clientes/ventas.db.test.ts`:

```ts
// Integración: venta a cuenta corriente, anulación, modificación y cobros en caja. npm run test:db
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { anularVenta, crearVenta, modificarVenta } from "@/lib/ventas/servicio";
import { abrirCaja, estadoActual } from "@/lib/caja/servicio";
import { cobrar, crearCliente, fichaCliente } from "./servicio";
import { mensajeLimite, MENSAJE_MOROSO, MENSAJE_SUSPENDIDO } from "./reglas";

const PREFIJO = "PRUEBA-F5V";
const ctx = { usuarioId: 0, efectivo: 0, cuenta: 0, cajasPrevias: [] as number[] };

async function cerrarCualquierAbierta() {
  await prisma.cajas.updateMany({ where: { abiertaUnica: 1 }, data: { abiertaUnica: null, cerradaEn: new Date(), esperado: 0, contado: 0, diferencia: 0, quedaParaManana: 0 } });
}

async function limpiar() {
  const clientes = (await prisma.clientes.findMany({ where: { nombre: { startsWith: PREFIJO } }, select: { id: true } })).map((c) => c.id);
  const ventas = (await prisma.ventas.findMany({ where: { detalles: { some: { productocodigo: { startsWith: PREFIJO } } } }, select: { id: true } })).map((v) => v.id);
  const cajas = (await prisma.cajas.findMany({ where: { id: { notIn: ctx.cajasPrevias } }, select: { id: true } })).map((c) => c.id);
  await prisma.movimientoscliente.deleteMany({ where: { OR: [{ clienteId: { in: clientes } }, { ventaId: { in: ventas } }] } });
  await prisma.movimientoscaja.deleteMany({ where: { OR: [{ cajaId: { in: cajas } }, { ventaId: { in: ventas } }] } });
  await prisma.movimientosstock.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.actividad.deleteMany({ where: { productoId: { startsWith: PREFIJO } } });
  await prisma.pagosventa.deleteMany({ where: { ventaId: { in: ventas } } });
  await prisma.detalledeventas.deleteMany({ where: { ventacodigo: { in: ventas } } });
  await prisma.ventas.deleteMany({ where: { id: { in: ventas } } });
  await prisma.pagosventa.updateMany({ where: { cajaId: { in: cajas } }, data: { cajaId: null } });
  await prisma.gastos.updateMany({ where: { cajaId: { in: cajas } }, data: { cajaId: null } });
  await prisma.cajas.deleteMany({ where: { id: { in: cajas } } });
  await prisma.clientes.deleteMany({ where: { id: { in: clientes } } });
  await prisma.productos.deleteMany({ where: { id: { startsWith: PREFIJO } } });
  await prisma.mediosdepago.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
  await prisma.usuarios.deleteMany({ where: { nombre: { startsWith: PREFIJO } } });
}

async function nuevoCliente(nombre: string, limite: number) {
  return (await crearCliente({ nombre: `${PREFIJO} ${nombre}`, telefono: "1", email: null, limiteCredito: limite }, ctx.usuarioId)).id;
}

function aCuenta(clienteId: number, monto: number, efectivo = 0) {
  return crearVenta(
    {
      lineas: [{ productoId: `${PREFIJO}-A`, cantidad: (monto + efectivo) / 1000, descuentoCentesimos: 0 }],
      pagos: [{ medioId: ctx.cuenta, monto }, ...(efectivo ? [{ medioId: ctx.efectivo, monto: efectivo }] : [])],
      clienteId,
    },
    ctx.usuarioId
  );
}

beforeAll(async () => {
  await cerrarCualquierAbierta();
  ctx.cajasPrevias = (await prisma.cajas.findMany({ select: { id: true } })).map((c) => c.id);
  await limpiar();
  const categoria = await prisma.categorias.findFirstOrThrow();
  const proveedor = await prisma.proveedor.findFirstOrThrow();
  await prisma.productos.create({
    data: { id: `${PREFIJO}-A`, nombre: "Prueba cuenta", categoria: categoria.id, proveedor: proveedor.id, preciocompra: 100, precioventa: 1000, stock: 10000, stockminimo: 0, tiendaonline: 0, fechamodificacion: new Date() },
  });
  ctx.efectivo = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Efectivo`, esEfectivo: true } })).id;
  ctx.cuenta = (await prisma.mediosdepago.create({ data: { nombre: `${PREFIJO} Cuenta`, esCuentaCorriente: true } })).id;
  ctx.usuarioId = (await prisma.usuarios.create({ data: { nombre: `${PREFIJO} Usuario`, rol: "EMPLEADO", claveHash: "x" } })).id;
});

beforeEach(async () => {
  await cerrarCualquierAbierta();
  const previa = ctx.cajasPrevias[0] ?? null;
  if (previa) {
    await prisma.pagosventa.updateMany({ where: { cajaId: null, medio: { esEfectivo: true } }, data: { cajaId: previa } });
    await prisma.gastos.updateMany({ where: { cajaId: null, afectaCaja: true, medio: { esEfectivo: true } }, data: { cajaId: previa } });
    await prisma.movimientoscaja.updateMany({ where: { cajaId: null }, data: { cajaId: previa } });
    await prisma.movimientoscliente.updateMany({ where: { tipo: "PAGO", cajaId: null, medio: { esEfectivo: true } }, data: { cajaId: previa } });
  }
});

afterAll(async () => {
  await cerrarCualquierAbierta();
  await limpiar();
  await prisma.$disconnect();
});

describe("venta a cuenta corriente", () => {
  it("suma la deuda, guarda el cliente en la venta y no entra a caja; la anulación la devuelve", async () => {
    const cliente = await nuevoCliente("Eva", 20000);
    const ventaId = await aCuenta(cliente, 5000, 3000);
    const venta = await prisma.ventas.findUniqueOrThrow({ where: { id: ventaId } });
    expect(venta.clienteId).toBe(cliente);
    expect((await fichaCliente(cliente)).cliente).toMatchObject({ saldo: 5000, disponible: 15000 });
    expect((await estadoActual()).pendientes.monto).toBe(3000);
    await anularVenta(ventaId, "Prueba", ctx.usuarioId);
    const ficha = await fichaCliente(cliente);
    expect(ficha.cliente.saldo).toBe(0);
    expect(ficha.movimientos.map((m) => m.tipo)).toEqual(["COMPRA", "ANULACION"]);
  });

  it("rechaza por límite, suspensión y morosidad, sin tocar el stock", async () => {
    const cliente = await nuevoCliente("Fabi", 4000);
    await expect(aCuenta(cliente, 5000)).rejects.toThrow(mensajeLimite(4000));
    await prisma.clientes.update({ where: { id: cliente }, data: { estado: "SUSPENDIDO" } });
    await expect(aCuenta(cliente, 1000)).rejects.toThrow(MENSAJE_SUSPENDIDO);
    await prisma.clientes.update({ where: { id: cliente }, data: { estado: "ACTIVO", saldo: 500, deudaDesde: new Date(Date.now() - 40 * 86400000) } });
    await expect(aCuenta(cliente, 1000)).rejects.toThrow(MENSAJE_MOROSO);
    // La primera prueba anuló su venta (devolvió el stock) y los rechazos revierten la transacción.
    expect((await prisma.productos.findUniqueOrThrow({ where: { id: `${PREFIJO}-A` } })).stock).toBe(10000);
  });

  it("sin cliente o con dos renglones de cuenta corriente da 400", async () => {
    await expect(
      crearVenta({ lineas: [{ productoId: `${PREFIJO}-A`, cantidad: 1, descuentoCentesimos: 0 }], pagos: [{ medioId: ctx.cuenta, monto: 1000 }] }, ctx.usuarioId)
    ).rejects.toMatchObject({ status: 400 });
  });

  it("no se puede modificar el renglón de cuenta corriente", async () => {
    const cliente = await nuevoCliente("Gabi", 20000);
    const ventaId = await aCuenta(cliente, 2000);
    await expect(modificarVenta(ventaId, { pagos: [{ medioId: ctx.efectivo, monto: 2000 }] }, ctx.usuarioId)).rejects.toMatchObject({ status: 409 });
  });

  it("dos ventas a cuenta simultáneas cerca del límite: pasa una sola", async () => {
    const cliente = await nuevoCliente("Hugo", 5000);
    const r = await Promise.allSettled([aCuenta(cliente, 3000), aCuenta(cliente, 3000)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await fichaCliente(cliente)).cliente.saldo).toBe(3000);
  });

  it("anular una venta a cuenta ya pagada deja saldo a favor y no queda moroso", async () => {
    const cliente = await nuevoCliente("Iris", 20000);
    const ventaId = await aCuenta(cliente, 2000);
    await cobrar(cliente, { monto: 2000, medioId: ctx.efectivo }, ctx.usuarioId);
    await anularVenta(ventaId, "Devolución", ctx.usuarioId);
    expect((await fichaCliente(cliente)).cliente).toMatchObject({ saldo: -2000, deudaDesde: null, moroso: false });
  });
});

describe("cobros y caja", () => {
  it("un cobro en efectivo sin caja queda pendiente y la apertura lo absorbe; con caja abierta suma al esperado", async () => {
    const cliente = await nuevoCliente("Juli", 20000);
    await aCuenta(cliente, 6000);
    await cobrar(cliente, { monto: 1000, medioId: ctx.efectivo }, ctx.usuarioId);
    expect((await estadoActual()).pendientes.monto).toBe(1000);
    await abrirCaja(500, ctx.usuarioId);
    expect((await estadoActual()).esperado).toBe(1500);
    await cobrar(cliente, { monto: 2000, medioId: ctx.efectivo }, ctx.usuarioId);
    const estado = await estadoActual();
    expect(estado.esperado).toBe(3500);
    // Incluye cobros de pruebas anteriores del mismo día con el mismo medio.
    expect(estado.cobrosHoyPorMedio.find((c) => c.medioId === ctx.efectivo)!.total).toBeGreaterThanOrEqual(3000);
  });
});
```

Run: `npm run test:db -- clientes` y `npx vitest run src/lib/ventas/resumen.test.ts` → FAIL.

- [ ] **Step 3: Ventas**

`src/types/ventasSchemas.ts`, en `crearVentaSchema` agregar `clienteId: z.number().int().positive().optional(),`.

`src/lib/ventas/servicio.ts`:
- Import: `import { ErrorDeCliente, registrarAnulacion, registrarCompra } from "@/lib/clientes/servicio";`
- En `crearVenta`, después de `await validarMedios(…)`:

```ts
    // Cuenta corriente: un solo renglón por venta y con cliente elegido.
    const cuentas = await tx.mediosdepago.findMany({ where: { id: { in: datos.pagos.map((p) => p.medioId) }, esCuentaCorriente: true }, select: { id: true } });
    const pagosACuenta = datos.pagos.filter((p) => cuentas.some((c) => c.id === p.medioId));
    if (pagosACuenta.length > 1) throw new ErrorDeVenta(400, "Solo puede haber un pago a cuenta corriente por venta");
    if (pagosACuenta.length === 1 && !datos.clienteId) throw new ErrorDeVenta(400, "Elegí el cliente para la cuenta corriente");
```

- En `tx.ventas.create({ data: { …`, agregar `clienteId: pagosACuenta.length === 1 ? datos.clienteId : null,`.
- Antes de `return venta.id;`:

```ts
    if (pagosACuenta.length === 1) {
      try {
        await registrarCompra(tx, { clienteId: datos.clienteId!, ventaId: venta.id, monto: pagosACuenta[0].monto, usuarioId });
      } catch (error) {
        if (error instanceof ErrorDeCliente) throw new ErrorDeVenta(error.status, error.message);
        throw error;
      }
    }
```

- En `anularVenta`, antes de `const requiereNotaCredito = …`: `await registrarAnulacion(tx, { ventaId: id, usuarioId });`
- En `modificarVenta`, dentro de `if (datos.pagos) {`, al principio:

```ts
      const cuentaIds = new Set(
        (await tx.mediosdepago.findMany({ where: { esCuentaCorriente: true }, select: { id: true } })).map((m) => m.id)
      );
      const renglonCuenta = (pagos: { medioId: number; monto: number }[]) =>
        JSON.stringify(pagos.filter((p) => cuentaIds.has(p.medioId)).map((p) => [p.medioId, p.monto]));
      if (renglonCuenta(venta.pagos) !== renglonCuenta(datos.pagos)) {
        throw new ErrorDeVenta(409, "Los pagos a cuenta corriente no se pueden modificar: anulá la venta y cargala de nuevo.");
      }
```

- [ ] **Step 4: Caja**

`src/types/caja.ts`: en `EstadoCaja` agregar `cobrosHoyPorMedio: { medioId: number; total: number }[];` y en `DetalleCaja` `cobros: { id: number; cliente: string; monto: number; fecha: string }[];`.

`src/lib/caja/servicio.ts`:
- Constante: `const COBROS_PENDIENTES = { tipo: "PAGO" as const, cajaId: null, medio: { esEfectivo: true } };`
- En `sumasDeCaja`, agregar al `Promise.all` `tx.movimientoscliente.aggregate({ _sum: { monto: true }, where: { cajaId, tipo: "PAGO" } })` y sumar `-(cobros._sum.monto ?? 0)` a `ingresos` (los pagos se guardan con monto negativo).
- En `pendientes`, agregar `tx.movimientoscliente.aggregate({ _sum: { monto: true }, _count: true, where: COBROS_PENDIENTES })`; `cantidad` suma su `_count`; `monto` suma `-(…_sum.monto ?? 0)`.
- En `abrirCaja`, junto a los otros `updateMany`: `await tx.movimientoscliente.updateMany({ where: COBROS_PENDIENTES, data: { cajaId: caja.id } });`
- Función nueva y uso en `estadoActual` (`cobrosHoyPorMedio: await cobrosHoyPorMedio(tx),`):

```ts
// Cobros de cuenta corriente de hoy (hora Argentina), por medio: suman al desglose del día.
async function cobrosHoyPorMedio(tx: Tx) {
  const hoy = diaArgentina(new Date());
  const filas = await tx.movimientoscliente.groupBy({
    by: ["medioId"],
    _sum: { monto: true },
    where: { tipo: "PAGO", medioId: { not: null }, fecha: { gte: new Date(`${hoy}T00:00:00.000-03:00`) } },
  });
  return filas.map((f) => ({ medioId: f.medioId as number, total: -(f._sum.monto ?? 0) }));
}
```

- En `detalleCaja`, consultar `tx.movimientoscliente.findMany({ where: { cajaId: id, tipo: "PAGO" }, include: { cliente: { select: { nombre: true } } }, orderBy: { fecha: "asc" } })` y devolver `cobros: cobros.map((c) => ({ id: c.id, cliente: c.cliente.nombre, monto: -c.monto, fecha: c.fecha.toISOString() }))`.

- [ ] **Step 5: Resumen** — `resumenDelDia` recibe un quinto parámetro `cobrosPorMedio: { medioId: number; total: number }[] = []` y, después de restar los gastos, `cobrosPorMedio.forEach((c) => porMedio.set(c.medioId, (porMedio.get(c.medioId) ?? 0) + c.total));`. En `useSalesPage.ts`, pasar `estadoCaja?.cobrosHoyPorMedio ?? []` como quinto argumento.

- [ ] **Step 6:** `npx vitest run && npm run test:db` → PASS (todos los archivos).

- [ ] **Step 7: Commit** — `git add src/lib/ventas src/types/ventasSchemas.ts src/lib/caja/servicio.ts src/types/caja.ts src/lib/clientes src/hooks/pages/useSalesPage.ts && git commit -m "Venta a cuenta corriente con validaciones; anulación devuelve la deuda; cobros en efectivo entran a la caja" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 6: Exportación del historial a Excel

**Files:** Modify `package.json` (dependencia), `src/lib/clientes/servicio.ts`; Create `src/pages/api/clientes/[id]/historial.xlsx.ts`; Test: agregar a `src/lib/clientes/servicio.db.test.ts`

**Interfaces:** Produces `historialXlsx(id: number, desde?: Date, hasta?: Date): Promise<Buffer>`.

- [ ] **Step 1: Dependencia** — `npm install exceljs@4.4.0` (versión fija). Verificar que `package.json` y `package-lock.json` cambiaron.

- [ ] **Step 2: Test** — en `servicio.db.test.ts` agregar `historialXlsx` al import de `./servicio`, `import ExcelJS from "exceljs";`, y:

```ts
describe("exportación", () => {
  it("una fila por movimiento con fecha, tipo, detalle, monto y saldo; rango sin movimientos da solo encabezados", async () => {
    const id = await clienteConDeuda("Exporta", 1200);
    await cobrar(id, { monto: 200, medioId: ctx.tarjeta }, ctx.usuarioId);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(await historialXlsx(id));
    const hoja = libro.getWorksheet("Historial")!;
    expect(hoja.getRow(1).values).toEqual([undefined, "Fecha", "Tipo", "Detalle", "Monto", "Saldo"]);
    expect(hoja.rowCount).toBe(3);
    expect(hoja.getRow(3).getCell(2).value).toBe("Pago");
    expect(hoja.getRow(3).getCell(4).value).toBe(-200);
    expect(hoja.getRow(3).getCell(5).value).toBe(1000);

    const vacio = new ExcelJS.Workbook();
    await vacio.xlsx.load(await historialXlsx(id, new Date("2000-01-01"), new Date("2000-01-02")));
    expect(vacio.getWorksheet("Historial")!.rowCount).toBe(1);
  });
});
```

Run → FAIL.

- [ ] **Step 3: Implementar** — en `servicio.ts`, `import ExcelJS from "exceljs";` y:

```ts
const TIPO_TEXTO = { COMPRA: "Compra", PAGO: "Pago", AJUSTE: "Ajuste", ANULACION: "Anulación" } as const;

export async function historialXlsx(id: number, desde?: Date, hasta?: Date): Promise<Buffer> {
  const ficha = await fichaCliente(id, desde, hasta);
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet("Historial");
  hoja.columns = [
    { header: "Fecha", key: "fecha", width: 20 },
    { header: "Tipo", key: "tipo", width: 12 },
    { header: "Detalle", key: "detalle", width: 60 },
    { header: "Monto", key: "monto", width: 14, style: { numFmt: '"$" #,##0;[Red]-"$" #,##0' } },
    { header: "Saldo", key: "saldo", width: 14, style: { numFmt: '"$" #,##0;[Red]-"$" #,##0' } },
  ];
  hoja.getRow(1).font = { bold: true };
  for (const m of ficha.movimientos) {
    const detalle =
      m.tipo === "COMPRA" || m.tipo === "ANULACION"
        ? `Venta N° ${m.ventaId}${m.productos ? `: ${m.productos}` : ""}`
        : m.tipo === "PAGO"
          ? `Pago con ${m.medio ?? "—"}`
          : (m.observacion ?? "");
    hoja.addRow({
      fecha: new Date(m.fecha).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" }),
      tipo: TIPO_TEXTO[m.tipo],
      detalle,
      monto: m.monto,
      saldo: m.saldoNuevo,
    });
  }
  return Buffer.from(await libro.xlsx.writeBuffer());
}
```

- [ ] **Step 4: Endpoint** — `src/pages/api/clientes/[id]/historial.xlsx.ts`:

```ts
import { NextApiResponse } from "next";
import { conPermiso, type ReqConUsuario } from "@/lib/auth/conPermiso";
import { historialXlsx, responderErrorDeCliente } from "@/lib/clientes/servicio";
import { idDeCliente } from "../[id]";

const fecha = (v: unknown, finDelDia: boolean) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T${finDelDia ? "23:59:59.999" : "00:00:00.000"}-03:00`) : undefined;

async function handler(req: ReqConUsuario, res: NextApiResponse) {
  const id = idDeCliente(req);
  if (id === null) return res.status(400).json({ error: "Cliente inválido" });
  try {
    const archivo = await historialXlsx(id, fecha(req.query.desde, false), fecha(req.query.hasta, true));
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="historial-cliente-${id}.xlsx"`);
    return res.status(200).send(archivo);
  } catch (error) {
    return responderErrorDeCliente(res, error);
  }
}

export default conPermiso({ GET: "clientes.exportar" }, handler);
```

- [ ] **Step 5:** `npm run test:db -- clientes` → PASS; `npx next build` → compila (exceljs en el servidor).
- [ ] **Step 6: Commit** — `git add package.json package-lock.json src/lib/clientes src/pages/api/clientes && git commit -m "Historial de cliente exportable a Excel (.xlsx) por rango de fechas" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 7: Cuenta corriente en el formulario de venta y en la lista

**Files:** Create `src/components/clientes/SelectorCliente.tsx`; Modify `src/hooks/useCarritoVenta.ts`, `src/components/sales/salesDialogs/FormularioVenta.tsx`, `src/types/CommonTypes.ts`, `src/lib/ventas/consultas.ts` (+ test), `src/types/ventas.ts`, `src/components/sales/SaleDetailRow.tsx`

**Interfaces:** Consumes `ClienteLectura` (Tarea 4), `validarVentaACuenta` (Tarea 2). Produces `VentaLectura.cliente: { id: number; nombre: string } | null`; `PaymentMethodsTypes.esCuentaCorriente?: boolean`; en el carrito `cliente`, `setCliente`, `errorCuenta`.

- [ ] **Step 1: Test de la lectura** — en `src/lib/ventas/consultas.test.ts`, agregar `cliente: null` al objeto `ventaVieja` y a la expectativa de `aVentaLectura`. Run → FAIL (tipo/propiedad faltante).

- [ ] **Step 2: Lectura** — `src/types/ventas.ts`: en `VentaLectura` agregar `cliente: { id: number; nombre: string } | null;`. `src/lib/ventas/consultas.ts`: en `SELECT_VENTA` agregar `cliente: { select: { id: true, nombre: true } },` y en `aVentaLectura` `cliente: v.cliente,`. Run → PASS.

- [ ] **Step 3: `src/components/clientes/SelectorCliente.tsx`**

```tsx
import { Alert, Autocomplete, Box, Chip, TextField, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import { ALERTA_MOROSA } from "@/lib/clientes/reglas";
import type { ClienteLectura } from "@/types/clientes";

export const SelectorCliente = ({ cliente, onChange, error }: { cliente: ClienteLectura | null; onChange: (c: ClienteLectura | null) => void; error: string | null }) => {
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<ClienteLectura[]>([]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/clientes?q=${encodeURIComponent(texto)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then(setOpciones)
        .catch(() => setOpciones([]));
    }, 250);
    return () => clearTimeout(t);
  }, [texto]);

  return (
    <Box display="flex" flexDirection="column" gap={1}>
      <Autocomplete
        size="small"
        options={opciones}
        value={cliente}
        filterOptions={(x) => x}
        getOptionLabel={(c) => `${c.nombre} · ${c.telefono}`}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onInputChange={(_, v) => setTexto(v)}
        onChange={(_, c) => onChange(c)}
        renderInput={(params) => <TextField {...params} label="Cliente (cuenta corriente)" />}
      />
      {cliente && (
        <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
          <Typography fontSize={13}>
            Debe {formatearPesos(cliente.saldo)} · Disponible {formatearPesos(cliente.disponible)}
          </Typography>
          {cliente.estado === "SUSPENDIDO" && <Chip size="small" color="error" label="Suspendido" />}
          {cliente.moroso && <Chip size="small" color="error" label={ALERTA_MOROSA} />}
        </Box>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Box>
  );
};
```

- [ ] **Step 4: Carrito**

`src/types/CommonTypes.ts`: `PaymentMethodsTypes` suma `esCuentaCorriente?: boolean;`.

`src/hooks/useCarritoVenta.ts`:
- Imports: `import { validarVentaACuenta } from "@/lib/clientes/reglas";` y `import type { ClienteLectura } from "@/types/clientes";` y `import type { PaymentMethodsTypes } from "@/types/CommonTypes";` (si no está).
- Firma: `export function useCarritoVenta(productos: ProductTypes[], medios: PaymentMethodsTypes[] = [])`.
- Estado: `const [cliente, setCliente] = useState<ClienteLectura | null>(null);`
- Después de `errorFactura`:

```ts
  const cuentaIds = new Set(medios.filter((m) => m.esCuentaCorriente).map((m) => Number(m.id)));
  const pagoACuenta = pagosAEnviar.find((p) => p.medioId !== null && cuentaIds.has(p.medioId));
  const errorCuenta = !pagoACuenta
    ? null
    : !cliente
      ? "Elegí el cliente para la cuenta corriente"
      : validarVentaACuenta(
          { ...cliente, deudaDesde: cliente.deudaDesde ? new Date(cliente.deudaDesde) : null, ultimoPagoEn: cliente.ultimoPagoEn ? new Date(cliente.ultimoPagoEn) : null },
          pagoACuenta.monto,
          new Date()
        );
```

- `puedeConfirmar` suma `&& !errorCuenta`.
- `datos()` suma `...(pagoACuenta && cliente ? { clienteId: cliente.id } : {}),`.
- `reset()` suma `setCliente(null);`.
- El `return` suma `cliente, setCliente, errorCuenta, hayPagoACuenta: !!pagoACuenta`.

En `AddSaleDialog.tsx`: `useCarritoVenta(products, paymentMethods)`.

- [ ] **Step 5: Formulario** — en `FormularioVenta.tsx`, `import { SelectorCliente } from "@/components/clientes/SelectorCliente";` y, después de `<SeccionPagos … />`:

```tsx
        {carrito.hayPagoACuenta && <SelectorCliente cliente={carrito.cliente} onChange={carrito.setCliente} error={carrito.errorCuenta} />}
```

- [ ] **Step 6: Lista de ventas** — en `SaleDetailRow.tsx`, debajo del texto de pagos:

```tsx
              {sale.cliente && (
                <Typography fontSize="12px" color="text.secondary">
                  Cuenta corriente: {sale.cliente.nombre}
                </Typography>
              )}
```

- [ ] **Step 7: Verificar y commit** — `npx vitest run && npx tsc --noEmit -p . 2>&1 | grep "error TS" | grep -v "validator.ts\|ModifyProductDialog"; npx eslint src/components/clientes src/hooks src/components/sales` → sin errores nuevos. `git add src/components/clientes src/hooks/useCarritoVenta.ts src/components/sales src/types src/lib/ventas/consultas.ts src/lib/ventas/consultas.test.ts && git commit -m "Venta: cuenta corriente con buscador de cliente y validación en vivo; la lista muestra el cliente" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 8: Páginas de clientes

**Files:** Create `src/app/clientes/page.tsx`, `src/app/clientes/[id]/page.tsx`, `src/components/clientes/DialogoCliente.tsx`, `DialogoPagoCliente.tsx`, `DialogoAjusteCliente.tsx`; Modify `src/components/navbar/Navbar.tsx`

- [ ] **Step 1: `DialogoCliente.tsx`** (alta y edición)

```tsx
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import type { ClienteLectura } from "@/types/clientes";

export const DialogoCliente = ({ abierto, cliente, onClose, onGuardado }: { abierto: boolean; cliente: ClienteLectura | null; onClose: () => void; onGuardado: (c: ClienteLectura) => void }) => {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [limite, setLimite] = useState("0");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setNombre(cliente?.nombre ?? "");
    setTelefono(cliente?.telefono ?? "");
    setEmail(cliente?.email ?? "");
    setLimite(String(cliente?.limiteCredito ?? 0));
  }, [abierto, cliente]);

  const guardar = async () => {
    setEnviando(true);
    const r = await fetch(cliente ? `/api/clientes/${cliente.id}` : "/api/clientes", {
      method: cliente ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, telefono, email, limiteCredito: Number(limite) }),
    });
    setEnviando(false);
    const datos = await r.json();
    if (!r.ok) return toast.error(datos.error ?? "No se pudo guardar");
    toast.success(cliente ? "Cliente actualizado" : "Cliente creado");
    onGuardado(datos);
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{cliente ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
        <TextField label="Nombre completo" required value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        <TextField label="Teléfono" required value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <TextField label="Email (opcional)" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Límite de crédito" value={limite} onChange={(e) => setLimite(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!nombre.trim() || !telefono.trim() || limite === "" || enviando} onClick={guardar}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Step 2: `DialogoPagoCliente.tsx`**

```tsx
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, TextField, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { ClienteLectura } from "@/types/clientes";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";

export const DialogoPagoCliente = ({ abierto, cliente, onClose, onHecho }: { abierto: boolean; cliente: ClienteLectura; onClose: () => void; onHecho: () => void }) => {
  const [medios, setMedios] = useState<PaymentMethodsTypes[]>([]);
  const [medioId, setMedioId] = useState("");
  const [monto, setMonto] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setMonto(String(Math.max(cliente.saldo, 0)));
    fetch("/api/paymentmethods")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: PaymentMethodsTypes[]) => {
        const validos = lista.filter((m) => !m.esCuentaCorriente);
        setMedios(validos);
        setMedioId(String(validos.find((m) => m.esEfectivo)?.id ?? validos[0]?.id ?? ""));
      })
      .catch(() => setMedios([]));
  }, [abierto, cliente.saldo]);

  const guardar = async () => {
    setEnviando(true);
    const r = await fetch(`/api/clientes/${cliente.id}/pago`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ monto: Number(monto), medioId: Number(medioId) }) });
    setEnviando(false);
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo registrar el pago");
    toast.success("Pago registrado");
    avisarCambioCaja();
    onHecho();
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Agregar pago · {cliente.nombre}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
        <Typography>Deuda: {formatearPesos(cliente.saldo)}</Typography>
        <TextField label="Monto" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} autoFocus />
        <Select size="small" value={medioId} onChange={(e) => setMedioId(String(e.target.value))}>
          {medios.map((m) => (
            <MenuItem key={m.id} value={String(m.id)}>
              {m.nombre}
            </MenuItem>
          ))}
        </Select>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!Number(monto) || !medioId || enviando} onClick={guardar}>
          Registrar pago
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Step 3: `DialogoAjusteCliente.tsx`**

```tsx
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TextField } from "@mui/material";
import React, { useState } from "react";
import { toast } from "sonner";
import type { ClienteLectura } from "@/types/clientes";

export const DialogoAjusteCliente = ({ abierto, cliente, onClose, onHecho }: { abierto: boolean; cliente: ClienteLectura; onClose: () => void; onHecho: () => void }) => {
  const [sentido, setSentido] = useState<"sumar" | "restar">("restar");
  const [monto, setMonto] = useState("");
  const [observacion, setObservacion] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cerrar = () => {
    setMonto("");
    setObservacion("");
    onClose();
  };

  const guardar = async () => {
    setEnviando(true);
    const valor = Number(monto) * (sentido === "sumar" ? 1 : -1);
    const r = await fetch(`/api/clientes/${cliente.id}/ajuste`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ monto: valor, observacion }) });
    setEnviando(false);
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo ajustar");
    toast.success("Saldo ajustado");
    onHecho();
    cerrar();
  };

  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="xs">
      <DialogTitle>Ajustar saldo · {cliente.nombre}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <RadioGroup row value={sentido} onChange={(e) => setSentido(e.target.value as "sumar" | "restar")}>
          <FormControlLabel value="restar" control={<Radio />} label="Restar deuda" />
          <FormControlLabel value="sumar" control={<Radio />} label="Sumar deuda" />
        </RadioGroup>
        <TextField label="Monto" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} />
        <TextField label="Observación" required value={observacion} onChange={(e) => setObservacion(e.target.value)} inputProps={{ maxLength: 255 }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={cerrar} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!Number(monto) || !observacion.trim() || enviando} onClick={guardar}>
          Ajustar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
```

- [ ] **Step 4: Lista — `src/app/clientes/page.tsx`**

```tsx
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Box, Button, Chip, CircularProgress, Paper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { DialogoCliente } from "@/components/clientes/DialogoCliente";
import { ALERTA_MOROSA } from "@/lib/clientes/reglas";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { ClienteLectura } from "@/types/clientes";

export default function ClientesPage() {
  const [q, setQ] = useState("");
  const [clientes, setClientes] = useState<ClienteLectura[] | null>(null);
  const [nuevo, setNuevo] = useState(false);

  const cargar = (texto: string) =>
    fetch(`/api/clientes?q=${encodeURIComponent(texto)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setClientes)
      .catch(() => setClientes([]));

  useEffect(() => {
    const t = setTimeout(() => cargar(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <Box mt={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} gap={2}>
        <Typography variant="h4">Clientes</Typography>
        <Box display="flex" gap={2}>
          <TextField size="small" label="Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button variant="contained" onClick={() => setNuevo(true)}>
            Nuevo cliente
          </Button>
        </Box>
      </Box>
      {clientes === null ? (
        <CircularProgress />
      ) : (
        <Paper sx={{ p: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Nombre</TableCell>
                <TableCell>Teléfono</TableCell>
                <TableCell align="right">Debe</TableCell>
                <TableCell align="right">Límite</TableCell>
                <TableCell align="right">Disponible</TableCell>
                <TableCell>Estado</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {clientes.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell>
                    <Link href={`/clientes/${c.id}`}>{c.nombre}</Link>
                  </TableCell>
                  <TableCell>{c.telefono}</TableCell>
                  <TableCell align="right">{formatearPesos(c.saldo)}</TableCell>
                  <TableCell align="right">{formatearPesos(c.limiteCredito)}</TableCell>
                  <TableCell align="right">{formatearPesos(c.disponible)}</TableCell>
                  <TableCell>
                    <Box display="flex" gap={0.5} flexWrap="wrap">
                      {c.estado === "SUSPENDIDO" && <Chip size="small" color="error" label="Suspendido" />}
                      {c.moroso && <Chip size="small" color="error" label={ALERTA_MOROSA} />}
                      {c.estado === "ACTIVO" && !c.moroso && <Chip size="small" variant="outlined" label="Activo" />}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
      <DialogoCliente abierto={nuevo} cliente={null} onClose={() => setNuevo(false)} onGuardado={() => cargar(q)} />
    </Box>
  );
}
```

- [ ] **Step 5: Ficha — `src/app/clientes/[id]/page.tsx`**

```tsx
"use client";

import React, { use, useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, CircularProgress, Paper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { toast } from "sonner";
import { DialogoAjusteCliente } from "@/components/clientes/DialogoAjusteCliente";
import { DialogoCliente } from "@/components/clientes/DialogoCliente";
import { DialogoPagoCliente } from "@/components/clientes/DialogoPagoCliente";
import { usePermiso } from "@/hooks/useSesion";
import { ALERTA_MOROSA } from "@/lib/clientes/reglas";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { FichaCliente } from "@/types/clientes";

const TIPO = { COMPRA: "Compra", PAGO: "Pago", AJUSTE: "Ajuste", ANULACION: "Anulación" } as const;
const diaArg = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso));

export default function FichaClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [ficha, setFicha] = useState<FichaCliente | null>(null);
  const [dialogo, setDialogo] = useState<"editar" | "pago" | "ajuste" | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const puedeAjustar = usePermiso("clientes.ajustar");
  const puedeSuspender = usePermiso("clientes.suspender");

  const cargar = useCallback(() => {
    fetch(`/api/clientes/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setFicha)
      .catch(() => setFicha(null));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const movimientos = useMemo(
    () => (ficha?.movimientos ?? []).filter((m) => (!desde || diaArg(m.fecha) >= desde) && (!hasta || diaArg(m.fecha) <= hasta)),
    [ficha, desde, hasta]
  );

  if (!ficha) return <CircularProgress sx={{ display: "block", m: "20svh auto" }} />;
  const c = ficha.cliente;

  const cambiarEstado = async () => {
    const r = await fetch(`/api/clientes/${c.id}/estado`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado: c.estado === "ACTIVO" ? "SUSPENDIDO" : "ACTIVO" }),
    });
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo cambiar el estado");
    cargar();
  };

  const q = new URLSearchParams({ ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) }).toString();

  return (
    <Box mt={2} display="flex" flexDirection="column" gap={2}>
      <Typography variant="h4">{c.nombre}</Typography>
      {c.moroso && <Alert severity="error">{ALERTA_MOROSA}</Alert>}
      {c.estado === "SUSPENDIDO" && <Alert severity="warning">Cliente suspendido: no puede comprar a cuenta corriente.</Alert>}
      <Paper sx={{ p: 2, display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
        <Typography>Teléfono: {c.telefono}</Typography>
        <Typography>Email: {c.email ?? "—"}</Typography>
        <Typography>Límite: {formatearPesos(c.limiteCredito)}</Typography>
        <Typography fontWeight={600}>Debe: {formatearPesos(c.saldo)}</Typography>
        <Typography>Disponible: {formatearPesos(c.disponible)}</Typography>
        <Box display="flex" gap={1} ml="auto">
          <Button onClick={() => setDialogo("editar")}>Editar</Button>
          <Button variant="contained" onClick={() => setDialogo("pago")} disabled={c.saldo <= 0}>
            Agregar pago
          </Button>
          {puedeAjustar && <Button onClick={() => setDialogo("ajuste")}>Ajustar saldo</Button>}
          {puedeSuspender && (
            <Button color={c.estado === "ACTIVO" ? "error" : "success"} onClick={cambiarEstado}>
              {c.estado === "ACTIVO" ? "Suspender" : "Rehabilitar"}
            </Button>
          )}
        </Box>
      </Paper>
      <Paper sx={{ p: 2 }}>
        <Box display="flex" gap={2} alignItems="center" mb={2} flexWrap="wrap">
          <Typography variant="h6">Historial</Typography>
          <TextField size="small" type="date" label="Desde" InputLabelProps={{ shrink: true }} value={desde} onChange={(e) => setDesde(e.target.value)} />
          <TextField size="small" type="date" label="Hasta" InputLabelProps={{ shrink: true }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
          <Button variant="contained" color="success" href={`/api/clientes/${c.id}/historial.xlsx${q ? `?${q}` : ""}`}>
            Descargar Historial a Excel
          </Button>
        </Box>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Fecha</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>Detalle</TableCell>
              <TableCell align="right">Monto</TableCell>
              <TableCell align="right">Saldo</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {movimientos.map((m) => (
              <TableRow key={m.id}>
                <TableCell>{new Date(m.fecha).toLocaleString("es-AR", { hourCycle: "h23" })}</TableCell>
                <TableCell>{TIPO[m.tipo]}</TableCell>
                <TableCell>
                  {m.tipo === "COMPRA" || m.tipo === "ANULACION"
                    ? `Venta N° ${m.ventaId}${m.productos ? `: ${m.productos}` : ""}`
                    : m.tipo === "PAGO"
                      ? `Pago con ${m.medio ?? "—"}`
                      : m.observacion}
                  <Typography fontSize={12} color="text.secondary">
                    {m.usuario}
                  </Typography>
                </TableCell>
                <TableCell align="right" sx={{ color: m.monto < 0 ? "success.main" : "error.main", fontWeight: 500 }}>
                  {formatearPesos(m.monto)}
                </TableCell>
                <TableCell align="right">{formatearPesos(m.saldoNuevo)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      <DialogoCliente abierto={dialogo === "editar"} cliente={c} onClose={() => setDialogo(null)} onGuardado={cargar} />
      <DialogoPagoCliente abierto={dialogo === "pago"} cliente={c} onClose={() => setDialogo(null)} onHecho={cargar} />
      <DialogoAjusteCliente abierto={dialogo === "ajuste"} cliente={c} onClose={() => setDialogo(null)} onHecho={cargar} />
    </Box>
  );
}
```

- [ ] **Step 6: Menú** — en `Navbar.tsx`: `import ContactPhoneIcon from "@mui/icons-material/ContactPhone";` y, después de "Ventas": `{ name: "Clientes", link: "/clientes", icon: <ContactPhoneIcon sx={{ width: "32px" }} />, permiso: "clientes.ver" },`

- [ ] **Step 7: Verificar y commit** — `npx tsc --noEmit -p . 2>&1 | grep "clientes\|Navbar"; npx eslint src/app/clientes src/components/clientes src/components/navbar` → sin salida. `git add src/app/clientes src/components/clientes src/components/navbar/Navbar.tsx && git commit -m "Páginas de clientes: lista con alerta de morosidad, ficha con pagos, ajustes, suspensión e historial exportable" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 9: Verificación completa

- [ ] **Step 1:** `npx vitest run && npm run test:db && npx next build` → todo PASS; borrar `.next`.
- [ ] **Step 2: Recorrido** (navegador si la extensión está conectada; si no, por HTTP con sesiones reales como en la Fase 4): alta de cliente con límite; venta mixta efectivo + cuenta; rechazos por límite, suspensión y morosidad; ficha con historial y productos; cobro en efectivo y su reflejo en la caja; ajuste y suspensión solo para dueño/gerente (empleado: 403); descarga del Excel (respuesta con `Content-Type` de xlsx); la lista de ventas muestra el cliente.
- [ ] **Step 3:** Corregir lo que aparezca (test + arreglo + commit).
- [ ] **Step 4:** Memoria `gema-fase-5-decisiones.md`: estado final.
