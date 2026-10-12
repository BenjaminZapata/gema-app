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
        <Typography variant="h5">Total: {formatearPesos(total)}</Typography>
        {total > 0 && <SeccionPagos pagos={carrito.pagos} onChange={carrito.setPagos} total={total} medios={medios} />}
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
