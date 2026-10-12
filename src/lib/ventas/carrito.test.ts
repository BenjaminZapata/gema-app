import { describe, expect, it } from "vitest";
import { accionDeCodigo, agregarAlCarrito, buscarPorCodigo, calcularCarrito, cambiarCantidad, cambiarDescuento, emailValido, marcarDescuentoInvalido, restante } from "./carrito";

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

describe("accionDeCodigo", () => {
  it("agrega si coincide, con o sin Enter", () => {
    expect(accionDeCodigo(productos, "1001", false)).toEqual({ tipo: "agregar", producto: productos[1] });
    expect(accionDeCodigo(productos, "1001", true)).toEqual({ tipo: "agregar", producto: productos[1] });
  });
  it("al pausar sin coincidencia no avisa: el texto queda para seguir tipeando", () => {
    expect(accionDeCodigo(productos, "0703304", false)).toEqual({ tipo: "nada" });
  });
  it("con Enter y sin coincidencia avisa con el código", () => {
    expect(accionDeCodigo(productos, " 99 ", true)).toEqual({ tipo: "avisar", codigo: "99" });
    expect(accionDeCodigo(productos, "  ", true)).toEqual({ tipo: "nada" });
  });
});

describe("descuento inválido", () => {
  it("una línea con descuento inválido bloquea la venta hasta corregirlo", () => {
    const lineas = [{ productoId: "1001", cantidad: 1, descuentoCentesimos: 1500 }];
    const invalida = marcarDescuentoInvalido(lineas, "1001", true);
    expect(calcularCarrito(invalida, productos).hayDescuentoInvalido).toBe(true);
    const corregida = marcarDescuentoInvalido(cambiarDescuento(invalida, "1001", 1000), "1001", false);
    expect(calcularCarrito(corregida, productos).hayDescuentoInvalido).toBe(false);
  });
});
