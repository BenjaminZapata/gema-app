import { Add, Close } from "@mui/icons-material";
import { Box, Button, IconButton, MenuItem, Select, TextField, Typography } from "@mui/material";
import React from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import { restante, type PagoCarrito } from "@/lib/ventas/carrito";
import type { PaymentMethodsTypes } from "@/types/CommonTypes";

interface SeccionPagosProps {
  pagos: PagoCarrito[];
  onChange: (pagos: PagoCarrito[]) => void;
  total: number;
  medios: PaymentMethodsTypes[];
  deshabilitado?: boolean;
}

export const SeccionPagos = ({ pagos, onChange, total, medios, deshabilitado = false }: SeccionPagosProps) => {
  const falta = restante(total, pagos);
  const cambiar = (indice: number, cambio: Partial<PagoCarrito>) =>
    onChange(pagos.map((p, i) => (i === indice ? { ...p, ...cambio } : p)));
  const usados = new Set(pagos.map((p) => p.medioId));

  return (
    <Box display="flex" flexDirection="column" gap={1}>
      <Typography fontWeight={600}>Cobro</Typography>
      {pagos.map((pago, i) => (
        <Box key={i} display="flex" gap={1} alignItems="center">
          <Select
            size="small"
            displayEmpty
            disabled={deshabilitado}
            value={pago.medioId ?? ""}
            onChange={(e) => cambiar(i, { medioId: Number(e.target.value) })}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="" disabled>
              Medio de pago
            </MenuItem>
            {medios.map((m) => (
              <MenuItem key={m.id} value={Number(m.id)} disabled={usados.has(Number(m.id)) && pago.medioId !== Number(m.id)}>
                {m.nombre}
              </MenuItem>
            ))}
          </Select>
          <TextField
            size="small"
            label="Monto"
            disabled={deshabilitado}
            value={pago.monto || ""}
            onChange={(e) => cambiar(i, { monto: Number(e.target.value.replace(/\D/g, "")) })}
            inputProps={{ inputMode: "numeric" }}
            sx={{ width: 130 }}
          />
          {pagos.length > 1 && (
            <IconButton size="small" aria-label="Quitar pago" disabled={deshabilitado} onClick={() => onChange(pagos.filter((_, j) => j !== i))}>
              <Close fontSize="small" />
            </IconButton>
          )}
        </Box>
      ))}
      <Box display="flex" justifyContent="space-between" alignItems="center">
        <Button
          size="small"
          startIcon={<Add />}
          disabled={deshabilitado || pagos.length >= medios.length}
          onClick={() => onChange([...pagos, { medioId: null, monto: Math.max(falta, 0) }])}
        >
          Agregar pago
        </Button>
        <Typography fontSize={14} color={falta === 0 ? "success.main" : "error.main"}>
          {falta > 0 ? `Resta cubrir ${formatearPesos(falta)}` : falta < 0 ? `Sobran ${formatearPesos(-falta)}` : "Pagos completos"}
        </Typography>
      </Box>
    </Box>
  );
};
