import { Box, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import React from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { Panel } from "@/types/panel";

export const ProductosPanel = ({ destacados, top10 }: Pick<Panel, "destacados" | "top10">) => (
  <Box display="grid" gap={2} gridTemplateColumns={{ xs: "1fr", md: "1fr 2fr" }}>
    <Paper sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography variant="h6">Destacados</Typography>
      <Box>
        <Typography fontSize={13} color="text.secondary">
          #1 en unidades
        </Typography>
        <Typography fontWeight={600}>{destacados.unidades?.nombre ?? "—"}</Typography>
        {destacados.unidades && <Typography fontSize={13}>{destacados.unidades.unidades} unidades</Typography>}
      </Box>
      <Box>
        <Typography fontSize={13} color="text.secondary">
          #1 en ganancia
        </Typography>
        <Typography fontWeight={600}>{destacados.ganancia?.nombre ?? "—"}</Typography>
        {destacados.ganancia && <Typography fontSize={13}>Margen {formatearPesos(destacados.ganancia.margen)}</Typography>}
      </Box>
    </Paper>
    <Paper sx={{ p: 2, overflowX: "auto" }}>
      <Typography variant="h6" mb={1}>
        Top 10 productos con mayor ganancia
      </Typography>
      {top10.length === 0 ? (
        <Typography color="text.secondary">Sin ventas en el período</Typography>
      ) : (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Título</TableCell>
              <TableCell align="right">Unidades vendidas</TableCell>
              <TableCell align="right">Ingreso total</TableCell>
              <TableCell align="right">Margen bruto total</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {top10.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.nombre}</TableCell>
                <TableCell align="right">{p.unidades}</TableCell>
                <TableCell align="right">{formatearPesos(p.ingreso)}</TableCell>
                <TableCell align="right" sx={{ color: p.margen < 0 ? "error.main" : undefined, fontWeight: 500 }}>
                  {formatearPesos(p.margen)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Paper>
  </Box>
);
