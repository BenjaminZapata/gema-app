import { Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import type { ClienteLectura } from "@/types/clientes";

export const DialogoCliente = ({ abierto, cliente, onClose, onGuardado }: { abierto: boolean; cliente: ClienteLectura | null; onClose: () => void; onGuardado: (c: ClienteLectura) => void }) => {
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [limite, setLimite] = useState("0");
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    setNombre(cliente?.nombre ?? "");
    setTelefono(cliente?.telefono ?? "");
    setEmail(cliente?.email ?? "");
    setLimite(String(cliente?.limiteCredito ?? 0));
  }, [abierto, cliente]);

  const guardar = async () => {
    setEnviando(true);
    const r = await fetch(cliente ? `/api/clientes/${cliente.id}` : "/api/clientes", {
      method: cliente ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre, telefono, email, limiteCredito: Number(limite) }),
    });
    setEnviando(false);
    const datos = await r.json();
    if (!r.ok) return toast.error(datos.error ?? "No se pudo guardar");
    toast.success(cliente ? "Cliente actualizado" : "Cliente creado");
    onGuardado(datos);
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{cliente ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
        <TextField label="Nombre completo" required value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
        <TextField label="Teléfono" required value={telefono} onChange={(e) => setTelefono(e.target.value)} />
        <TextField label="Email (opcional)" value={email} onChange={(e) => setEmail(e.target.value)} />
        <TextField label="Límite de crédito" value={limite} onChange={(e) => setLimite(e.target.value.replace(/\D/g, ""))} inputProps={{ inputMode: "numeric" }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" disabled={!nombre.trim() || !telefono.trim() || limite === "" || enviando} onClick={guardar}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
