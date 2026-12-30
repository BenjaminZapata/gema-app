import { Box, Paper, Typography } from "@mui/material";
import React from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { Kpis } from "@/types/panel";

const Tarjeta = ({ titulo, valor, detalle, color }: { titulo: string; valor: string; detalle?: string; color?: string }) => (
  <Paper sx={{ p: 2 }}>
    <Typography fontSize={13} color="text.secondary">
      {titulo}
    </Typography>
    <Typography variant="h5" fontWeight={600} color={color}>
      {valor}
    </Typography>
    {detalle && (
      <Typography fontSize={13} color="text.secondary">
        {detalle}
      </Typography>
    )}
  </Paper>
);

export const TarjetasKpi = ({ kpis }: { kpis: Kpis }) => (
  <Box display="grid" gap={2} gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(5, 1fr)" }}>
    <Tarjeta titulo="Ventas totales (cobrado)" valor={formatearPesos(kpis.ventasTotales)} />
    <Tarjeta titulo="Gastos totales" valor={formatearPesos(kpis.gastosTotales)} />
    <Tarjeta
      titulo="Ganancia neta"
      valor={formatearPesos(kpis.gananciaNeta)}
      color={kpis.gananciaNeta < 0 ? "error.main" : undefined}
      detalle={`Costo de lo vendido: ${formatearPesos(kpis.costoVendido)}`}
    />
    <Tarjeta titulo="Ticket promedio" valor={formatearPesos(kpis.ticketPromedio)} detalle={`${kpis.cantidadVentas} ventas`} />
    <Tarjeta
      titulo="Medio de pago líder"
      valor={kpis.medioLider?.nombre ?? "Sin cobros"}
      detalle={kpis.medioLider ? `${kpis.medioLider.porcentaje} % · ${formatearPesos(kpis.medioLider.monto)}` : undefined}
    />
  </Box>
);
