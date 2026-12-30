import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { validarPagos } from "@/lib/ventas/calculos";
import {
  agregarAlCarrito,
  calcularCarrito,
  cambiarCantidad as cambiarCantidadPura,
  cambiarDescuento as cambiarDescuentoPuro,
  marcarDescuentoInvalido,
  emailValido,
  FACTURA_VACIA,
  type DatosFacturaForm,
  type LineaCarrito,
  type PagoCarrito,
} from "@/lib/ventas/carrito";
import { validarVentaACuenta } from "@/lib/clientes/reglas";
import type { ClienteLectura } from "@/types/clientes";
import type { PaymentMethodsTypes, ProductTypes } from "@/types/CommonTypes";
import type { CrearVentaDatos } from "@/types/ventasSchemas";

const PAGO_INICIAL: PagoCarrito[] = [{ medioId: null, monto: 0 }];

export function useCarritoVenta(productos: ProductTypes[], medios: PaymentMethodsTypes[] = []) {
  const [lineas, setLineas] = useState<LineaCarrito[]>([]);
  const [pagos, setPagos] = useState<PagoCarrito[]>(PAGO_INICIAL);
  const [factura, setFactura] = useState<DatosFacturaForm>(FACTURA_VACIA);
  const [cliente, setCliente] = useState<ClienteLectura | null>(null);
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
  const cambiarDescuento = (productoId: string, d: number) =>
    setLineas((prev) => marcarDescuentoInvalido(cambiarDescuentoPuro(prev, productoId, d), productoId, false));
  const marcarDescuentoMal = (productoId: string) => setLineas((prev) => marcarDescuentoInvalido(prev, productoId, true));

  // Venta de total 0 (costo 0 con 100 %): no lleva pagos.
  const pagosAEnviar = calculo.total === 0 ? [] : pagos;
  const errorPagos = pagosAEnviar.some((p) => p.medioId === null)
    ? "Elegí el medio de pago"
    : validarPagos(calculo.total, pagosAEnviar.map((p) => ({ medioId: p.medioId as number, monto: p.monto })));
  const errorFactura = factura.solicita && !emailValido(factura.email) ? "Falta un email válido para la factura" : null;
  // Cuenta corriente: valida en vivo con los datos del cliente elegido; el servidor vuelve a validar con la fila bloqueada.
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
  const puedeConfirmar =
    lineas.length > 0 && !calculo.hayDebajoDelCosto && !calculo.hayDescuentoInvalido && !errorPagos && !errorFactura && !errorCuenta;

  const datos = (): CrearVentaDatos => ({
    lineas: lineas.map(({ productoId, cantidad, descuentoCentesimos }) => ({ productoId, cantidad, descuentoCentesimos })),
    pagos: pagosAEnviar.map((p) => ({ medioId: p.medioId as number, monto: p.monto })),
    ...(factura.solicita
      ? { factura: { email: factura.email.trim(), ...(factura.cuitRazon.trim() ? { cuitRazon: factura.cuitRazon.trim() } : {}) } }
      : {}),
    ...(pagoACuenta && cliente ? { clienteId: cliente.id } : {}),
  });

  const reset = () => {
    lineasRef.current = [];
    setLineas([]);
    setPagos(PAGO_INICIAL);
    setFactura(FACTURA_VACIA);
    setCliente(null);
  };

  return { calculo, pagos, setPagos, factura, setFactura, agregar, cambiarCantidad, cambiarDescuento, marcarDescuentoMal, errorPagos, errorFactura, puedeConfirmar, datos, reset, cliente, setCliente, errorCuenta, hayPagoACuenta: !!pagoACuenta };
}

export type CarritoVenta = ReturnType<typeof useCarritoVenta>;
