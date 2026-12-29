"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from "@mui/material";
import { toast } from "sonner";
import { formatearPesos } from "@/lib/ventas/calculos";
import { contarVentas, type GrupoFacturacion } from "@/lib/ventas/facturacion";
import type { SalesTypes } from "@/types/CommonTypes";

interface DatosFacturacion {
  grupos: GrupoFacturacion[];
  solicitadas: SalesTypes[];
  facturados: GrupoFacturacion[];
}

const fechaCorta = (dia: string) => {
  const [a, m, d] = dia.split("-");
  return `${d}/${m}/${a}`;
};

function TablaGrupos({ grupos, accion, onAccion, ocupado }: { grupos: GrupoFacturacion[]; accion: string; onAccion: (g: GrupoFacturacion) => void; ocupado: boolean }) {
  if (grupos.length === 0) return <Typography color="text.secondary">No hay nada para mostrar.</Typography>;
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell>Día</TableCell>
          <TableCell>Medio de pago</TableCell>
          <TableCell>Ventas</TableCell>
          <TableCell align="right">Total</TableCell>
          <TableCell />
        </TableRow>
      </TableHead>
      <TableBody>
        {grupos.map((g) => (
          <TableRow key={`${g.dia}-${g.medioId}`} hover>
            <TableCell>{fechaCorta(g.dia)}</TableCell>
            <TableCell>{g.medioNombre}</TableCell>
            <TableCell title={`N° ${g.ventaIds.join(", ")}`}>{g.cantidadVentas}</TableCell>
            <TableCell align="right">{formatearPesos(g.total)}</TableCell>
            <TableCell align="right">
              <Button size="small" variant="outlined" disabled={ocupado} onClick={() => onAccion(g)}>
                {accion}
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default function FacturacionPage() {
  const [datos, setDatos] = useState<DatosFacturacion | null>(null);
  const [pestana, setPestana] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  // Las recargas automáticas son silenciosas: un corte momentáneo no llena la pantalla de avisos.
  const cargar = useCallback(async (silenciosa = false) => {
    const r = await fetch("/api/facturacion").catch(() => null);
    if (r?.ok) setDatos(await r.json());
    else if (!silenciosa) toast.error("No se pudo cargar la facturación");
  }, []);

  useEffect(() => {
    cargar();
    // Las ventas se cargan desde otra pestaña o computadora: se actualiza al volver a esta pantalla y cada minuto.
    const alVolver = () => {
      if (document.visibilityState === "visible") cargar(true);
    };
    const t = setInterval(alVolver, 60_000);
    window.addEventListener("focus", alVolver);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", alVolver);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargar]);

  const marcar = async (pagoIds: number[], facturado: boolean, mensaje: string) => {
    setOcupado(true);
    const r = await fetch("/api/facturacion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pagoIds, facturado }),
    });
    setOcupado(false);
    if (r.ok) {
      toast.success(mensaje);
      await cargar();
    } else {
      toast.error((await r.json()).error ?? "No se pudo actualizar");
      await cargar();
    }
  };

  if (!datos) return <CircularProgress sx={{ display: "block", m: "30svh auto" }} />;

  return (
    <Box mt={2}>
      <Typography variant="h4" mb={2}>
        Facturación
      </Typography>
      <Tabs value={pestana} onChange={(_, v) => setPestana(v)} sx={{ mb: 2 }}>
        <Tab label={`Pendientes (${contarVentas(datos.grupos)})`} />
        <Tab label={`Facturas solicitadas (${datos.solicitadas.length})`} />
        <Tab label={`Facturados · 30 días (${contarVentas(datos.facturados)})`} />
      </Tabs>
      <Paper sx={{ p: 2 }}>
        {pestana === 0 && (
          <TablaGrupos
            grupos={datos.grupos}
            accion="Marcar facturado"
            ocupado={ocupado}
            onAccion={(g) => marcar(g.pagoIds, true, `${g.medioNombre} del ${fechaCorta(g.dia)} marcado como facturado`)}
          />
        )}
        {pestana === 1 &&
          (datos.solicitadas.length === 0 ? (
            <Typography color="text.secondary">
              No hay facturas solicitadas pendientes. Acá aparecen las ventas con la casilla &quot;¿El cliente solicita factura?&quot; marcada; el resto está en Pendientes.
            </Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Venta</TableCell>
                  <TableCell>Fecha</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>CUIT / razón social</TableCell>
                  <TableCell>Pagos</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {datos.solicitadas.map((v) => (
                  <TableRow key={v.id} hover>
                    <TableCell>N° {v.id}</TableCell>
                    <TableCell>{new Date(v.fecha).toLocaleString("es-AR", { hourCycle: "h23" })}</TableCell>
                    <TableCell>{v.facturaEmail}</TableCell>
                    <TableCell>{v.facturaCuitRazon ?? "—"}</TableCell>
                    <TableCell>{v.pagos.map((p) => `${p.medio.nombre} ${formatearPesos(p.monto)}`).join(" · ")}</TableCell>
                    <TableCell align="right">{formatearPesos(v.total)}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={ocupado}
                        onClick={() => marcar(v.pagos.map((p) => p.id), true, `Venta N° ${v.id} marcada como facturada`)}
                      >
                        Marcar facturada
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ))}
        {pestana === 2 && (
          <TablaGrupos
            grupos={datos.facturados}
            accion="Desmarcar"
            ocupado={ocupado}
            onAccion={(g) => marcar(g.pagoIds, false, `${g.medioNombre} del ${fechaCorta(g.dia)} vuelve a pendiente`)}
          />
        )}
      </Paper>
    </Box>
  );
}
