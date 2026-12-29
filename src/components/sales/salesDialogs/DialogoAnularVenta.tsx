import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import React, { useState } from "react";
import { toast } from "sonner";
import { useAppDispatch } from "@/hooks/reduxHooks";
import { AVISO_NOTA_CREDITO } from "@/lib/ventas/facturacion";
import { anularVenta } from "@/redux/slices/salesSlice";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";
import { getProducts } from "@/redux/slices/productsSlice";
import type { SalesTypes } from "@/types/CommonTypes";

interface DialogoAnularVentaProps {
  venta: SalesTypes;
  abierto: boolean;
  onClose: () => void;
}

export const DialogoAnularVenta = ({ venta, abierto, onClose }: DialogoAnularVentaProps) => {
  const dispatch = useAppDispatch();
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const facturada = venta.pagos.some((p) => p.facturado);

  const confirmar = async () => {
    setEnviando(true);
    const r = await dispatch(anularVenta({ id: venta.id, motivo: motivo.trim() }));
    setEnviando(false);
    if (anularVenta.fulfilled.match(r)) {
      if (r.payload.requiereNotaCredito) toast.warning(AVISO_NOTA_CREDITO, { duration: 10000 });
      else toast.success(`Venta N° ${venta.id} anulada`);
      setMotivo("");
      onClose();
      dispatch(getProducts());
      avisarCambioCaja();
    }
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Anular venta N° {venta.id}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {facturada && <Alert severity="warning">{AVISO_NOTA_CREDITO}</Alert>}
        <Alert severity="info">El stock de los productos vuelve al inventario y la venta deja de sumar en los totales.</Alert>
        <TextField
          label="Motivo"
          required
          multiline
          minRows={2}
          autoFocus
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          inputProps={{ maxLength: 255 }}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button color="error" variant="contained" disabled={!motivo.trim() || enviando} onClick={confirmar}>
          Anular venta
        </Button>
      </DialogActions>
    </Dialog>
  );
};
