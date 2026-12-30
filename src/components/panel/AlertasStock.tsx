import { Box, Chip, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import React from "react";
import { TEXTO_ETIQUETA } from "@/lib/panel/calculos";
import { ETIQUETA_TIPO_MOVIMIENTO } from "@/lib/productos/stock";
import type { AlertaStock, EtiquetaAlerta } from "@/types/panel";

const COLOR: Record<EtiquetaAlerta, "error" | "warning" | "info"> = { RECURRENTE: "error", FUERA_DE_HORARIO: "warning", FALTANTE_RECUENTO: "info" };

export const AlertasStock = ({ alertas }: { alertas: AlertaStock[] }) => (
  <Paper sx={{ p: 2, overflowX: "auto" }}>
    <Typography variant="h6" mb={1}>
      Alertas de stock irregular
    </Typography>
    {alertas.length === 0 ? (
      <Typography color="text.secondary">Sin alertas en el período</Typography>
    ) : (
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Fecha y hora</TableCell>
            <TableCell>Producto</TableCell>
            <TableCell>Usuario</TableCell>
            <TableCell>Tipo</TableCell>
            <TableCell align="right">Unidades</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {alertas.map((a) => (
            <TableRow key={a.id}>
              <TableCell>{new Date(a.fecha).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" })}</TableCell>
              <TableCell>{a.producto.nombre}</TableCell>
              <TableCell>{a.usuario}</TableCell>
              <TableCell>
                <Box display="flex" gap={0.5} flexWrap="wrap" alignItems="center">
                  {a.etiquetas.map((e) => (
                    <Chip key={e} size="small" color={COLOR[e]} label={TEXTO_ETIQUETA[e]} />
                  ))}
                  <Typography fontSize={12} color="text.secondary">
                    {ETIQUETA_TIPO_MOVIMIENTO[a.tipo]}
                  </Typography>
                </Box>
              </TableCell>
              <TableCell align="right" sx={{ color: "error.main", fontWeight: 600 }}>
                −{a.unidades}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    )}
  </Paper>
);
