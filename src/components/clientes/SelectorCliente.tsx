import { Alert, Autocomplete, Box, Chip, TextField, Typography } from "@mui/material";
import React, { useEffect, useState } from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import { ALERTA_MOROSA } from "@/lib/clientes/reglas";
import type { ClienteLectura } from "@/types/clientes";

export const SelectorCliente = ({ cliente, onChange, error }: { cliente: ClienteLectura | null; onChange: (c: ClienteLectura | null) => void; error: string | null }) => {
  const [texto, setTexto] = useState("");
  const [opciones, setOpciones] = useState<ClienteLectura[]>([]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch(`/api/clientes?q=${encodeURIComponent(texto)}`)
        .then((r) => (r.ok ? r.json() : []))
        .then(setOpciones)
        .catch(() => setOpciones([]));
    }, 250);
    return () => clearTimeout(t);
  }, [texto]);

  return (
    <Box display="flex" flexDirection="column" gap={1}>
      <Autocomplete
        size="small"
        options={opciones}
        value={cliente}
        filterOptions={(x) => x}
        getOptionLabel={(c) => `${c.nombre} · ${c.telefono}`}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onInputChange={(_, v) => setTexto(v)}
        onChange={(_, c) => onChange(c)}
        renderInput={(params) => <TextField {...params} label="Cliente (cuenta corriente)" />}
      />
      {cliente && (
        <Box display="flex" gap={1} alignItems="center" flexWrap="wrap">
          <Typography fontSize={13}>
            Debe {formatearPesos(cliente.saldo)} · Disponible {formatearPesos(cliente.disponible)}
          </Typography>
          {cliente.estado === "SUSPENDIDO" && <Chip size="small" color="error" label="Suspendido" />}
          {cliente.moroso && <Chip size="small" color="error" label={ALERTA_MOROSA} />}
        </Box>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Box>
  );
};
