"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Box, Button, Chip, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import { DialogoUsuario, type UsuarioFila } from "@/components/usuarios/DialogoUsuario";
import { usePermiso } from "@/hooks/useSesion";
import { ETIQUETA_ROL, ROLES } from "@/lib/auth/permisos";

export default function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<UsuarioFila[]>([]);
  const [dialogo, setDialogo] = useState<{ abierto: boolean; usuario: UsuarioFila | null }>({ abierto: false, usuario: null });
  const gestionaTodos = usePermiso("usuarios.gestionarTodos");

  const cargar = useCallback(async () => {
    const res = await fetch("/api/usuarios");
    if (res.ok) setUsuarios(await res.json());
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <Box p={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h4">Usuarios</Typography>
        <Button variant="contained" color="success" onClick={() => setDialogo({ abierto: true, usuario: null })}>
          Nuevo usuario
        </Button>
      </Box>
      <Table sx={{ background: "white" }}>
        <TableHead>
          <TableRow>
            <TableCell>Nombre</TableCell>
            <TableCell>Rol</TableCell>
            <TableCell>Estado</TableCell>
            <TableCell>Último ingreso</TableCell>
            <TableCell width={60} />
          </TableRow>
        </TableHead>
        <TableBody>
          {usuarios.map((u) => (
            <TableRow key={u.id}>
              <TableCell>{u.nombre}</TableCell>
              <TableCell>{ETIQUETA_ROL[u.rol]}</TableCell>
              <TableCell>
                <Chip size="small" label={u.activo ? "Activo" : "Inactivo"} color={u.activo ? "success" : "default"} />
              </TableCell>
              <TableCell>{u.ultimoLogin ? new Date(u.ultimoLogin).toLocaleString("es-AR", { hourCycle: "h23" }) : "—"}</TableCell>
              <TableCell>
                <Button size="small" onClick={() => setDialogo({ abierto: true, usuario: u })} aria-label={`Editar ${u.nombre}`}>
                  <EditIcon fontSize="small" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <DialogoUsuario
        abierto={dialogo.abierto}
        usuario={dialogo.usuario}
        rolesPermitidos={gestionaTodos ? ROLES : ["EMPLEADO"]}
        onClose={() => setDialogo({ abierto: false, usuario: null })}
        onGuardado={cargar}
      />
    </Box>
  );
}
