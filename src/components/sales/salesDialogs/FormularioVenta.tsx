import { Alert, Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import React from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import { useEstadoCaja } from "@/hooks/useEstadoCaja";
import type { CarritoVenta } from "@/hooks/useCarritoVenta";
import type { PaymentMethodsTypes, ProductTypes } from "@/types/CommonTypes";
import { BuscadorPorNombre } from "./BuscadorPorNombre";
import { CampoCodigo } from "./CampoCodigo";
import { LineaVenta } from "./LineaVenta";
import { SeccionFactura } from "./SeccionFactura";
import { SeccionPagos } from "./SeccionPagos";
import { SelectorCliente } from "@/components/clientes/SelectorCliente";

interface FormularioVentaProps {
  carrito: CarritoVenta;
  productos: ProductTypes[];
  medios: PaymentMethodsTypes[];
}

export const FormularioVenta = ({ carrito, productos, medios }: FormularioVentaProps) => {
  const { estado: caja } = useEstadoCaja();
  const efectivo = new Set(medios.filter((m) => m.esEfectivo).map((m) => Number(m.id)));
  const efectivoSinCaja = caja !== null && caja.caja === null && carrito.pagos.some((p) => p.medioId !== null && efectivo.has(p.medioId));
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
                    onDescuentoInvalido={() => carrito.marcarDescuentoMal(fila.productoId)}
                  />
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <BuscadorPorNombre productos={productos} onElegir={carrito.agregar} />
      </Box>
      <Box flex={1} display="flex" flexDirection="column" gap={2} minWidth={300}>
        {efectivoSinCaja && <Alert severity="warning">Recordatorio: No has registrado el fondo inicial de caja de hoy</Alert>}
        <Typography variant="h5">Total: {formatearPesos(total)}</Typography>
        {total > 0 && <SeccionPagos pagos={carrito.pagos} onChange={carrito.setPagos} total={total} medios={medios} />}
        {carrito.hayPagoACuenta && <SelectorCliente cliente={carrito.cliente} onChange={carrito.setCliente} error={carrito.errorCuenta} />}
        <SeccionFactura valor={carrito.factura} onChange={carrito.setFactura} />
        {(carrito.calculo.hayDescuentoInvalido || carrito.errorPagos || carrito.errorFactura) && filas.length > 0 && (
          <Typography fontSize={13} color="error.main">
            {carrito.calculo.hayDescuentoInvalido ? "Corregí el descuento marcado en rojo" : (carrito.errorPagos ?? carrito.errorFactura)}
          </Typography>
        )}
      </Box>
    </Box>
  );
};
