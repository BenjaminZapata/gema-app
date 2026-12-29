import { describe, expect, it } from "vitest";
import { PERMISOS, puede, tipoDeClave, type Accion, type Rol } from "./permisos";

const ROLES_ORDEN: Rol[] = ["DUENO", "GERENTE", "EMPLEADO"];

// [DUENO, GERENTE, EMPLEADO], copiado de la tabla 4.1 del spec
const ESPERADO: Record<Accion, [boolean, boolean, boolean]> = {
  "sesion.usar": [true, true, true],
  "catalogo.leer": [true, true, true],
  "catalogo.editar": [true, true, false],
  "productos.leer": [true, true, true],
  "productos.editar": [true, true, true],
  "productos.baja": [true, true, true],
  "productos.aumentoMasivo": [true, true, false],
  "stock.ajustar": [true, true, true],
  "stock.ingresar": [true, true, true],
  "stock.verMovimientos": [true, true, false],
  "actividad.ver": [true, false, false],
  "caja.operar": [true, true, true],
  "caja.historial": [true, true, true],
  "clientes.ver": [true, true, true],
  "clientes.editar": [true, true, true],
  "clientes.cobrar": [true, true, true],
  "clientes.exportar": [true, true, true],
  "clientes.suspender": [true, true, false],
  "clientes.ajustar": [true, true, false],
  "ventas.leer": [true, true, true],
  "ventas.crear": [true, true, true],
  "ventas.anular": [true, true, true],
  "ventas.modificar": [true, true, true],
  "ventas.facturar": [true, true, true],
  "gastos.leer": [true, true, true],
  "gastos.crear": [true, true, true],
  "gastos.editar": [true, true, true],
  "gastos.eliminar": [true, true, true],
  "gastos.sueldos": [true, true, false],
  "gastos.verTodos": [true, true, false],
  "panel.ver": [true, true, false],
  "usuarios.gestionarEmpleados": [true, true, false],
  "usuarios.gestionarTodos": [true, false, false],
  "filtros.porUsuario": [true, false, false],
  "configuracion.editar": [true, false, false],
};

describe("puede", () => {
  for (const [accion, valores] of Object.entries(ESPERADO) as [Accion, boolean[]][]) {
    ROLES_ORDEN.forEach((rol, i) => {
      it(`${rol} ${valores[i] ? "puede" : "no puede"} ${accion}`, () => {
        expect(puede(rol, accion)).toBe(valores[i]);
      });
    });
  }

  it("la tabla de la prueba cubre todas las acciones definidas", () => {
    expect(Object.keys(ESPERADO).sort()).toEqual(Object.keys(PERMISOS).sort());
  });

  it("sin rol no puede nada", () => {
    expect(puede(null, "ventas.leer")).toBe(false);
    expect(puede(undefined, "sesion.usar")).toBe(false);
  });
});

describe("tipoDeClave", () => {
  it("el dueño usa contraseña y el resto PIN", () => {
    expect(tipoDeClave("DUENO")).toBe("contrasena");
    expect(tipoDeClave("GERENTE")).toBe("pin");
    expect(tipoDeClave("EMPLEADO")).toBe("pin");
  });
});
