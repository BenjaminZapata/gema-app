import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TextField } from "@mui/material";
import React, { useState } from "react";
import { toast } from "sonner";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";

export const DialogoMovimientoCaja = ({ abierto, onClose }: { abierto: boolean; onClose: () => void }) => {
  const [tipo, setTipo] = useState<"RETIRO" | "INGRESO">("RETIRO");
  const [monto, setMonto] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cerrar = () => {
    setMonto("");
    setMotivo("");
    setTipo("RETIRO");
    onClose();
  };

  const guardar = async () => {
    setEnviando(true);
    const r = await fetch("/api/caja/movimiento", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo, monto: Number(monto), motivo: motivo.trim() }) });
    setEnviando(false);
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo registrar");
    toast.success(tipo === "RETIRO" ? "Retiro registrado" : "Ingreso registrado");
    avisarCambioCaja();
    cerrar();
  };

  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="xs">
      <DialogTitle>Retiro / Ingreso de efectivo</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <RadioGroup row value={tipo} onChange={(e) => setTipo(e.target.value as "RETIRO" | "INGRESO")}>
          <FormControlLabel value="RETIRO" control={<Radio />} label="Retiro" />
          <FormControlLabel value="INGRESO" control={<Radio />} label="Ingreso" />
        </RadioGroup>
        <TextField autoFocus label="Monto" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} />
        <TextField label="Motivo" required value={motivo} onChange={(e) => setMotivo(e.target.value)} inputProps={{ maxLength: 255 }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={cerrar} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!Number(monto) || !motivo.trim() || enviando} onClick={guardar}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
