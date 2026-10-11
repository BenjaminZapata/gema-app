import { Box, Typography } from "@mui/material";
import React from "react";
import { centesimosATexto, formatearPesos } from "@/lib/ventas/calculos";
import type { SaleDetailTypes } from "@/types/CommonTypes";

export const SaleProductDetail = ({ detail, isModal = false }: { detail: SaleDetailTypes; isModal?: boolean }) => (
  <Box display="flex" justifyContent="space-between" gap={1} px={isModal ? 1 : 0} py={isModal ? 0.5 : 0}>
    <Box display="flex" gap={1}>
      <Typography fontSize="13px">{detail.nombre}</Typography>
      <Typography fontSize="13px">x{detail.cantidad}</Typography>
    </Box>
    <Box textAlign="right">
      <Typography fontSize="13px">{formatearPesos(detail.subtotal)}</Typography>
      {detail.descuentoCentesimos > 0 && (
        <Typography fontSize="11px" color="success.main">
          {centesimosATexto(detail.descuentoCentesimos)} sobre {formatearPesos(detail.preciounitario)} c/u
        </Typography>
      )}
    </Box>
  </Box>
);
