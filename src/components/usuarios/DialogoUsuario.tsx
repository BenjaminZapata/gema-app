"use client";

import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
} from "@mui/material";
import { ETIQUETA_ROL, tipoDeClave, type Rol } from "@/lib/auth/permisos";

export interface UsuarioFila {
  id: number;
  nombre: string;
  rol: Rol;
  activo: boolean;
  creado: string;
  ultimoLogin: string | null;
}

interface DialogoUsuarioProps {
  abierto: boolean;
  usuario: UsuarioFila | null; // null = nuevo
  rolesPermitidos: readonly Rol[];
  onClose: () => void;
  onGuardado: () => void;
}

export const DialogoUsuario = ({ abierto, usuario, rolesPermitidos, onClose, onGuardado }: DialogoUsuarioProps) => {
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState<Rol>("EMPLEADO");
  const [clave, setClave] = useState("");
  const [activo, setActivo] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setNombre(usuario?.nombre ?? "");
    setRol(usuario?.rol ?? "EMPLEADO");
    setActivo(usuario?.activo ?? true);
    setClave("");
    setError(null);
  }, [abierto, usuario]);

  const esPin = tipoDeClave(rol) === "pin";
  const etiquetaClave = esPin ? "PIN (4 a 6 números)" : "Contraseña (mínimo 8 caracteres)";

  const guardar = async () => {
    if (!usuario && !clave) {
      setError("La clave es obligatoria para un usuario nuevo");
      return;
    }
    const res = await fetch(usuario ? `/api/usuarios/${usuario.id}` : "/api/usuarios", {
      method: usuario ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(usuario ? { nombre, rol, activo, ...(clave ? { clave } : {}) } : { nombre, rol, clave }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "No se pudo guardar");
      return;
    }
    onGuardado();
    onClose();
  };

  return (
    <Dialog open={abierto} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{usuario ? "Editar usuario" : "Nuevo usuario"}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Nombre" variant="standard" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <FormControl variant="standard">
          <InputLabel id="rol-usuario-label">Rol</InputLabel>
          <Select labelId="rol-usuario-label" value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
            {rolesPermitidos.map((r) => (
              <MenuItem key={r} value={r}>
                {ETIQUETA_ROL[r]}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          type="password"
          label={etiquetaClave}
          helperText={usuario ? "Dejar vacío para no cambiarla" : undefined}
          variant="standard"
          value={clave}
          onChange={(e) => setClave(esPin ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value)}
          inputProps={esPin ? { inputMode: "numeric" } : undefined}
        />
        {usuario && (
          <FormControlLabel control={<Switch checked={activo} onChange={(e) => setActivo(e.target.checked)} />} label="Activo" />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={guardar} disabled={!nombre.trim()}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
};
