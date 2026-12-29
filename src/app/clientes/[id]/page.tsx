"use client";

import React, { use, useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Box, Button, CircularProgress, Paper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { toast } from "sonner";
import { DialogoAjusteCliente } from "@/components/clientes/DialogoAjusteCliente";
import { DialogoCliente } from "@/components/clientes/DialogoCliente";
import { DialogoPagoCliente } from "@/components/clientes/DialogoPagoCliente";
import { usePermiso } from "@/hooks/useSesion";
import { ALERTA_MOROSA } from "@/lib/clientes/reglas";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { FichaCliente } from "@/types/clientes";

const TIPO = { COMPRA: "Compra", PAGO: "Pago", AJUSTE: "Ajuste", ANULACION: "Anulación" } as const;
const diaArg = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(iso));

export default function FichaClientePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [ficha, setFicha] = useState<FichaCliente | null>(null);
  const [dialogo, setDialogo] = useState<"editar" | "pago" | "ajuste" | null>(null);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const puedeAjustar = usePermiso("clientes.ajustar");
  const puedeSuspender = usePermiso("clientes.suspender");

  const cargar = useCallback(() => {
    fetch(`/api/clientes/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setFicha)
      .catch(() => setFicha(null));
  }, [id]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const movimientos = useMemo(
    () => (ficha?.movimientos ?? []).filter((m) => (!desde || diaArg(m.fecha) >= desde) && (!hasta || diaArg(m.fecha) <= hasta)),
    [ficha, desde, hasta]
  );

  if (!ficha) return <CircularProgress sx={{ display: "block", m: "20svh auto" }} />;
  const c = ficha.cliente;

  const cambiarEstado = async () => {
    const r = await fetch(`/api/clientes/${c.id}/estado`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado: c.estado === "ACTIVO" ? "SUSPENDIDO" : "ACTIVO" }),
    });
    if (!r.ok) return toast.error((await r.json()).error ?? "No se pudo cambiar el estado");
    cargar();
  };

  const q = new URLSearchParams({ ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}) }).toString();

  return (
    <Box mt={2} display="flex" flexDirection="column" gap={2}>
      <Typography variant="h4">{c.nombre}</Typography>
      {c.moroso && <Alert severity="error">{ALERTA_MOROSA}</Alert>}
      {c.estado === "SUSPENDIDO" && <Alert severity="warning">Cliente suspendido: no puede comprar a cuenta corriente.</Alert>}
      <Paper sx={{ p: 2, display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
        <Typography>Teléfono: {c.telefono}</Typography>
        <Typography>Email: {c.email ?? "—"}</Typography>
        <Typography>Límite: {formatearPesos(c.limiteCredito)}</Typography>
        <Typography fontWeight={600}>Debe: {formatearPesos(c.saldo)}</Typography>
        <Typography>Disponible: {formatearPesos(c.disponible)}</Typography>
        <Box display="flex" gap={1} ml="auto">
          <Button onClick={() => setDialogo("editar")}>Editar</Button>
          <Button variant="contained" onClick={() => setDialogo("pago")} disabled={c.saldo <= 0}>
            Agregar pago
          </Button>
          {puedeAjustar && <Button onClick={() => setDialogo("ajuste")}>Ajustar saldo</Button>}
          {puedeSuspender && (
            <Button color={c.estado === "ACTIVO" ? "error" : "success"} onClick={cambiarEstado}>
              {c.estado === "ACTIVO" ? "Suspender" : "Rehabilitar"}
            </Button>
          )}
        </Box>
      </Paper>
      <Paper sx={{ p: 2 }}>
        <Box display="flex" gap={2} alignItems="center" mb={2} flexWrap="wrap">
          <Typography variant="h6">Historial</Typography>
          <TextField size="small" type="date" label="Desde" InputLabelProps={{ shrink: true }} value={desde} onChange={(e) => setDesde(e.target.value)} />
          <TextField size="small" type="date" label="Hasta" InputLabelProps={{ shrink: true }} value={hasta} onChange={(e) => setHasta(e.target.value)} />
          <Button variant="contained" color="success" href={`/api/clientes/${c.id}/historial.xlsx${q ? `?${q}` : ""}`}>
            Descargar Historial a Excel
          </Button>
        </Box>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Fecha</TableCell>
              <TableCell>Tipo</TableCell>
              <TableCell>Detalle</TableCell>
              <TableCell align="right">Monto</TableCell>
              <TableCell align="right">Saldo</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {movimientos.map((m) => (
              <TableRow key={m.id}>
                <TableCell>{new Date(m.fecha).toLocaleString("es-AR", { hourCycle: "h23" })}</TableCell>
                <TableCell>{TIPO[m.tipo]}</TableCell>
                <TableCell>
                  {m.tipo === "COMPRA" || m.tipo === "ANULACION"
                    ? `Venta N° ${m.ventaId}${m.productos ? `: ${m.productos}` : ""}`
                    : m.tipo === "PAGO"
                      ? `Pago con ${m.medio ?? "—"}`
                      : m.observacion}
                  <Typography fontSize={12} color="text.secondary">
                    {m.usuario}
                  </Typography>
                </TableCell>
                <TableCell align="right" sx={{ color: m.monto < 0 ? "success.main" : "error.main", fontWeight: 500 }}>
                  {formatearPesos(m.monto)}
                </TableCell>
                <TableCell align="right">{formatearPesos(m.saldoNuevo)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
      <DialogoCliente abierto={dialogo === "editar"} cliente={c} onClose={() => setDialogo(null)} onGuardado={cargar} />
      <DialogoPagoCliente abierto={dialogo === "pago"} cliente={c} onClose={() => setDialogo(null)} onHecho={cargar} />
      <DialogoAjusteCliente abierto={dialogo === "ajuste"} cliente={c} onClose={() => setDialogo(null)} onHecho={cargar} />
    </Box>
  );
}
