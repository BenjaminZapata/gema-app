import { useCallback, useEffect, useState } from "react";
import { estadoDeCaja, type ColorCaja } from "@/lib/caja/calculos";
import type { EstadoCaja } from "@/types/caja";

const EVENTO = "gema:caja";

// Lo llaman las acciones que cambian la caja (venta, anulación, apertura, cierre…) para que el recuadro se actualice.
export function avisarCambioCaja() {
  window.dispatchEvent(new Event(EVENTO));
}

export function useEstadoCaja() {
  const [estado, setEstado] = useState<EstadoCaja | null>(null);
  const [ahora, setAhora] = useState(() => new Date());

  const recargar = useCallback(async () => {
    const r = await fetch("/api/caja").catch(() => null);
    if (r?.ok) setEstado(await r.json());
    setAhora(new Date());
  }, []);

  useEffect(() => {
    recargar();
    // Cada minuto: para que el recuadro pase a rojo a la hora de cierre sin recargar la página.
    const t = setInterval(recargar, 60_000);
    window.addEventListener(EVENTO, recargar);
    return () => {
      clearInterval(t);
      window.removeEventListener(EVENTO, recargar);
    };
  }, [recargar]);

  const color: ColorCaja | null = estado
    ? estadoDeCaja({
        abierta: estado.caja !== null,
        pendientes: estado.pendientes.cantidad,
        ahora,
        horaCierre: estado.horaCierre,
        abiertaEn: estado.caja ? new Date(estado.caja.abiertaEn) : null,
      })
    : null;

  return { estado, color, recargar };
}
