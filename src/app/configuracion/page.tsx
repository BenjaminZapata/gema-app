"use client";

import React, { useEffect, useState } from "react";
import { Box, Button, Paper, TextField, Typography } from "@mui/material";
import { toast } from "sonner";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";

const HORA = /^\d{2}:\d{2}$/;

export default function ConfiguracionPage() {
  const [cierre, setCierre] = useState("");
  const [apertura, setApertura] = useState("");
  const [umbral, setUmbral] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    fetch("/api/configuracion")
      .then((r) => r.json())
      .then((d) => {
        setCierre(d.horaCierre ?? "");
        setApertura(d.horaApertura ?? "");
        setUmbral(String(d.umbralBajasMes ?? ""));
      })
      .catch(() => toast.error("No se pudo cargar la configuración"));
  }, []);

  const guardar = async () => {
    setGuardando(true);
    const r = await fetch("/api/configuracion", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ horaCierre: cierre, horaApertura: apertura, umbralBajasMes: Number(umbral) }),
    });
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
      <Paper sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
        <TextField label="Hora de cierre de caja" type="time" value={cierre} onChange={(e) => setCierre(e.target.value)} InputLabelProps={{ shrink: true }} />
        <TextField
          label="Hora de apertura"
          type="time"
          value={apertura}
          onChange={(e) => setApertura(e.target.value)}
          InputLabelProps={{ shrink: true }}
          helperText="Las bajas de stock fuera del horario de apertura a cierre generan alerta en el panel"
        />
        <TextField
          label="Umbral de bajas de stock por mes"
          value={umbral}
          onChange={(e) => setUmbral(e.target.value.replace(/\D/g, ""))}
          inputProps={{ inputMode: "numeric" }}
          helperText="Alerta cuando un producto suma más unidades restadas a mano en el mes"
        />
        <Button variant="contained" disabled={!HORA.test(cierre) || !HORA.test(apertura) || !umbral || guardando} onClick={guardar} sx={{ alignSelf: "flex-start" }}>
          Guardar
        </Button>
      </Paper>
    </Box>
  );
}
