import { TrendingUp } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import { buscarPorNombre, MAX_AUMENTO_CENTESIMOS, precioConAumento } from "@/lib/productos/aumento";
import { formatearPesos, porcentajeACentesimos } from "@/lib/ventas/calculos";
import { getProducts } from "@/redux/slices/productsSlice";
import type { ProductTypes } from "@/types/CommonTypes";
import type { AumentoPreciosDatos } from "@/types/productosSchemas";

type Modalidad = "categoria" | "busqueda";
const TODAS = "todas";
const POR_PAGINA = 50;

interface TablaProductosProps {
  productos: ProductTypes[];
  // null mientras no haya un porcentaje válido: no se muestra el precio nuevo.
  centesimos: number | null;
  seleccion?: { ids: Set<string>; onCambiar: (id: string) => void };
}

const TablaProductos = ({ productos, centesimos, seleccion }: TablaProductosProps) => {
  const [paginaElegida, setPagina] = useState(0);
  const pagina = Math.min(paginaElegida, Math.max(0, Math.ceil(productos.length / POR_PAGINA) - 1));
  return (
    <Box>
      <TableContainer sx={{ maxHeight: 300 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {seleccion && <TableCell padding="checkbox" />}
              <TableCell>Producto</TableCell>
              <TableCell align="right">Precio actual</TableCell>
              <TableCell align="right">Precio nuevo</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {productos.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((p) => {
              const actual = Number(p.precioventa);
              const nuevo = centesimos === null ? null : precioConAumento(actual, centesimos);
              return (
                <TableRow
                  key={p.id}
                  hover={!!seleccion}
                  onClick={seleccion ? () => seleccion.onCambiar(p.id) : undefined}
                  sx={seleccion ? { cursor: "pointer" } : undefined}
                >
                  {seleccion && (
                    <TableCell padding="checkbox">
                      <Checkbox size="small" checked={seleccion.ids.has(p.id)} inputProps={{ "aria-label": `Seleccionar ${p.nombre}` }} />
                    </TableCell>
                  )}
                  <TableCell>{p.nombre}</TableCell>
                  <TableCell align="right">{formatearPesos(actual)}</TableCell>
                  <TableCell align="right">{nuevo === null ? "—" : nuevo === actual ? "Sin cambio" : formatearPesos(nuevo)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
      {productos.length > POR_PAGINA && (
        <TablePagination
          component="div"
          count={productos.length}
          page={pagina}
          rowsPerPage={POR_PAGINA}
          rowsPerPageOptions={[]}
          onPageChange={(_, n) => setPagina(n)}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${count}`}
        />
      )}
    </Box>
  );
};

export const AumentoPreciosDialog = () => {
  const dispatch = useAppDispatch();
  const { categories, products } = useAppSelector((state) => state.productos);
  const [abierto, setAbierto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [modalidad, setModalidad] = useState<Modalidad>("categoria");
  const [categoria, setCategoria] = useState("");
  const [busqueda, setBusqueda] = useState("");
  // Se conserva al cambiar la búsqueda: permite sumar productos de varias búsquedas en un mismo aumento.
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [porcentaje, setPorcentaje] = useState("");
  const [enviando, setEnviando] = useState(false);

  const centesimos = porcentajeACentesimos(porcentaje);
  const porcentajeValido = centesimos !== null && centesimos > 0 && centesimos <= MAX_AUMENTO_CENTESIMOS;
  const categoriasOrdenadas = useMemo(() => [...(categories ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre)), [categories]);
  const resultados = useMemo(() => buscarPorNombre(products ?? [], busqueda), [products, busqueda]);

  const incluidos = useMemo(() => {
    const todos = products ?? [];
    if (modalidad === "busqueda") return todos.filter((p) => elegidos.has(p.id));
    if (categoria === TODAS) return todos;
    return categoria ? todos.filter((p) => String(p.categoria) === categoria) : [];
  }, [products, modalidad, elegidos, categoria]);

  // Vista previa con los precios en pantalla; el servidor calcula sobre los vigentes al confirmar.
  const cambian = useMemo(
    () => (porcentajeValido ? incluidos.filter((p) => precioConAumento(Number(p.precioventa), centesimos) !== Number(p.precioventa)).length : 0),
    [incluidos, porcentajeValido, centesimos]
  );
  const sinCambio = incluidos.length - cambian;

  const marcadosEnResultados = resultados.filter((p) => elegidos.has(p.id)).length;
  const todosMarcados = resultados.length > 0 && marcadosEnResultados === resultados.length;

  const cambiarUno = (id: string) =>
    setElegidos((prev) => {
      const s = new Set(prev);
      if (!s.delete(id)) s.add(id);
      return s;
    });
  const cambiarTodos = () =>
    setElegidos((prev) => {
      const s = new Set(prev);
      for (const p of resultados) {
        if (todosMarcados) s.delete(p.id);
        else s.add(p.id);
      }
      return s;
    });

  const nombreAlcance =
    modalidad === "busqueda"
      ? "los productos seleccionados"
      : categoria === TODAS
        ? "todos los productos"
        : `la categoría ${categoriasOrdenadas.find((c) => String(c.id) === categoria)?.nombre ?? ""}`;

  const cerrar = () => {
    setAbierto(false);
    setConfirmando(false);
    setModalidad("categoria");
    setCategoria("");
    setBusqueda("");
    setElegidos(new Set());
    setPorcentaje("");
  };

  const aplicar = async () => {
    if (!porcentajeValido) return;
    const datosAumento: AumentoPreciosDatos = {
      alcance:
        modalidad === "busqueda"
          ? { tipo: "PRODUCTOS", productoIds: incluidos.map((p) => p.id) }
          : categoria === TODAS
            ? { tipo: "TODOS" }
            : { tipo: "CATEGORIA", categoriaId: Number(categoria) },
      porcentajeCentesimos: centesimos,
    };
    setEnviando(true);
    const r = await fetch("/api/aumento-precios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(datosAumento),
    }).catch(() => null);
    const datos = await r?.json().catch(() => null);
    setEnviando(false);
    if (!r?.ok) {
      // Sin respuesta no se sabe si se aplicó: se avisa para que no lo repitan a ciegas.
      toast.error(r ? (datos?.error ?? "No se pudo aplicar el aumento") : "Se cortó la conexión: revisá los precios antes de volver a intentar");
      return;
    }
    toast.success(`Aumento realizado: ${datos.actualizados === 1 ? "se actualizó 1 precio" : `se actualizaron ${datos.actualizados} precios`}`);
    cerrar();
    dispatch(getProducts());
  };

  return (
    <>
      <Button
        variant="contained"
        color="secondary"
        startIcon={<TrendingUp />}
        onClick={() => setAbierto(true)}
        sx={(theme) => ({ border: `1px solid ${theme.palette.common.black}`, borderRadius: theme.spacing(1), height: theme.spacing(5), whiteSpace: "nowrap" })}
      >
        Aumentos masivos
      </Button>
      <Dialog open={abierto} onClose={enviando ? undefined : cerrar} fullWidth maxWidth="md">
        <DialogTitle>{confirmando ? "Confirmar aumento" : "Aumentos masivos"}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
          {confirmando ? (
            <>
              <Alert severity="warning">
                Vas a aumentar un {porcentaje.trim()} % el precio de venta de {nombreAlcance}: {cambian === 1 ? "cambia 1 precio" : `cambian ${cambian} precios`}
                . No se puede deshacer automáticamente.
              </Alert>
              {sinCambio > 0 && (
                <Alert severity="info">
                  {sinCambio === 1 ? "1 producto queda" : `${sinCambio} productos quedan`} con el mismo precio, porque al redondear para abajo el aumento no llega a
                  cambiarlo.
                </Alert>
              )}
              <TablaProductos productos={incluidos} centesimos={centesimos} />
            </>
          ) : (
            <>
              <Tabs value={modalidad} onChange={(_, v) => setModalidad(v)}>
                <Tab value="categoria" label="Por categoría" />
                <Tab value="busqueda" label="Por búsqueda" />
              </Tabs>
              <TextField
                label="Aumento (%)"
                value={porcentaje}
                onChange={(e) => setPorcentaje(e.target.value)}
                inputProps={{ inputMode: "decimal" }}
                error={porcentaje !== "" && !porcentajeValido}
                helperText={
                  porcentaje !== "" && !porcentajeValido
                    ? `Ingresá un porcentaje entre 0,01 y ${MAX_AUMENTO_CENTESIMOS / 100}`
                    : "Por ejemplo: 10 o 12,5. El precio nuevo se redondea para abajo y termina en 0 o 5."
                }
              />
              {modalidad === "categoria" ? (
                <>
                  <TextField select label="Categoría" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                    <MenuItem value={TODAS}>Todas las categorías</MenuItem>
                    {categoriasOrdenadas.map((c) => (
                      <MenuItem key={c.id} value={String(c.id)}>
                        {c.nombre}
                      </MenuItem>
                    ))}
                  </TextField>
                  {categoria && incluidos.length === 0 && <Alert severity="info">Esa categoría no tiene productos.</Alert>}
                  {incluidos.length > 0 && <TablaProductos key={categoria} productos={incluidos} centesimos={porcentajeValido ? centesimos : null} />}
                </>
              ) : (
                <>
                  <TextField label="Buscar por nombre" placeholder="Una palabra o parte de ella" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                  {busqueda.trim() !== "" && resultados.length === 0 && (
                    <Typography color="text.secondary">No hay productos con &quot;{busqueda.trim()}&quot; en el nombre.</Typography>
                  )}
                  {resultados.length > 0 && (
                    <Box>
                      <FormControlLabel
                        sx={{ ml: 0 }}
                        control={
                          <Checkbox size="small" checked={todosMarcados} indeterminate={marcadosEnResultados > 0 && !todosMarcados} onChange={cambiarTodos} />
                        }
                        label={`Seleccionar todos (${resultados.length})`}
                      />
                      <TablaProductos
                        key={busqueda}
                        productos={resultados}
                        centesimos={porcentajeValido ? centesimos : null}
                        seleccion={{ ids: elegidos, onCambiar: cambiarUno }}
                      />
                    </Box>
                  )}
                  {elegidos.size > 0 && (
                    <Box display="flex" alignItems="center" gap={1}>
                      <Typography fontWeight={500}>
                        {incluidos.length === 1 ? "1 producto seleccionado" : `${incluidos.length} productos seleccionados`}
                        {incluidos.length > marcadosEnResultados && ` (${incluidos.length - marcadosEnResultados} de otras búsquedas)`}
                      </Typography>
                      <Button size="small" onClick={() => setElegidos(new Set())}>
                        Quitar selección
                      </Button>
                    </Box>
                  )}
                </>
              )}
              {porcentajeValido && incluidos.length > 0 && cambian === 0 && (
                <Alert severity="info">Con ese porcentaje no cambia ningún precio, porque se redondea para abajo.</Alert>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={confirmando ? () => setConfirmando(false) : cerrar} color="inherit" disabled={enviando}>
            {confirmando ? "Volver" : "Cancelar"}
          </Button>
          {confirmando ? (
            <Button key="aplicar" variant="contained" color="warning" disabled={enviando} onClick={aplicar}>
              Confirmar aumento
            </Button>
          ) : (
            <Button key="continuar" variant="contained" disabled={cambian === 0} onClick={() => setConfirmando(true)}>
              Continuar
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
};
