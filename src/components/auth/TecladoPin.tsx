"use client";

import React, { useEffect, useRef } from "react";
import { Box, Button, TextField } from "@mui/material";
import BackspaceIcon from "@mui/icons-material/Backspace";

const LARGO_MAXIMO = 6;

interface TecladoPinProps {
  valor: string;
  onChange: (valor: string) => void;
  onConfirmar: () => void;
}

export const TecladoPin = ({ valor, onChange, onConfirmar }: TecladoPinProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const agregar = (digito: string) => {
    if (valor.length < LARGO_MAXIMO) onChange(valor + digito);
    inputRef.current?.focus();
  };

  const estiloTecla = { height: 56, fontSize: 20 };

  return (
    <Box display="flex" flexDirection="column" gap={2} alignItems="center">
      <TextField
        inputRef={inputRef}
        type="password"
        label="PIN"
        variant="standard"
        value={valor}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, LARGO_MAXIMO))}
        onKeyDown={(e) => {
          if (e.key === "Enter") onConfirmar();
        }}
        inputProps={{ inputMode: "numeric", style: { textAlign: "center", letterSpacing: "0.5em", fontSize: 24 } }}
      />
      <Box display="grid" gridTemplateColumns="repeat(3, 64px)" gap={1}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Button key={d} variant="outlined" sx={estiloTecla} onClick={() => agregar(d)}>
            {d}
          </Button>
        ))}
        <Box />
        <Button variant="outlined" sx={estiloTecla} onClick={() => agregar("0")}>
          0
        </Button>
        <Button variant="outlined" sx={estiloTecla} aria-label="Borrar" onClick={() => onChange(valor.slice(0, -1))}>
          <BackspaceIcon />
        </Button>
      </Box>
    </Box>
  );
};
