import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import React from "react";

interface VentaRegistradaDialogProps {
  ventaId: number | null;
  onClose: () => void;
}

export const VentaRegistradaDialog = ({ ventaId, onClose }: VentaRegistradaDialogProps) => (
  <Dialog open={ventaId !== null} onClose={onClose}>
    <DialogTitle>Venta registrada · N° {ventaId}</DialogTitle>
    <DialogContent>
      <Typography>¿Imprimís el ticket?</Typography>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} color="inherit">
        No imprimir
      </Button>
      <Button
        variant="contained"
        autoFocus
        onClick={() => {
          window.open(`/ventas/${ventaId}/ticket`, "_blank");
          onClose();
        }}
      >
        Imprimir ticket A5
      </Button>
    </DialogActions>
  </Dialog>
);
