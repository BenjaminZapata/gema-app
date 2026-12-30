import { Box, Button, Typography } from "@mui/material";
import React, { useState } from "react";
import { textoPendientes, type ColorCaja } from "@/lib/caja/calculos";
import type { EstadoCaja } from "@/types/caja";
import { DialogoAbrirCaja } from "./DialogoAbrirCaja";
import { DialogoCerrarCaja } from "./DialogoCerrarCaja";
import { DialogoMovimientoCaja } from "./DialogoMovimientoCaja";

const ESTILO: Record<ColorCaja, { fondo: string; borde: string }> = {
  VERDE: { fondo: "#e8f5e9", borde: "#2e7d32" },
  AMARILLO: { fondo: "#fff8e1", borde: "#f9a825" },
  SIN_CAJA: { fondo: "#f5f5f5", borde: "#9e9e9e" },
  ROJO_CIERRE: { fondo: "#ffebee", borde: "#c62828" },
  ROJO_OTRO_DIA: { fondo: "#ffebee", borde: "#c62828" },
};

const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const diaMes = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });

// Sin montos: la pantalla está junto al mostrador. Los montos están en el panel "Resumen".
export const RecuadroCaja = ({ estado, color }: { estado: EstadoCaja | null; color: ColorCaja | null }) => {
  const [dialogo, setDialogo] = useState<"abrir" | "cerrar" | "movimiento" | null>(null);
  if (!estado || !color) return null;

  const textos: Record<ColorCaja, string> = {
    VERDE: `Caja abierta · desde ${estado.caja ? hora(estado.caja.abiertaEn) : ""} (${estado.caja?.abiertaPor ?? ""})`,
    AMARILLO: textoPendientes(estado.pendientes.cantidad),
    SIN_CAJA: "Caja cerrada",
    ROJO_CIERRE: "Horario de cierre cumplido. Por favor, realiza el conteo de efectivo y cierra la caja del día",
    ROJO_OTRO_DIA: `Caja abierta desde el ${estado.caja ? diaMes(estado.caja.abiertaEn) : ""}: cerrala y abrí una nueva`,
  };
  const abierta = estado.caja !== null;

  return (
    <>
      <Box
        data-name="RecuadroCaja"
        display="flex"
        alignItems="center"
        gap={1.5}
        px={1.5}
        py={0.75}
        borderRadius={1}
        sx={{
          background: ESTILO[color].fondo,
          border: `2px solid ${ESTILO[color].borde}`,
          maxWidth: 520,
          ...(color === "AMARILLO" ? { animation: "parpadeo 1.6s ease-in-out infinite", "@keyframes parpadeo": { "50%": { opacity: 0.6 } } } : {}),
        }}
      >
        <Typography fontSize={14} fontWeight={500}>
          {textos[color]}
        </Typography>
        {abierta ? (
          <>
            {color !== "ROJO_OTRO_DIA" && (
              <Button size="small" onClick={() => setDialogo("movimiento")}>
                Retiro/Ingreso
              </Button>
            )}
            <Button size="small" variant="contained" color={color === "VERDE" ? "primary" : "error"} onClick={() => setDialogo("cerrar")}>
              Cerrar caja
            </Button>
          </>
        ) : (
          <Button size="small" variant="contained" onClick={() => setDialogo("abrir")}>
            Abrir caja
          </Button>
        )}
      </Box>
      <DialogoAbrirCaja abierto={dialogo === "abrir"} onClose={() => setDialogo(null)} estado={estado} />
      <DialogoMovimientoCaja abierto={dialogo === "movimiento"} onClose={() => setDialogo(null)} />
      <DialogoCerrarCaja abierto={dialogo === "cerrar"} onClose={() => setDialogo(null)} fondoInicial={estado.caja?.fondoInicial ?? 0} />
    </>
  );
};
