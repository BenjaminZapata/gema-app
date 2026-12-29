import { Box, Chip, Tooltip } from "@mui/material";
import React from "react";
import type { SalesTypes } from "@/types/CommonTypes";

const TEXTO_FACTURACION = { PENDIENTE: "Pendiente de facturar", PARCIAL: "Facturada parcial", FACTURADA: "Facturada" } as const;

export const EtiquetasVenta = ({ venta }: { venta: SalesTypes }) => (
  <Box display="flex" gap={0.5} flexWrap="wrap">
    {venta.estado === "ANULADA" ? (
      <Tooltip title={`${venta.motivoAnulacion ?? ""} · ${venta.anuladaPor?.nombre ?? ""}`}>
        <Chip size="small" label="Anulada" />
      </Tooltip>
    ) : (
      <Chip
        size="small"
        variant="outlined"
        color={venta.estadoFacturacion === "FACTURADA" ? "success" : "warning"}
        label={TEXTO_FACTURACION[venta.estadoFacturacion]}
      />
    )}
    {venta.solicitaFactura && <Chip size="small" variant="outlined" label="Pidió factura" />}
    {venta.requiereNotaCredito && <Chip size="small" color="error" label="Requiere nota de crédito" />}
  </Box>
);
