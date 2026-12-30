import { Inventory } from "@mui/icons-material";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import React, { useState } from "react";
import { toast } from "sonner";
import { useAppDispatch } from "@/hooks/reduxHooks";
import { calcularAjuste, type TipoAjuste } from "@/lib/productos/stock";
import { ajustarStock } from "@/redux/slices/productsSlice";
import type { ProductTypes } from "@/types/CommonTypes";
import { ProductRowButton } from "../ProductRowButton";

const ROTULO_VALOR: Record<TipoAjuste, string> = {
  RECUENTO: "Cantidad contada",
  ROTURA_PERDIDA: "Unidades perdidas",
  CORRECCION: "Stock correcto",
};

export const DialogoAjustarStock = ({ producto }: { producto: ProductTypes }) => {
  const dispatch = useAppDispatch();
  const [abierto, setAbierto] = useState(false);
  const [tipo, setTipo] = useState<TipoAjuste>("RECUENTO");
  const [texto, setTexto] = useState("");
  const [observacion, setObservacion] = useState("");
  const [enviando, setEnviando] = useState(false);

  const valor = texto === "" ? NaN : Number(texto);
  const ajuste = texto === "" ? null : calcularAjuste(tipo, producto.stock, valor);
  const valido = ajuste !== null && !("error" in ajuste);

  const cerrar = () => {
    setAbierto(false);
    setTexto("");
    setObservacion("");
    setTipo("RECUENTO");
  };

  const confirmar = async () => {
    setEnviando(true);
    const r = await dispatch(ajustarStock({ id: producto.id, datos: { tipo, valor, observacion: observacion.trim() || undefined } }));
    setEnviando(false);
    if (ajustarStock.fulfilled.match(r)) {
      toast.success(`Stock de ${producto.nombre} ajustado a ${r.payload.stock} unidades`);
      cerrar();
    }
  };

  return (
    <>
      <Tooltip disableInteractive title="Ajustar stock">
        <ProductRowButton variant="contained" color="secondary" onClick={() => setAbierto(true)}>
          <Inventory />
        </ProductRowButton>
      </Tooltip>
      <Dialog open={abierto} onClose={cerrar} fullWidth maxWidth="xs">
        <DialogTitle>Ajustar stock · {producto.nombre}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <Typography>Stock en el sistema: {producto.stock}</Typography>
          <RadioGroup value={tipo} onChange={(e) => setTipo(e.target.value as TipoAjuste)}>
            <FormControlLabel value="RECUENTO" control={<Radio />} label="Recuento" />
            <FormControlLabel value="ROTURA_PERDIDA" control={<Radio />} label="Rotura o pérdida" />
            <FormControlLabel value="CORRECCION" control={<Radio />} label="Corrección" />
          </RadioGroup>
          <TextField
            autoFocus
            label={ROTULO_VALOR[tipo]}
            value={texto}
            onChange={(e) => setTexto(e.target.value.replace(/\D/g, ""))}
            inputProps={{ inputMode: "numeric" }}
            error={ajuste !== null && "error" in ajuste}
            helperText={ajuste && "error" in ajuste ? ajuste.error : " "}
          />
          {valido && (
            <Alert severity={ajuste.cantidad < 0 ? "warning" : "info"}>
              Stock: {producto.stock} → {ajuste.stockNuevo} ({ajuste.cantidad > 0 ? "+" : ""}
              {ajuste.cantidad})
            </Alert>
          )}
          <TextField label="Observación (opcional)" value={observacion} onChange={(e) => setObservacion(e.target.value)} inputProps={{ maxLength: 255 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={cerrar} color="inherit">
            Cancelar
          </Button>
          <Button variant="contained" disabled={!valido || enviando} onClick={confirmar}>
            Confirmar ajuste
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
