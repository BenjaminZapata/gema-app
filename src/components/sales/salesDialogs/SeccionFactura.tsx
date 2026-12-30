import { Box, Checkbox, FormControlLabel, TextField } from "@mui/material";
import React from "react";
import { emailValido, type DatosFacturaForm } from "@/lib/ventas/carrito";

interface SeccionFacturaProps {
  valor: DatosFacturaForm;
  onChange: (valor: DatosFacturaForm) => void;
  deshabilitado?: boolean;
}

export const SeccionFactura = ({ valor, onChange, deshabilitado = false }: SeccionFacturaProps) => (
  <Box display="flex" flexDirection="column" gap={1}>
    <FormControlLabel
      control={
        <Checkbox
          checked={valor.solicita}
          disabled={deshabilitado}
          onChange={(e) => onChange({ ...valor, solicita: e.target.checked })}
        />
      }
      label="¿El cliente solicita factura?"
    />
    {valor.solicita && (
      <>
        <TextField
          size="small"
          label="Email"
          required
          disabled={deshabilitado}
          value={valor.email}
          onChange={(e) => onChange({ ...valor, email: e.target.value })}
          error={valor.email !== "" && !emailValido(valor.email)}
          helperText={valor.email !== "" && !emailValido(valor.email) ? "Email inválido" : " "}
        />
        <TextField
          size="small"
          label="CUIT o razón social (opcional)"
          disabled={deshabilitado}
          value={valor.cuitRazon}
          onChange={(e) => onChange({ ...valor, cuitRazon: e.target.value })}
        />
      </>
    )}
  </Box>
);
