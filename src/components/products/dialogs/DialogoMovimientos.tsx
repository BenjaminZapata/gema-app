import { History } from "@mui/icons-material";
import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import React, { useEffect, useState } from "react";
import { ETIQUETA_TIPO_MOVIMIENTO } from "@/lib/productos/stock";
import type { ProductTypes } from "@/types/CommonTypes";
import type { MovimientoLectura } from "@/types/productos";
import { ProductRowButton } from "../ProductRowButton";

export const DialogoMovimientos = ({ producto }: { producto: ProductTypes }) => {
  const [abierto, setAbierto] = useState(false);
  const [movimientos, setMovimientos] = useState<MovimientoLectura[] | null>(null);

  useEffect(() => {
    if (!abierto) return;
    setMovimientos(null);
    fetch(`/api/products/${encodeURIComponent(producto.id)}/movimientos`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setMovimientos);
  }, [abierto, producto.id]);

  return (
    <>
      <Tooltip disableInteractive title="Movimientos de stock">
        <ProductRowButton variant="contained" color="inherit" onClick={() => setAbierto(true)}>
          <History />
        </ProductRowButton>
      </Tooltip>
      <Dialog open={abierto} onClose={() => setAbierto(false)} fullWidth maxWidth="md">
        <DialogTitle>Movimientos · {producto.nombre}</DialogTitle>
        <DialogContent>
          {movimientos === null ? (
            <CircularProgress />
          ) : movimientos.length === 0 ? (
            <Typography color="text.secondary">Todavía no hay movimientos registrados.</Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Fecha</TableCell>
                  <TableCell>Tipo</TableCell>
                  <TableCell align="right">Cantidad</TableCell>
                  <TableCell align="right">Stock</TableCell>
                  <TableCell>Usuario</TableCell>
                  <TableCell>Detalle</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {movimientos.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{new Date(m.fecha).toLocaleString("es-AR", { hourCycle: "h23" })}</TableCell>
                    <TableCell>{ETIQUETA_TIPO_MOVIMIENTO[m.tipo]}</TableCell>
                    <TableCell align="right" sx={{ color: m.cantidad < 0 ? "error.main" : "success.main", fontWeight: 500 }}>
                      {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                    </TableCell>
                    <TableCell align="right">{m.stockNuevo}</TableCell>
                    <TableCell>{m.usuario.nombre}</TableCell>
                    <TableCell>{[m.ventaId ? `Venta N° ${m.ventaId}` : null, m.observacion].filter(Boolean).join(" · ")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAbierto(false)}>Cerrar</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
