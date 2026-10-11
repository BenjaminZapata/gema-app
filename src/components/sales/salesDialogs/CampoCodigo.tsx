import { TextField } from "@mui/material";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { buscarPorCodigo, ESPERA_ESCANER_MS, LARGO_MINIMO_AVISO } from "@/lib/ventas/carrito";
import type { ProductTypes } from "@/types/CommonTypes";

interface CampoCodigoProps {
  productos: ProductTypes[];
  onEncontrado: (producto: ProductTypes) => void;
}

export const CampoCodigo = ({ productos, onEncontrado }: CampoCodigoProps) => {
  const [valor, setValor] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelarEspera = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const intentar = useCallback(
    (texto: string, forzado: boolean) => {
      const codigo = texto.trim();
      if (!codigo) return;
      const producto = buscarPorCodigo(productos, codigo);
      if (producto) {
        onEncontrado(producto);
        setValor("");
        ref.current?.focus();
        return;
      }
      if (forzado || codigo.length >= LARGO_MINIMO_AVISO) {
        toast.error(`Producto no encontrado [${codigo}]`);
        ref.current?.select();
      }
    },
    [productos, onEncontrado]
  );

  useEffect(() => {
    cancelarEspera();
    if (!valor.trim()) return;
    timer.current = setTimeout(() => intentar(valor, false), ESPERA_ESCANER_MS);
    return cancelarEspera;
  }, [valor, intentar]);

  return (
    <TextField
      inputRef={ref}
      autoFocus
      fullWidth
      size="small"
      label="Código (escáner o tipeo)"
      value={valor}
      onChange={(e) => setValor(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          cancelarEspera();
          intentar(valor, true);
        }
      }}
    />
  );
};
