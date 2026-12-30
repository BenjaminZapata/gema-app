"use client";

import React, { useEffect, useState } from "react";
import { Alert, Box, Button, Paper, TextField, Typography } from "@mui/material";

export default function SetupPage() {
  const [nombre, setNombre] = useState("");
  const [clave, setClave] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    fetch("/api/auth/setup")
      .then((r) => r.json())
      .then((d) => {
        if (!d.necesitaSetup) window.location.href = "/login";
      })
      .catch(() => {});
  }, []);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clave !== confirmacion) {
      setError("Las contraseñas no coinciden");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre, clave }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "No se pudo crear el usuario");
        return;
      }
      window.location.href = "/";
    } catch {
      setError("No se pudo conectar con el servidor");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Box minHeight="100vh" display="flex" alignItems="center" justifyContent="center" sx={{ background: "whitesmoke" }}>
      <Paper component="form" onSubmit={enviar} sx={{ p: 4, width: 380, display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography variant="h5">Configuración inicial</Typography>
        <Typography variant="body2" color="text.secondary">
          Creá el usuario del dueño. Esta pantalla aparece una sola vez.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField required label="Nombre" variant="standard" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        <TextField
          required
          type="password"
          label="Contraseña (mínimo 8 caracteres)"
          variant="standard"
          value={clave}
          onChange={(e) => setClave(e.target.value)}
        />
        <TextField
          required
          type="password"
          label="Repetir contraseña"
          variant="standard"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
        />
        <Button type="submit" variant="contained" disabled={enviando}>
          Crear dueño
        </Button>
      </Paper>
    </Box>
  );
}
