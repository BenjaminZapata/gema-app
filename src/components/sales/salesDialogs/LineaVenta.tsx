import { Add, Delete, Percent, Remove } from "@mui/icons-material";
import { Box, IconButton, TableCell, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import { centesimosATexto, formatearPesos, MENSAJE_DEBAJO_COSTO, porcentajeACentesimos } from "@/lib/ventas/calculos";
import type { FilaCarrito } from "@/lib/ventas/carrito";

interface LineaVentaProps {
  fila: FilaCarrito;
  stock: number;
  onCantidad: (cantidad: number) => void;
  onDescuento: (centesimos: number) => void;
  onDescuentoInvalido: () => void;
}

export const LineaVenta = ({ fila, stock, onCantidad, onDescuento, onDescuentoInvalido }: LineaVentaProps) => {
  const [editandoDescuento, setEditandoDescuento] = useState(fila.descuentoCentesimos > 0);
  const [textoDescuento, setTextoDescuento] = useState(
    fila.descuentoCentesimos ? String(fila.descuentoCentesimos / 100).replace(".", ",") : ""
  );
  const [errorDescuento, setErrorDescuento] = useState<string | null>(null);

  const escribirDescuento = (texto: string) => {
    setTextoDescuento(texto);
    const centesimos = porcentajeACentesimos(texto);
    if (centesimos === null) {
      setErrorDescuento("Entre 0,01 y 100");
      onDescuentoInvalido();
      return;
    }
    setErrorDescuento(null);
    onDescuento(centesimos);
  };

  return (
    <>
      <TableRow hover>
        <TableCell>{fila.productoId}</TableCell>
        <TableCell>{fila.nombre}</TableCell>
        <TableCell>
          <Box display="flex" alignItems="center" gap={0.5}>
            <IconButton size="small" aria-label="Restar uno" onClick={() => onCantidad(fila.cantidad - 1)}>
              <Remove fontSize="small" />
            </IconButton>
            <TextField
              size="small"
              value={fila.cantidad}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/\D/g, ""));
                if (n >= 1) onCantidad(Math.min(n, stock));
              }}
              inputProps={{ inputMode: "numeric", style: { textAlign: "center", width: 36 } }}
            />
            <IconButton size="small" aria-label="Sumar uno" disabled={fila.cantidad >= stock} onClick={() => onCantidad(fila.cantidad + 1)}>
              <Add fontSize="small" />
            </IconButton>
          </Box>
        </TableCell>
        <TableCell>{formatearPesos(fila.precioLista)}</TableCell>
        <TableCell>
          {editandoDescuento ? (
            <TextField
              size="small"
              autoFocus
              value={textoDescuento}
              onChange={(e) => escribirDescuento(e.target.value)}
              error={!!errorDescuento}
              helperText={errorDescuento ?? " "}
              InputProps={{ endAdornment: "%" }}
              inputProps={{ inputMode: "decimal", style: { width: 56 } }}
            />
          ) : (
            <Tooltip title="Aplicar descuento">
              <IconButton size="small" aria-label="Aplicar descuento" onClick={() => setEditandoDescuento(true)}>
                <Percent fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </TableCell>
        <TableCell>
          <Typography fontWeight={600}>{formatearPesos(fila.subtotal)}</Typography>
          {fila.descontado > 0 && (
            <Typography fontSize={12} color="success.main">
              −{formatearPesos(fila.descontado)} ({centesimosATexto(fila.descuentoCentesimos)})
            </Typography>
          )}
        </TableCell>
        <TableCell>
          <IconButton size="small" aria-label="Quitar producto" onClick={() => onCantidad(0)}>
            <Delete fontSize="small" />
          </IconButton>
        </TableCell>
      </TableRow>
      {fila.debajoDelCosto && (
        <TableRow>
          <TableCell colSpan={7} sx={{ color: "error.main", borderBottom: "none", pt: 0 }}>
            {MENSAJE_DEBAJO_COSTO}
          </TableCell>
        </TableRow>
      )}
    </>
  );
};
