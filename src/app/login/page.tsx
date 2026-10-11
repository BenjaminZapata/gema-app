"use client";

import React, { useEffect, useState } from "react";
import { Box, Card, CardActionArea, CircularProgress, Typography } from "@mui/material";
import PersonIcon from "@mui/icons-material/Person";
import { DialogoClave } from "@/components/auth/DialogoClave";
import { ETIQUETA_ROL, type Rol } from "@/lib/auth/permisos";

interface UsuarioPublico {
  id: number;
  nombre: string;
  rol: Rol;
}

export default function LoginPage() {
  const [usuarios, setUsuarios] = useState<UsuarioPublico[] | null>(null);
  const [seleccionado, setSeleccionado] = useState<UsuarioPublico | null>(null);

  useEffect(() => {
    const cargar = async () => {
      const setup = await fetch("/api/auth/setup").then((r) => r.json());
      if (setup.necesitaSetup) {
        window.location.href = "/setup";
        return;
      }
      const lista = await fetch("/api/auth/usuarios").then((r) => r.json());
      setUsuarios(Array.isArray(lista) ? lista : []);
    };
    cargar().catch(() => setUsuarios([]));
  }, []);

  return (
    <Box
      minHeight="100vh"
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      gap={4}
      p={3}
      sx={{ background: "whitesmoke" }}
    >
      <Typography variant="h4">¿Quién está atendiendo?</Typography>
      {usuarios === null ? (
        <CircularProgress />
      ) : (
        <Box
          display="grid"
          gridTemplateColumns="repeat(auto-fill, 180px)"
          gap={2}
          width="100%"
          maxWidth={800}
          justifyContent="center"
        >
          {usuarios.map((u) => (
            <Card key={u.id} variant="outlined">
              <CardActionArea
                onClick={() => setSeleccionado(u)}
                sx={{ p: 3, display: "flex", flexDirection: "column", gap: 1 }}
              >
                <PersonIcon sx={{ fontSize: 48 }} />
                <Typography variant="h6" textAlign="center">
                  {u.nombre}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {ETIQUETA_ROL[u.rol]}
                </Typography>
              </CardActionArea>
            </Card>
          ))}
        </Box>
      )}
      <DialogoClave usuario={seleccionado} onClose={() => setSeleccionado(null)} />
    </Box>
  );
}
