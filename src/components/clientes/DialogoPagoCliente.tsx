import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Select, TextField, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { ClienteLectura } from "@/types/clientes";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";

export const DialogoPagoCliente = ({ abierto, cliente, onClose, onHecho }: { abierto: boolean; cliente: ClienteLectura; onClose: () => void; onHecho: () => void }) => {
  const [medios, setMedios] = useState<PaymentMethodsTypes[]>([]);
  const [medioId, setMedioId] = useState("");
  const [monto, setMonto] = useState("");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setMonto(String(Math.max(cliente.saldo, 0)));
    fetch("/api/paymentmethods")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: PaymentMethodsTypes[]) => {
        const validos = lista.filter((m) => !m.esCuentaCorriente);
        setMedios(validos);
        setMedioId(String(validos.find((m) => m.esEfectivo)?.id ?? validos[0]?.id ?? ""));
      })
      .catch(() => setMedios([]));
  }, [abierto, cliente.saldo]);

  const guardar = async () => {
    setEnviando(true);
    const r = await fetch(`/api/clientes/${cliente.id}/pago`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ monto: Number(monto), medioId: Number(medioId) }) });
    setEnviando(false);
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo registrar el pago");
    toast.success("Pago registrado");
    avisarCambioCaja();
    onHecho();
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>Agregar pago · {cliente.nombre}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
        <Typography>Deuda: {formatearPesos(cliente.saldo)}</Typography>
        <TextField label="Monto" value={monto} onChange={(e) => setMonto(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} autoFocus />
        <Select size="small" value={medioId} onChange={(e) => setMedioId(String(e.target.value))}>
          {medios.map((m) => (
            <MenuItem key={m.id} value={String(m.id)}>
              {m.nombre}
            </MenuItem>
          ))}
        </Select>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!Number(monto) || !medioId || enviando} onClick={guardar}>
          Registrar pago
        </Button>
      </DialogActions>
    </Dialog>
  );
};
