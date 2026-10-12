"use client";

import React, { useEffect, useState } from "react";
import { Box, Button, Paper, TextField, Typography } from "@mui/material";
import { toast } from "sonner";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";

export default function ConfiguracionPage() {
  const [hora, setHora] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/configuracion").then((r) => r.json()).then((d) => setHora(d.horaCierre ?? "")).catch(() => toast.error("No se pudo cargar la configuración"));
  }, []);

  const guardar = async () => {
    setGuardando(true);
    const r = await fetch("/api/configuracion", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ horaCierre: hora }) });
    setGuardando(false);
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo guardar");
    toast.success("Configuración guardada");
    avisarCambioCaja();
  };

  return (
    <Box mt={2} maxWidth={480}>
      <Typography variant="h4" mb={2}>
        Configuración
      </Typography>
      <Paper sx={{ p: 2, display: "flex", gap: 2, alignItems: "center" }}>
        <TextField label="Hora de cierre de caja" type="time" value={hora} onChange={(e) => setHora(e.target.value)} InputLabelProps={{ shrink: true }} />
        <Button variant="contained" disabled={!/^\d{2}:\d{2}$/.test(hora) || guardando} onClick={guardar}>
          Guardar
        </Button>
      </Paper>
    </Box>
  );
}
