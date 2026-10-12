import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { EstadoCaja } from "@/types/caja";

export const DialogoAbrirCaja = ({ abierto, onClose, estado }: { abierto: boolean; onClose: () => void; estado: EstadoCaja }) => {
  const [fondo, setFondo] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (abierto) setFondo(String(estado.fondoPropuesto));
  }, [abierto, estado.fondoPropuesto]);

  const abrir = async () => {
    setEnviando(true);
    const r = await fetch("/api/caja/abrir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fondoInicial: Number(fondo) }) });
    setEnviando(false);
    const datos = await r.json();
    if (!r.ok) return toast.error(datos.error ?? "No se pudo abrir la caja");
    toast.success("Caja abierta");
    avisarCambioCaja();
    onClose();
  };

  const pendiente = estado.pendientes.monto;
  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Abrir caja</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
        <TextField autoFocus label="Fondo inicial" value={fondo} onChange={(e) => setFondo(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} />
        {estado.pendientes.cantidad > 0 && (
          <Alert severity="info">
            Se registraron {formatearPesos(pendiente)} en efectivo antes de la apertura. Estos {formatearPesos(pendiente)} se sumarán automáticamente a la caja del día
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={fondo === "" || enviando} onClick={abrir}>
          Abrir caja
        </Button>
      </DialogActions>
    </Dialog>
  );
};
