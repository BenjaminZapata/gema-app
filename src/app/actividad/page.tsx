"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, CircularProgress, MenuItem, Pagination, Paper, Select, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { ETIQUETA_CAMPO, type CampoAuditado } from "@/lib/productos/actividad";
import { ETIQUETA_TIPO_MOVIMIENTO } from "@/lib/productos/stock";
import type { FilaActividad, ResultadoActividad } from "@/types/productos";

const POR_PAGINA = 15;
const ACCION = { ALTA: "Alta del producto", BAJA: "Dado de baja", REACTIVACION: "Reactivado", MODIFICACION: "" } as const;

const hoyMenos = (dias: number) => {
  const d = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d);
};

function Cambio({ fila }: { fila: FilaActividad }) {
  if (fila.tipo === "stock") {
    return (
      <Typography component="span">
        {ETIQUETA_TIPO_MOVIMIENTO[fila.movimiento]}{" "}
        <Typography component="span" fontWeight={500} color={fila.cantidad < 0 ? "error.main" : "success.main"}>
          {fila.cantidad > 0 ? `+${fila.cantidad}` : fila.cantidad}
        </Typography>{" "}
        · stock {fila.stockAnterior} → {fila.stockNuevo}
        {fila.observacion ? ` · ${fila.observacion}` : ""}
      </Typography>
    );
  }
  if (fila.accion !== "MODIFICACION") return <Typography component="span">{ACCION[fila.accion]}</Typography>;
  return (
    <Typography component="span">
      {ETIQUETA_CAMPO[fila.campo as CampoAuditado] ?? fila.campo}{" "}
      <Typography component="span" fontWeight={500} color="error.main" sx={{ textDecoration: "line-through" }}>
        {fila.valorAnterior}
      </Typography>{" "}
      <Typography component="span" fontWeight={500} color="success.main">
        {fila.valorNuevo}
      </Typography>
    </Typography>
  );
}

export default function ActividadPage() {
  const [usuarios, setUsuarios] = useState<{ id: number; nombre: string }[]>([]);
  const [usuarioId, setUsuarioId] = useState("");
  const [producto, setProducto] = useState("");
  const [desde, setDesde] = useState(hoyMenos(7));
  const [hasta, setHasta] = useState(hoyMenos(0));
  const [datos, setDatos] = useState<ResultadoActividad | null>(null);
  const [pagina, setPagina] = useState(1);

  const cargar = useCallback(async () => {
    setDatos(null);
    const q = new URLSearchParams({ ...(usuarioId ? { usuarioId } : {}), ...(producto.trim() ? { producto: producto.trim() } : {}), desde, hasta });
    const r = await fetch(`/api/actividad?${q}`);
    setDatos(r.ok ? await r.json() : { filas: [], hayMas: false });
    setPagina(1);
  }, [usuarioId, producto, desde, hasta]);

  useEffect(() => {
    fetch("/api/usuarios").then((r) => (r.ok ? r.json() : [])).then(setUsuarios);
  }, []);

  useEffect(() => {
    cargar();
    // Solo la carga inicial: después se filtra con el botón.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visibles = useMemo(() => datos?.filas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA) ?? [], [datos, pagina]);

  return (
    <Box mt={2}>
      <Typography variant="h4" mb={2}>
        Actividad
      </Typography>
      <Box display="flex" gap={2} flexWrap="wrap" alignItems="center" mb={2}>
        <Select size="small" displayEmpty value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="">Todos los usuarios</MenuItem>
          {usuarios.map((u) => (
            <MenuItem key={u.id} value={String(u.id)}>
              {u.nombre}
            </MenuItem>
          ))}
        </Select>
        <TextField size="small" label="Producto (código o nombre)" value={producto} onChange={(e) => setProducto(e.target.value)} />
        <TextField size="small" type="date" label="Desde" InputLabelProps={{ shrink: true }} value={desde} onChange={(e) => setDesde(e.target.value)} />
        <TextField size="small" type="date" label="Hasta" InputLabelProps={{ shrink: true }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
        <Button variant="contained" onClick={cargar}>
          Filtrar
        </Button>
      </Box>

      {datos === null ? (
        <CircularProgress />
      ) : (
        <Paper sx={{ p: 2 }}>
          {datos.hayMas && (
            <Alert severity="info" sx={{ mb: 2 }}>
              Se muestran los 200 más recientes: acotá el filtro para ver los anteriores
            </Alert>
          )}
          {datos.filas.length === 0 ? (
            <Typography color="text.secondary">No hay actividad para ese filtro.</Typography>
          ) : (
            <>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Fecha</TableCell>
                    <TableCell>Producto</TableCell>
                    <TableCell>Cambio</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {visibles.map((f) => (
                    <TableRow key={f.clave}>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{new Date(f.fecha).toLocaleString("es-AR", { hourCycle: "h23" })}</TableCell>
                      <TableCell>
                        {f.producto.nombre}
                        <Typography fontSize={12} color="text.secondary">
                          {f.producto.id}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography component="span" fontWeight={500}>
                          {f.usuario.nombre}
                        </Typography>{" "}
                        · <Cambio fila={f} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Box display="flex" justifyContent="center" mt={2}>
                <Pagination count={Math.ceil(datos.filas.length / POR_PAGINA)} page={pagina} onChange={(_, p) => setPagina(p)} color="primary" />
              </Box>
            </>
          )}
        </Paper>
      )}
    </Box>
  );
}
