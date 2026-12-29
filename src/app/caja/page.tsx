"use client";

import React, { useEffect, useState } from "react";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { formatearPesos } from "@/lib/ventas/calculos";
import { textoCobros } from "@/lib/caja/calculos";
import type { CajaResumen, DetalleCaja } from "@/types/caja";

const fecha = (iso: string | null) => (iso ? new Date(iso).toLocaleString("es-AR", { hourCycle: "h23", dateStyle: "short", timeStyle: "short" }) : "—");
const pesos = (n: number | null) => (n === null ? "—" : formatearPesos(n));
const colorDiferencia = (d: number | null) => (d === null || d === 0 ? "text.primary" : d < 0 ? "error.main" : "warning.main");
const TIPO = { INGRESO: "Ingreso", RETIRO: "Retiro", RETIRO_CIERRE: "Retiro al cerrar", DEVOLUCION: "Devolución" } as Record<string, string>;

function Detalle({ id, onClose }: { id: number; onClose: () => void }) {
  const [d, setD] = useState<DetalleCaja | null>(null);
  useEffect(() => {
    fetch(`/api/caja/${id}`).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null));
  }, [id]);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>Caja N° {id}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {!d ? (
          <CircularProgress />
        ) : (
          <>
            <Typography>
              Apertura: {fecha(d.abiertaEn)} · {d.abiertaPor ?? "Sistema"} · fondo {formatearPesos(d.fondoInicial)}
              {d.ajusteApertura !== 0 && ` (ajuste de apertura ${formatearPesos(d.ajusteApertura)})`}
            </Typography>
            <Typography>
              Cierre: {fecha(d.cerradaEn)} · {d.cerradaPor ?? "—"} · esperado {pesos(d.esperado)} · contado {pesos(d.contado)} ·{" "}
              <Typography component="span" color={colorDiferencia(d.diferencia)} fontWeight={500}>
                diferencia {pesos(d.diferencia)}
              </Typography>
              {d.motivoDiferencia && ` · ${d.motivoDiferencia}`}
            </Typography>
            {d.desglosePorDia.length > 1 && (
              <Typography>
                Ventas en efectivo por día:{" "}
                {d.desglosePorDia.map((x) => `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)} ${formatearPesos(x.total)}`).join(" · ")}
              </Typography>
            )}
            <Typography variant="h6">Movimientos</Typography>
            <Table size="small">
              <TableBody>
                {d.movimientos.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{fecha(m.fecha)}</TableCell>
                    <TableCell>{TIPO[m.tipo] ?? m.tipo}</TableCell>
                    <TableCell align="right">{formatearPesos(m.monto)}</TableCell>
                    <TableCell>{m.usuario}</TableCell>
                    <TableCell>{m.motivo}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Typography variant="h6">Ventas en efectivo ({d.ventas.length})</Typography>
            <Typography color="text.secondary">
              {d.ventas.slice(0, 60).map((v) => `N° ${v.ventaId} ${formatearPesos(v.monto)}${v.anulada ? " (anulada)" : ""}`).join(" · ")}
              {d.ventas.length > 60 && " …"}
            </Typography>
            <Typography variant="h6">Gastos que descontaron</Typography>
            <Typography color="text.secondary">{d.gastos.length === 0 ? "Ninguno" : d.gastos.map((g) => `${g.nombre} ${formatearPesos(g.total)}`).join(" · ")}</Typography>
            <Typography variant="h6">Cobros de cuenta corriente ({d.cobros.length})</Typography>
            <Typography color="text.secondary">{textoCobros(d.cobros)}</Typography>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function CajaPage() {
  const [cajas, setCajas] = useState<CajaResumen[] | null>(null);
  const [detalle, setDetalle] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/caja/historial").then((r) => (r.ok ? r.json() : [])).then(setCajas).catch(() => setCajas([]));
  }, []);

  return (
    <Box mt={2}>
      <Typography variant="h4" mb={2}>
        Caja
      </Typography>
      {cajas === null ? (
        <CircularProgress />
      ) : (
        <Paper sx={{ p: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Apertura</TableCell>
                <TableCell>Cierre</TableCell>
                <TableCell align="right">Esperado</TableCell>
                <TableCell align="right">Contado</TableCell>
                <TableCell align="right">Diferencia</TableCell>
                <TableCell>Motivo</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {cajas.map((c) => (
                <TableRow key={c.id} hover sx={{ cursor: "pointer" }} onClick={() => setDetalle(c.id)}>
                  <TableCell>
                    {fecha(c.abiertaEn)}
                    <Typography fontSize={12} color="text.secondary">
                      {c.abiertaPor ?? "Sistema"} · fondo {formatearPesos(c.fondoInicial)}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {c.cerradaEn ? fecha(c.cerradaEn) : <Typography color="success.main" fontWeight={600}>Abierta</Typography>}
                    {c.cerradaPor && (
                      <Typography fontSize={12} color="text.secondary">
                        {c.cerradaPor}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right">{pesos(c.esperado)}</TableCell>
                  <TableCell align="right">{pesos(c.contado)}</TableCell>
                  <TableCell align="right" sx={{ color: colorDiferencia(c.diferencia), fontWeight: 500 }}>
                    {pesos(c.diferencia)}
                  </TableCell>
                  <TableCell>{c.motivoDiferencia ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
      {detalle !== null && <Detalle id={detalle} onClose={() => setDetalle(null)} />}
    </Box>
  );
}
