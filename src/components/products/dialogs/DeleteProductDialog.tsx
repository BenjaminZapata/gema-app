import { Block } from "@mui/icons-material";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Tooltip, Typography } from "@mui/material";
import React, { useState } from "react";
import { useAppDispatch } from "@/hooks/reduxHooks";
import { deleteProduct, getProducts } from "@/redux/slices/productsSlice";
import type { ProductTypes } from "@/types/CommonTypes";
import { ProductRowButton } from "../ProductRowButton";

export const DarDeBajaDialog = ({ product }: { product: ProductTypes }) => {
  const dispatch = useAppDispatch();
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const confirmar = async () => {
    setEnviando(true);
    const r = await dispatch(deleteProduct(product.id));
    setEnviando(false);
    if (deleteProduct.fulfilled.match(r)) {
      setAbierto(false);
      dispatch(getProducts());
    }
  };

  return (
    <>
      <Tooltip disableInteractive title="Dar de baja">
        <ProductRowButton variant="contained" color="error" onClick={() => setAbierto(true)}>
          <Block />
        </ProductRowButton>
      </Tooltip>
      <Dialog open={abierto} onClose={() => setAbierto(false)} PaperProps={{ sx: (theme) => ({ width: "40vw", minWidth: theme.spacing(50) }) }}>
        <DialogTitle>Dar de baja un producto</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <Typography>
            <Typography component="span" fontWeight={700}>
              {product.nombre}
            </Typography>{" "}
            deja de aparecer en Productos y en Ventas. Conserva su historial y se puede reactivar.
          </Typography>
          {product.stock > 0 && (
            <Typography color="warning.main" fontWeight={500}>
              Todavía tiene {product.stock} unidades en stock. ¿Darlo de baja igual?
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAbierto(false)} color="inherit">
            Cancelar
          </Button>
          <Button color="error" variant="contained" disabled={enviando} onClick={confirmar}>
            Dar de baja
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
