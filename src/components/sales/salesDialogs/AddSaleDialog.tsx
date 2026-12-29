import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import { useCarritoVenta } from "@/hooks/useCarritoVenta";
import { formatearPesos } from "@/lib/ventas/calculos";
import { addSale } from "@/redux/slices/salesSlice";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";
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
  const carrito = useCarritoVenta(products, paymentMethods);

  const confirmar = async () => {
    setEnviando(true);
    const resultado = await dispatch(addSale(carrito.datos()));
    setEnviando(false);
    if (addSale.fulfilled.match(resultado)) {
      carrito.reset();
      setAbierto(false);
      setVentaRegistrada(resultado.payload.id);
      dispatch(getProducts());
      avisarCambioCaja();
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
