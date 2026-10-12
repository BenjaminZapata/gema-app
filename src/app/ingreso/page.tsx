"use client";

import React, { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, Paper, TextField, Typography } from "@mui/material";
import { toast } from "sonner";
import { AddProductDialog } from "@/components/products/ChipProductList/dialogs/AddProductDialog";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import { formatearPesos } from "@/lib/ventas/calculos";
import { accionDeCodigo, ESPERA_ESCANER_MS } from "@/lib/ventas/carrito";
import { MAX_INGRESO, requiereConfirmarIngreso } from "@/lib/productos/stock";
import { getCategories, getProducts, getSuppliers, ingresarStock, reactivarProducto } from "@/redux/slices/productsSlice";
import type { ProductTypes } from "@/types/CommonTypes";

const soloDigitos = (t: string) => t.replace(/\D/g, "");

export default function IngresoPage() {
  const dispatch = useAppDispatch();
  const { products } = useAppSelector((s) => s.productos);
  const [codigo, setCodigo] = useState("");
  const [producto, setProducto] = useState<ProductTypes | null>(null);
  const [deBaja, setDeBaja] = useState<ProductTypes | null>(null);
  const [altaCodigo, setAltaCodigo] = useState<string | null>(null);
  const [cantidad, setCantidad] = useState("");
  const [costo, setCosto] = useState("");
  const [precio, setPrecio] = useState("");
  const [guardando, setGuardando] = useState(false);
  const refCodigo = useRef<HTMLInputElement>(null);
  const refCantidad = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    dispatch(getCategories());
    dispatch(getSuppliers());
    dispatch(getProducts());
    // autoFocus no se aplica al hidratar (al recargar la página): se enfoca a mano.
    refCodigo.current?.focus();
  }, [dispatch]);

  const reiniciar = () => {
    setCodigo("");
    setProducto(null);
    setDeBaja(null);
    setCantidad("");
    setCosto("");
    setPrecio("");
    setTimeout(() => refCodigo.current?.focus(), 0);
  };

  const elegir = (p: ProductTypes) => {
    setProducto(p);
    setDeBaja(null);
    setCantidad("");
    setCosto(String(p.preciocompra));
    setPrecio(String(p.precioventa));
    setTimeout(() => refCantidad.current?.focus(), 0);
  };

  const buscar = async (texto: string, conEnter: boolean) => {
    const accion = accionDeCodigo(products, texto, conEnter);
    if (accion.tipo === "agregar") return elegir(accion.producto);
    if (accion.tipo !== "avisar") return;
    // No está entre los activos: puede estar dado de baja o no existir.
    const r = await fetch("/api/products?bajas=1");
    const bajas: ProductTypes[] = r.ok ? await r.json() : [];
    const encontrado = bajas.find((p) => p.id === accion.codigo);
    if (encontrado) setDeBaja(encontrado);
    else setAltaCodigo(accion.codigo);
  };

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!codigo.trim() || producto) return;
    timer.current = setTimeout(() => buscar(codigo, false), ESPERA_ESCANER_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);

  const reactivar = async () => {
    if (!deBaja) return;
    const r = await dispatch(reactivarProducto(deBaja.id));
    if (reactivarProducto.fulfilled.match(r)) {
      await dispatch(getProducts());
      elegir(r.payload);
    }
  };

  const cantidadNum = Number(cantidad);
  const puedeGuardar = !!producto && Number.isInteger(cantidadNum) && cantidadNum > 0 && cantidadNum <= MAX_INGRESO && costo !== "" && precio !== "" && !guardando;

  // Con una cantidad muy alta, Enter no guarda: puede ser un código escaneado por error en Cantidad.
  const guardarConEnter = () => {
    if (!requiereConfirmarIngreso(cantidadNum)) guardar();
  };

  const guardar = async () => {
    if (!producto || !puedeGuardar) return;
    setGuardando(true);
    const nuevoCosto = Number(costo);
    const nuevoPrecio = Number(precio);
    const r = await dispatch(
      ingresarStock({
        id: producto.id,
        datos: {
          cantidad: cantidadNum,
          ...(nuevoCosto !== producto.preciocompra ? { preciocompra: nuevoCosto } : {}),
          ...(nuevoPrecio !== producto.precioventa ? { precioventa: nuevoPrecio } : {}),
        },
      })
    );
    setGuardando(false);
    if (ingresarStock.fulfilled.match(r)) {
      toast.success(`Stock de ${r.payload.nombre} actualizado a ${r.payload.stock} unidades`);
      reiniciar();
    }
  };

  return (
    <Box mt={2} maxWidth={640}>
      <Typography variant="h4" mb={2}>
        Ingreso de stock
      </Typography>
      <TextField
        inputRef={refCodigo}
        autoFocus
        fullWidth
        label="Código (escáner o tipeo)"
        value={codigo}
        disabled={!!producto}
        onChange={(e) => setCodigo(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (timer.current) clearTimeout(timer.current);
            buscar(codigo, true);
          }
        }}
      />

      {deBaja && (
        <Alert severity="warning" sx={{ mt: 2 }} action={<Button onClick={reactivar}>Reactivar</Button>}>
          {deBaja.nombre} está dado de baja.
        </Alert>
      )}

      {producto && (
        <Paper sx={{ mt: 2, p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
          <Typography variant="h6">{producto.nombre}</Typography>
          <Typography color="text.secondary">
            Código {producto.id} · Stock actual: {producto.stock}
          </Typography>
          <TextField
            inputRef={refCantidad}
            label="Cantidad a sumar"
            value={cantidad}
            onChange={(e) => setCantidad(soloDigitos(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && guardarConEnter()}
            inputProps={{ inputMode: "numeric" }}
          />
          <Box display="flex" gap={2}>
            <TextField label="Costo" value={costo} onChange={(e) => setCosto(soloDigitos(e.target.value))} onKeyDown={(e) => e.key === "Enter" && guardarConEnter()} fullWidth />
            <TextField label="Precio de venta" value={precio} onChange={(e) => setPrecio(soloDigitos(e.target.value))} onKeyDown={(e) => e.key === "Enter" && guardarConEnter()} fullWidth />
          </Box>
          {requiereConfirmarIngreso(cantidadNum) && (
            <Alert severity="warning">
              {cantidadNum > MAX_INGRESO
                ? `La cantidad máxima por ingreso es ${MAX_INGRESO.toLocaleString("es-AR")}.`
                : `Cantidad muy alta (${cantidadNum.toLocaleString("es-AR")}). Revisá que no sea un código escaneado; para guardar igual, apretá Guardar.`}
            </Alert>
          )}
          {cantidadNum > 0 && (
            <Typography>
              Stock: {producto.stock} + {cantidadNum} = {producto.stock + cantidadNum}
              {costo !== "" && Number(costo) !== producto.preciocompra && ` · Costo ${formatearPesos(producto.preciocompra)} → ${formatearPesos(Number(costo))}`}
            </Typography>
          )}
          <Box display="flex" justifyContent="flex-end" gap={1}>
            <Button color="inherit" onClick={reiniciar}>
              Cancelar
            </Button>
            <Button variant="contained" disabled={!puedeGuardar} onClick={guardar}>
              Guardar
            </Button>
          </Box>
        </Paper>
      )}

      <AddProductDialog
        controlado={{
          abierto: altaCodigo !== null,
          codigo: altaCodigo ?? "",
          onCerrar: () => {
            setAltaCodigo(null);
            reiniciar();
          },
          onCreado: () => toast.success("Producto creado"),
        }}
      />
    </Box>
  );
}
