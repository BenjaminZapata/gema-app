import { Box, Button, ButtonGroup, TextField } from "@mui/material";
import React from "react";
import { preajuste, type Preajuste } from "@/lib/panel/calculos";
import { diaArgentina } from "@/lib/ventas/facturacion";

export type RangoTexto = { desde: string; hasta: string };

const BOTONES: [Preajuste, string][] = [
  ["HOY", "Hoy"],
  ["SEMANA", "Esta semana"],
  ["MES", "Mes actual"],
  ["ULTIMOS_30", "Últimos 30 días"],
];

export const FiltrosPanel = ({ rango, onChange, onFiltrar, cargando }: { rango: RangoTexto; onChange: (r: RangoTexto) => void; onFiltrar: (r: RangoTexto) => void; cargando: boolean }) => (
  <Box display="flex" gap={2} flexWrap="wrap" alignItems="center">
    <TextField size="small" type="date" label="Desde" InputLabelProps={{ shrink: true }} value={rango.desde} onChange={(e) => onChange({ ...rango, desde: e.target.value })} />
    <TextField size="small" type="date" label="Hasta" InputLabelProps={{ shrink: true }} value={rango.hasta} onChange={(e) => onChange({ ...rango, hasta: e.target.value })} />
    <Button variant="contained" disabled={cargando || !rango.desde || !rango.hasta} onClick={() => onFiltrar(rango)}>
      Filtrar
    </Button>
    <ButtonGroup size="small" variant="outlined" disabled={cargando}>
      {BOTONES.map(([p, texto]) => (
        <Button
          key={p}
          onClick={() => {
            const r = preajuste(p, diaArgentina(new Date()));
            onChange(r);
            onFiltrar(r);
          }}
        >
          {texto}
        </Button>
      ))}
    </ButtonGroup>
  </Box>
);
