"use client";

import React, { useEffect, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField } from "@mui/material";
import { puede, tipoDeClave, type Rol } from "@/lib/auth/permisos";
import { TecladoPin } from "./TecladoPin";

interface DialogoClaveProps {
  usuario: { id: number; nombre: string; rol: Rol } | null;
  onClose: () => void;
}

export const DialogoClave = ({ usuario, onClose }: DialogoClaveProps) => {
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    setClave("");
    setError(null);
  }, [usuario]);

  if (!usuario) return null;
  const esPin = tipoDeClave(usuario.rol) === "pin";

  const ingresar = async () => {
    if (!clave || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuarioId: usuario.id, clave }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo ingresar");
        setClave("");
        return;
      }
      window.location.href = puede(data.rol, "panel.ver") ? "/" : "/ventas";
    } catch {
      setError("No se pudo conectar con el servidor");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{usuario.nombre}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        {esPin ? (
          <TecladoPin valor={clave} onChange={setClave} onConfirmar={ingresar} />
        ) : (
          <TextField
            autoFocus
            fullWidth
            type="password"
            label="Contraseña"
            variant="standard"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") ingresar();
            }}
          />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={ingresar} disabled={!clave || enviando}>
          Ingresar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
