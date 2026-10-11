import React, { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import { DebounceClass } from "@/utils/Classes";
import { matchProductByTerms } from "@/utils/Utils";
import type { ProductTypes } from "@/types/CommonTypes";
import { ProductSelect } from "./ProductSelect";

interface BuscadorPorNombreProps {
  productos: ProductTypes[];
  onElegir: (producto: ProductTypes) => void;
}

export const BuscadorPorNombre = ({ productos, onElegir }: BuscadorPorNombreProps) => {
  const [texto, setTexto] = useState("");
  const [encontrados, setEncontrados] = useState<ProductTypes[]>([]);
  const [buscando, setBuscando] = useState(false);

  const filtrar = useCallback(
    (valor: string) => {
      setEncontrados(valor.trim().length >= 3 ? productos.filter((p) => p.stock > 0 && matchProductByTerms(p, valor)) : []);
      setBuscando(false);
    },
    [productos]
  );
  const debouncer = useMemo(() => new DebounceClass(500, filtrar), [filtrar]);

  useEffect(() => {
    if (texto.trim()) {
      setBuscando(true);
      debouncer.execute(texto);
    } else {
      debouncer.cancel();
      setEncontrados([]);
      setBuscando(false);
    }
    return () => debouncer.cancel();
  }, [texto, debouncer]);

  return (
    <ProductSelect
      clearInput={() => setTexto("")}
      filteredList={encontrados}
      handleAddProduct={onElegir}
      handleInputChange={(e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setTexto(e.target.value.toLowerCase())}
      inputValue={texto}
      loading={buscando}
    />
  );
};
