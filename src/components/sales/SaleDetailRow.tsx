import { Block, Edit, ExpandMore, Print } from "@mui/icons-material";
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, TableCell, TableRow, Typography } from "@mui/material";
import { lighten, useTheme } from "@mui/material/styles";
import React, { SyntheticEvent, useState } from "react";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { PaymentMethodsTypes, SalesTypes } from "@/types/CommonTypes";
import { months } from "@/utils/Commons";
import { EtiquetasVenta } from "./EtiquetasVenta";
import { SaleProductDetail } from "./SaleProductDetail";
import { DialogoAnularVenta } from "./salesDialogs/DialogoAnularVenta";
import { DialogoModificarVenta } from "./salesDialogs/DialogoModificarVenta";
import { SaleProductsListDialog } from "./salesDialogs/SaleProductsListDialog";

interface SaleDetailRowProps {
  expanded: string | false;
  handleChange: (panel: string) => (event: SyntheticEvent, expanded: boolean) => void;
  index: number;
  isFirstSaleOfMonth?: boolean;
  esUltima: boolean;
  paymentMethods: PaymentMethodsTypes[];
  sale: SalesTypes;
}

export const SaleDetailRow = ({ expanded, handleChange, index, isFirstSaleOfMonth = false, esUltima, paymentMethods, sale }: SaleDetailRowProps) => {
  const theme = useTheme();
  const [anularAbierto, setAnularAbierto] = useState(false);
  const [modificarAbierto, setModificarAbierto] = useState(false);
  const fecha = new Date(sale.fecha);
  const mes = fecha.getMonth();
  const hora = fecha.toLocaleTimeString("es-AR", { hourCycle: "h23" });
  const anulada = sale.estado === "ANULADA";
  const borde = esUltima ? "none" : "1px solid rgba(224, 224, 224, 1)";
  const panel = `panel${index}`;
  const textoPagos = sale.pagos.map((p) => `${p.medio.nombre} ${formatearPesos(p.monto)}`).join(" · ");

  return (
    <>
      <TableRow hover sx={{ opacity: anulada ? 0.55 : 1 }}>
        <TableCell sx={{ position: "relative", borderBottom: borde, minWidth: "140px", p: 0 }}>
          {isFirstSaleOfMonth && (
            <Box
              sx={{
                position: "absolute",
                left: theme.spacing(1),
                top: "50%",
                transform: "translateY(-50%)",
                width: theme.spacing(1.25),
                height: theme.spacing(5),
                borderRadius: `${theme.shape.borderRadius}px 2px 2px ${theme.shape.borderRadius}px`,
                backgroundColor: lighten(theme.palette.primary.main, Math.min(0.9, 0.12 + mes * 0.06)),
              }}
            />
          )}
          <Box display="flex" flexDirection="column" alignItems="center" pl={`calc(${theme.spacing(1.25)} + ${theme.spacing(2)})`}>
            <Typography variant="h6">
              {fecha.getDate()} de {months[mes].slice(0, 3).toUpperCase()}
            </Typography>
            <Typography>{hora}</Typography>
            <Typography fontSize="12px" color="text.secondary">
              N° {sale.id} · {sale.usuario?.nombre ?? "—"}
            </Typography>
          </Box>
        </TableCell>
        <TableCell sx={{ borderBottom: borde }}>
          <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} px={1}>
            <Box width="70%">
              <Accordion expanded={expanded === panel} onChange={handleChange(panel)}>
                <AccordionSummary expandIcon={<ExpandMore />}>
                  <Box display="flex" flexDirection="column" gap={0.5}>
                    <Typography component="span" fontSize="12px">
                      {sale.detalles.length} productos
                    </Typography>
                    <EtiquetasVenta venta={sale} />
                  </Box>
                </AccordionSummary>
                <AccordionDetails>
                  {sale.detalles.slice(0, 4).map((d) => (
                    <SaleProductDetail key={d.productocodigo} detail={d} />
                  ))}
                  {sale.detalles.length > 4 && <SaleProductsListDialog details={sale.detalles} />}
                  {anulada && (
                    <Typography fontSize="12px" color="text.secondary" mt={1}>
                      Anulada por {sale.anuladaPor?.nombre ?? "—"}: {sale.motivoAnulacion}
                    </Typography>
                  )}
                  <Box display="flex" gap={1} mt={1.5} flexWrap="wrap">
                    <Button size="small" startIcon={<Print />} onClick={() => window.open(`/ventas/${sale.id}/ticket`, "_blank")}>
                      Imprimir ticket
                    </Button>
                    {!anulada && (
                      <>
                        <Button size="small" startIcon={<Edit />} onClick={() => setModificarAbierto(true)}>
                          Modificar
                        </Button>
                        <Button size="small" color="error" startIcon={<Block />} onClick={() => setAnularAbierto(true)}>
                          Anular
                        </Button>
                      </>
                    )}
                  </Box>
                </AccordionDetails>
              </Accordion>
            </Box>
            <Box width="30%">
              <Typography fontSize="15px" fontWeight={600} sx={{ textDecoration: anulada ? "line-through" : "none" }}>
                {formatearPesos(sale.total)}
              </Typography>
              <Typography fontSize="13px">{textoPagos}</Typography>
              {sale.cliente && (
                <Typography fontSize="12px" color="text.secondary">
                  Cuenta corriente: {sale.cliente.nombre}
                </Typography>
              )}
            </Box>
          </Box>
        </TableCell>
      </TableRow>
      {!anulada && (
        <>
          <DialogoAnularVenta venta={sale} abierto={anularAbierto} onClose={() => setAnularAbierto(false)} />
          <DialogoModificarVenta venta={sale} medios={paymentMethods} abierto={modificarAbierto} onClose={() => setModificarAbierto(false)} />
        </>
      )}
    </>
  );
};
