"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { toast } from "sonner";
import { tipoDeClave, type Rol } from "@/lib/auth/permisos";

interface DialogoCambiarClaveProps {
  abierto: boolean;
  rol: Rol;
  onClose: () => void;
}

export const DialogoCambiarClave = ({ abierto, rol, onClose }: DialogoCambiarClaveProps) => {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const etiqueta = tipoDeClave(rol) === "pin" ? "PIN" : "contraseña";

  useEffect(() => {
    if (abierto) {
      setActual("");
      setNueva("");
      setConfirmacion("");
      setError(null);
    }
  }, [abierto]);

  const guardar = async () => {
    if (nueva !== confirmacion) {
      setError(`El ${etiqueta} nuevo no coincide con la confirmación`);
      return;
    }
    const res = await fetch("/api/usuarios/yo/clave", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ claveActual: actual, claveNueva: nueva }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "No se pudo cambiar la clave");
      return;
    }
    toast.success("Clave actualizada");
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Cambiar mi {etiqueta}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField type="password" label={`${etiqueta} actual`} variant="standard" value={actual} onChange={(e) => setActual(e.target.value)} />
        <TextField type="password" label={`${etiqueta} nuevo`} variant="standard" value={nueva} onChange={(e) => setNueva(e.target.value)} />
        <TextField type="password" label={`Repetir ${etiqueta} nuevo`} variant="standard" value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={guardar} disabled={!actual || !nueva}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
