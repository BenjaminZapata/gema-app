// Integración contra gema_dev (npm run test:db). Crea y borra sus propios clientes, medios y usuario (prefijo PRUEBA-F5).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { MENSAJE_SUSPENDIDO } from "./reglas";
import ExcelJS from "exceljs";
import { ajustar, cambiarEstado, cobrar, crearCliente, editarCliente, fichaCliente, historialXlsx, listarClientes } from "./servicio";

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

describe("exportación", () => {
  it("una fila por movimiento con fecha, tipo, detalle, monto y saldo; rango sin movimientos da solo encabezados", async () => {
    const id = await clienteConDeuda("Exporta", 1200);
    await cobrar(id, { monto: 200, medioId: ctx.tarjeta }, ctx.usuarioId);
    const libro = new ExcelJS.Workbook();
    // exceljs tipa su propio Buffer (más viejo que el de Node).
    await libro.xlsx.load((await historialXlsx(id)) as never);
    const hoja = libro.getWorksheet("Historial")!;
    expect(hoja.getRow(1).values).toEqual([undefined, "Fecha", "Tipo", "Detalle", "Monto", "Saldo"]);
    expect(hoja.rowCount).toBe(3);
    expect(hoja.getRow(3).getCell(2).value).toBe("Pago");
    expect(hoja.getRow(3).getCell(4).value).toBe(-200);
    expect(hoja.getRow(3).getCell(5).value).toBe(1000);

    const vacio = new ExcelJS.Workbook();
    await vacio.xlsx.load((await historialXlsx(id, new Date("2000-01-01"), new Date("2000-01-02"))) as never);
    expect(vacio.getWorksheet("Historial")!.rowCount).toBe(1);
  });
});
