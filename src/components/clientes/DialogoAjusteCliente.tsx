import { Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, TextField } from "@mui/material";
import React, { useState } from "react";
import { toast } from "sonner";
import type { ClienteLectura } from "@/types/clientes";

export const DialogoAjusteCliente = ({ abierto, cliente, onClose, onHecho }: { abierto: boolean; cliente: ClienteLectura; onClose: () => void; onHecho: () => void }) => {
  const [sentido, setSentido] = useState<"sumar" | "restar">("restar");
  const [monto, setMonto] = useState("");
  const [observacion, setObservacion] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cerrar = () => {
    setMonto("");
    setObservacion("");
    onClose();
  };

  const guardar = async () => {
    setEnviando(true);
    const valor = Number(monto) * (sentido === "sumar" ? 1 : -1);
    const r = await fetch(`/api/clientes/${cliente.id}/ajuste`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ monto: valor, observacion }) });
    setEnviando(false);
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo ajustar");
    toast.success("Saldo ajustado");
    onHecho();
    cerrar();
  };

  return (
    <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="xs">
      <DialogTitle>Ajustar saldo · {cliente.nombre}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <RadioGroup row value={sentido} onChange={(e) => setSentido(e.target.value as "sumar" | "restar")}>
          <FormControlLabel value="restar" control={<Radio />} label="Restar deuda" />
          <FormControlLabel value="sumar" control={<Radio />} label="Sumar deuda" />
        </RadioGroup>
        <TextField label="Monto" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} />
        <TextField label="Observación" required value={observacion} onChange={(e) => setObservacion(e.target.value)} inputProps={{ maxLength: 255 }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={cerrar} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!Number(monto) || !observacion.trim() || enviando} onClick={guardar}>
          Ajustar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
