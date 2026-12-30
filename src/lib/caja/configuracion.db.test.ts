// Integración contra gema_dev (npm run test:db). Guarda y restaura las claves que toca.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { guardarConfiguracion, leerConfiguracion } from "./servicio";

const CLAVES = ["horaCierre", "horaApertura", "umbralBajasMes"];
let originales: { clave: string; valor: string }[] = [];

beforeAll(async () => {
  originales = await prisma.configuracion.findMany({ where: { clave: { in: CLAVES } } });
  await prisma.configuracion.deleteMany({ where: { clave: { in: CLAVES } } });
});

afterAll(async () => {
  await prisma.configuracion.deleteMany({ where: { clave: { in: CLAVES } } });
  if (originales.length) await prisma.configuracion.createMany({ data: originales });
  await prisma.$disconnect();
});

describe("configuración", () => {
  it("sin filas usa los valores por defecto", async () => {
    expect(await leerConfiguracion()).toEqual({ horaCierre: "20:30", horaApertura: "07:00", umbralBajasMes: 3 });
  });

  it("guarda cambios parciales sin pisar el resto", async () => {
    await guardarConfiguracion({ horaApertura: "08:15" });
    await guardarConfiguracion({ umbralBajasMes: 5 });
    expect(await leerConfiguracion()).toEqual({ horaCierre: "20:30", horaApertura: "08:15", umbralBajasMes: 5 });
  });

  it("rechaza apertura no anterior al cierre, horas inválidas y umbral fuera de rango", async () => {
    await expect(guardarConfiguracion({ horaApertura: "20:30" })).rejects.toMatchObject({ status: 400, message: "La apertura tiene que ser anterior al cierre" });
    await expect(guardarConfiguracion({ horaCierre: "07:00" })).rejects.toMatchObject({ status: 400, message: "La apertura tiene que ser anterior al cierre" });
    await expect(guardarConfiguracion({ horaApertura: "7:00" })).rejects.toMatchObject({ status: 400 });
    await expect(guardarConfiguracion({ umbralBajasMes: 0 })).rejects.toMatchObject({ status: 400, message: "El umbral tiene que ser un entero entre 1 y 999" });
    await expect(guardarConfiguracion({ umbralBajasMes: 1000 })).rejects.toMatchObject({ status: 400 });
    expect((await leerConfiguracion()).horaApertura).toBe("08:15");
  });
});
