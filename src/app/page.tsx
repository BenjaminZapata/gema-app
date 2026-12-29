"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Alert, Box, CircularProgress, Typography } from "@mui/material";
import { AlertasStock } from "@/components/panel/AlertasStock";
import { FiltrosPanel, type RangoTexto } from "@/components/panel/FiltrosPanel";
import { ProductosPanel } from "@/components/panel/ProductosPanel";
import { TarjetasKpi } from "@/components/panel/TarjetasKpi";
import { preajuste } from "@/lib/panel/calculos";
import { diaArgentina } from "@/lib/ventas/facturacion";
import type { Panel } from "@/types/panel";

export default function HomePage() {
  const [rangoInicial] = useState<RangoTexto>(() => preajuste("MES", diaArgentina(new Date())));
  const [rango, setRango] = useState<RangoTexto>(rangoInicial);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const filtrar = useCallback(async (r: RangoTexto) => {
    setCargando(true);
    setError(null);
    try {
      const resp = await fetch(`/api/panel?desde=${encodeURIComponent(r.desde)}&hasta=${encodeURIComponent(r.hasta)}`);
      const datos = await resp.json();
      if (resp.ok) setPanel(datos);
      else setError(datos.error ?? "No se pudo cargar el panel");
    } catch {
      setError("No se pudo cargar el panel");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    filtrar(rangoInicial);
  }, [filtrar, rangoInicial]);

  return (
    <Box mt={2} display="flex" flexDirection="column" gap={2}>
      <Typography variant="h4">Panel</Typography>
      <FiltrosPanel rango={rango} onChange={setRango} onFiltrar={filtrar} cargando={cargando} />
      {error && <Alert severity="error">{error}</Alert>}
      {cargando && !panel && <CircularProgress sx={{ alignSelf: "center", my: 6 }} />}
      {panel && (
        <Box display="flex" flexDirection="column" gap={2} sx={{ opacity: cargando ? 0.5 : 1 }}>
          <TarjetasKpi kpis={panel.kpis} />
          <ProductosPanel destacados={panel.destacados} top10={panel.top10} />
          <AlertasStock alertas={panel.alertas} />
        </Box>
      )}
    </Box>
  );
}
