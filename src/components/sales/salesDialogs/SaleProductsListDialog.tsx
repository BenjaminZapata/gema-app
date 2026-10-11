import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider } from "@mui/material";
import React, { useState } from "react";
import type { SaleDetailTypes } from "@/types/CommonTypes";
import { SaleProductDetail } from "../SaleProductDetail";

export const SaleProductsListDialog = ({ details }: { details: SaleDetailTypes[] }) => {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button size="small" onClick={() => setAbierto(true)}>
        Ver todos los productos
      </Button>
      <Dialog open={abierto} onClose={() => setAbierto(false)} PaperProps={{ sx: (theme) => ({ minWidth: theme.spacing(50) }) }}>
        <DialogTitle>Productos vendidos</DialogTitle>
        <Divider />
        <DialogContent sx={{ display: "flex", flexWrap: "wrap", pt: 1, px: 1 }}>
          {details.map((d) => (
            <Box key={d.productocodigo} width="50%">
              <SaleProductDetail detail={d} isModal />
            </Box>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAbierto(false)} color="error" variant="contained">
            Cerrar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
