"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Edit, Visibility } from "@mui/icons-material";
import { Box, Button, Chip, CircularProgress, IconButton, Paper, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography } from "@mui/material";
import { DialogoCliente } from "@/components/clientes/DialogoCliente";
import { ALERTA_MOROSA } from "@/lib/clientes/reglas";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { ClienteLectura } from "@/types/clientes";

export default function ClientesPage() {
  const [q, setQ] = useState("");
  const [clientes, setClientes] = useState<ClienteLectura[] | null>(null);
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState<ClienteLectura | null>(null);

  const cargar = (texto: string) =>
    fetch(`/api/clientes?q=${encodeURIComponent(texto)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setClientes)
      .catch(() => setClientes([]));

  useEffect(() => {
    const t = setTimeout(() => cargar(q), 250);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <Box mt={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2} gap={2}>
        <Typography variant="h4">Clientes</Typography>
        <Box display="flex" gap={2}>
          <TextField size="small" label="Buscar por nombre o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
          <Button variant="contained" onClick={() => setNuevo(true)}>
            Nuevo cliente
          </Button>
        </Box>
      </Box>
      {clientes === null ? (
        <CircularProgress />
      ) : (
        <Paper sx={{ p: 2 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Nombre</TableCell>
                <TableCell>Teléfono</TableCell>
                <TableCell align="right">Debe</TableCell>
                <TableCell align="right">Límite</TableCell>
                <TableCell align="right">Disponible</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell align="center">Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {clientes.map((c) => (
                <TableRow key={c.id} hover>
                  <TableCell>{c.nombre}</TableCell>
                  <TableCell>{c.telefono}</TableCell>
                  <TableCell align="right">{formatearPesos(c.saldo)}</TableCell>
                  <TableCell align="right">{formatearPesos(c.limiteCredito)}</TableCell>
                  <TableCell align="right">{formatearPesos(c.disponible)}</TableCell>
                  <TableCell>
                    <Box display="flex" gap={0.5} flexWrap="wrap">
                      {c.estado === "SUSPENDIDO" && <Chip size="small" color="error" label="Suspendido" />}
                      {c.moroso && <Chip size="small" color="error" label={ALERTA_MOROSA} />}
                      {c.estado === "ACTIVO" && !c.moroso && <Chip size="small" variant="outlined" label="Activo" />}
                    </Box>
                  </TableCell>
                  <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>
                    <Tooltip disableInteractive title="Editar cliente">
                      <IconButton size="small" color="primary" aria-label={`Editar a ${c.nombre}`} onClick={() => setEditando(c)}>
                        <Edit />
                      </IconButton>
                    </Tooltip>
                    <Tooltip disableInteractive title="Ver ficha: pagos e historial">
                      <IconButton size="small" component={Link} href={`/clientes/${c.id}`} aria-label={`Ver la ficha de ${c.nombre}`}>
                        <Visibility />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      )}
      <DialogoCliente
        abierto={nuevo || editando !== null}
        cliente={editando}
        onClose={() => {
          setNuevo(false);
          setEditando(null);
        }}
        onGuardado={() => cargar(q)}
      />
    </Box>
  );
}
