import { Close } from "@mui/icons-material";
import { Box, Divider, Drawer, FormControl, IconButton, InputLabel, MenuItem, Select, Typography } from "@mui/material";
import React from "react";
import { BarChartComponent } from "@/components/commons/BarChartComponent";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { EstadoCaja } from "@/types/caja";

interface PanelResumenProps {
  abierto: boolean;
  onClose: () => void;
  caja: EstadoCaja | null;
  resumenHoy: { total: number; porMedio: { id: number; nombre: string; total: number }[] };
  monthsToShow: number;
  setMonthsToShow: (n: number) => void;
  barChartData: Record<string, unknown>[];
  barChartSeries: { dataKey: string; label: string; stack: string; valueFormatter: (v: number | string | null) => string }[];
  barChartMonthTotals: Record<string, number>;
}

// Persistente y sin fondo oscuro: no bloquea la lista mientras está abierto.
export const PanelResumen = ({
  abierto,
  onClose,
  caja,
  resumenHoy,
  monthsToShow,
  setMonthsToShow,
  barChartData,
  barChartSeries,
  barChartMonthTotals,
}: PanelResumenProps) => (
  <Drawer variant="persistent" anchor="right" open={abierto} PaperProps={{ sx: { width: 460, p: 2, boxShadow: 6 } }}>
    <Box display="flex" justifyContent="space-between" alignItems="center">
      <Typography variant="h5">Resumen</Typography>
      <IconButton aria-label="Cerrar resumen" onClick={onClose}>
        <Close />
      </IconButton>
    </Box>
    <Divider sx={{ my: 1 }} />
    <Typography variant="h6">Total del día: {formatearPesos(resumenHoy.total)}</Typography>
    <Box ml={2} mb={2}>
      {resumenHoy.porMedio.length === 0 ? (
        <Typography color="text.secondary">Todavía no hay ventas hoy</Typography>
      ) : (
        resumenHoy.porMedio.map((m) => (
          <Typography key={m.id} color="text.secondary" fontWeight={500}>
            {m.nombre}: {formatearPesos(m.total)}
          </Typography>
        ))
      )}
    </Box>
    <Typography variant="subtitle1" fontWeight={600}>
      Caja
    </Typography>
    <Box ml={2} mb={2}>
      <Typography color="text.secondary" fontWeight={500}>
        {caja?.esperado !== null && caja?.esperado !== undefined ? `Efectivo esperado: ${formatearPesos(caja.esperado)}` : "Caja cerrada"}
      </Typography>
      {caja && caja.pendientes.cantidad > 0 && (
        <Typography color="warning.main" fontWeight={500}>
          Pendiente de conciliación: {formatearPesos(caja.pendientes.monto)}
        </Typography>
      )}
    </Box>
    <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap" mb={2}>
      <Typography variant="subtitle1">Ingresos por método de pago</Typography>
      <FormControl size="small" sx={{ minWidth: 160 }}>
        <InputLabel id="resumen-meses-label">Meses</InputLabel>
        <Select labelId="resumen-meses-label" value={String(monthsToShow)} label="Meses" onChange={(e) => setMonthsToShow(Number(e.target.value))}>
          {[1, 3, 6, 9, 12].map((n) => (
            <MenuItem key={n} value={n}>
              {n === 1 ? "Último mes" : `Últimos ${n} meses`}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    </Box>
    {barChartSeries.length > 0 && (
      <BarChartComponent
        width={420}
        height={340}
        data={barChartData}
        xAxis={[
          {
            dataKey: "month",
            valueFormatter: (value: string, context: { location: string }) =>
              context.location === "tooltip"
                ? `Total ${String(value).split(" ")[0]}: ${formatearPesos(barChartMonthTotals[String(value)] ?? 0)}`
                : String(value),
          },
        ]}
        yAxis={[{ min: 0, width: 40 }]}
        series={barChartSeries}
        slotProps={{ tooltip: { trigger: "axis", sort: "desc" } }}
      />
    )}
  </Drawer>
);
