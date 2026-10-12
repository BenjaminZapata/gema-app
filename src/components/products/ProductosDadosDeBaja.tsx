import { Button, CircularProgress, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import React, { useCallback, useEffect, useState } from "react";
import { useAppDispatch } from "@/hooks/reduxHooks";
import { getProducts, reactivarProducto } from "@/redux/slices/productsSlice";
import type { ProductTypes } from "@/types/CommonTypes";

export const ProductosDadosDeBaja = () => {
  const dispatch = useAppDispatch();
  const [productos, setProductos] = useState<ProductTypes[] | null>(null);

  const cargar = useCallback(async () => {
    const r = await fetch("/api/products?bajas=1");
    setProductos(r.ok ? await r.json() : []);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const reactivar = async (id: string) => {
    const r = await dispatch(reactivarProducto(id));
    if (reactivarProducto.fulfilled.match(r)) {
      await cargar();
      dispatch(getProducts());
    }
  };

  if (productos === null) return <CircularProgress sx={{ display: "block", m: "20svh auto" }} />;

  return (
    <Paper sx={{ mt: 2, p: 2 }}>
      {productos.length === 0 ? (
        <Typography color="text.secondary">No hay productos dados de baja.</Typography>
      ) : (
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Código</TableCell>
              <TableCell>Nombre</TableCell>
              <TableCell align="right">Stock</TableCell>
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {productos.map((p) => (
              <TableRow key={p.id} hover>
                <TableCell>{p.id}</TableCell>
                <TableCell>{p.nombre}</TableCell>
                <TableCell align="right">{p.stock}</TableCell>
                <TableCell align="right">
                  <Button size="small" variant="outlined" onClick={() => reactivar(p.id)}>
                    Reactivar
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
};
