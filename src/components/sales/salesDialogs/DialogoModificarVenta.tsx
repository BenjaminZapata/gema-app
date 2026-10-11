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
