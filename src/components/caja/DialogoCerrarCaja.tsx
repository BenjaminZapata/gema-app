import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableRow, TextField, Typography } from "@mui/material";
import React, { useState } from "react";
import { avisarCambioCaja } from "@/hooks/useEstadoCaja";
import { formatearPesos } from "@/lib/ventas/calculos";
import type { ResultadoCierre } from "@/types/caja";

const fechaCorta = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

// Conteo a ciegas: el esperado recién se ve después de cargar lo contado (el servidor lo calcula al cerrar).
export const DialogoCerrarCaja = ({ abierto, onClose, fondoInicial }: { abierto: boolean; onClose: () => void; fondoInicial: number }) => {
  const [paso, setPaso] = useState<1 | 2>(1);
  const [contado, setContado] = useState("");
  const [motivo, setMotivo] = useState("");
  const [queda, setQueda] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoCierre | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cerrarDialogo = () => {
    setPaso(1);
    setContado("");
    setMotivo("");
    setQueda("");
    setError(null);
    setResultado(null);
    onClose();
  };

  const enviar = async () => {
    setEnviando(true);
    setError(null);
    const r = await fetch("/api/caja/cerrar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contado: Number(contado), motivo: motivo.trim() || undefined, quedaParaManana: Number(queda) }),
    });
    setEnviando(false);
    const datos = await r.json();
    if (!r.ok) {
      setError(datos.error ?? "No se pudo cerrar la caja");
      // Si el servidor pide motivo, pasamos al paso 2 sin revelar el esperado hasta que lo calcule.
      setPaso(2);
      return;
    }
    setResultado(datos);
    avisarCambioCaja();
  };

  if (resultado) {
    return (
      <Dialog open={abierto} onClose={cerrarDialogo} fullWidth maxWidth="xs">
        <DialogTitle>Caja cerrada</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <Typography>Esperado: {formatearPesos(resultado.esperado)}</Typography>
          <Typography>Contado: {formatearPesos(resultado.contado)}</Typography>
          <Typography fontWeight={600} color={resultado.diferencia === 0 ? "success.main" : resultado.diferencia < 0 ? "error.main" : "warning.main"}>
            Diferencia: {formatearPesos(resultado.diferencia)}
          </Typography>
          <Typography>Retiro: {formatearPesos(resultado.retiro)}</Typography>
          {resultado.desglosePorDia.length > 1 && (
            <Table size="small">
              <TableBody>
                {resultado.desglosePorDia.map((d) => (
                  <TableRow key={d.dia}>
                    <TableCell>Ventas en efectivo del {fechaCorta(d.dia)}</TableCell>
                    <TableCell align="right">{formatearPesos(d.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Button variant="contained" onClick={cerrarDialogo}>
            Listo
          </Button>
        </DialogActions>
      </Dialog>
    );
  }

  return (
    <Dialog open={abierto} onClose={cerrarDialogo} fullWidth maxWidth="xs">
      <DialogTitle>Cerrar caja</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
        <TextField
          autoFocus
          label="Efectivo contado"
          value={contado}
          onChange={(e) => setContado(e.target.value.replace(/\D/g, ""))}
          inputProps={{ inputMode: "numeric" }}
          helperText="Contá los billetes antes de ver el esperado"
        />
        <TextField
          label="Queda en caja para mañana"
          value={queda}
          onFocus={() => queda === "" && setQueda(String(Math.min(fondoInicial, Number(contado) || 0)))}
          onChange={(e) => setQueda(e.target.value.replace(/\D/g, ""))}
          inputProps={{ inputMode: "numeric" }}
          helperText={contado !== "" && queda !== "" ? `Retiro: ${formatearPesos(Number(contado) - Number(queda))}` : " "}
        />
        {paso === 2 && <TextField label="Motivo de la diferencia" value={motivo} onChange={(e) => setMotivo(e.target.value)} inputProps={{ maxLength: 255 }} />}
        {error && <Alert severity="warning">{error}</Alert>}
        <Box />
      </DialogContent>
      <DialogActions>
        <Button onClick={cerrarDialogo} color="inherit">
          Cancelar
        </Button>
        <Button variant="contained" color="error" disabled={contado === "" || queda === "" || enviando} onClick={enviar}>
          Cerrar caja
        </Button>
      </DialogActions>
    </Dialog>
  );
};
