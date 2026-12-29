"use client";

import React, { useEffect, useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputLabel,
  MenuItem,
  Select,
  SelectChangeEvent,
  TextField,
} from "@mui/material";
import { toast } from "sonner";
import { ZodError } from "zod";
import { gastoSchema, TipoGastoEnum } from "@/types/gastosSchemas";
import { usePermiso } from "@/hooks/useSesion";
import { mediosSinCuentaCorriente } from "@/lib/clientes/reglas";
import { ETIQUETA_RESTA_CAJA } from "@/lib/caja/calculos";
import { diaArgentina } from "@/lib/ventas/facturacion";

type PaymentMethod = {
  id: number;
  nombre: string;
  observaciones?: string | null;
  esEfectivo?: boolean;
};

export type Gasto = {
  id: number;
  nombre: string;
  tipo: string;
  fecha: string;
  observaciones?: string | null;
  total: number;
  usuarioId?: number | null;
  usuario?: { id: number; nombre: string } | null;
  medioId?: number | null;
  afectaCaja?: boolean;
  cajaId?: number | null;
  medio?: { id: number; nombre: string; esEfectivo: boolean } | null;
};

interface AddGastoDialogProps {
  open: boolean;
  setOpen: (value: boolean) => void;
  onGastoAdded: (gasto: Gasto) => void;
}

const getDefaultFormValues = () => ({
  nombre: "",
  tipo: TipoGastoEnum.options[0] ?? "Servicios",
  // Hoy en hora argentina: en UTC, desde las 21:00 ya es mañana.
  fecha: diaArgentina(new Date()),
  observaciones: "",
  total: "0",
});

export const AddGastoDialog = ({
  open,
  setOpen,
  onGastoAdded,
}: AddGastoDialogProps) => {
  const [formData, setFormData] = useState(getDefaultFormValues());
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [afectaCaja, setAfectaCaja] = useState(false);
  const esEfectivo = !!paymentMethods.find((m) => String(m.id) === selectedPaymentMethod)?.esEfectivo;
  const puedeSueldos = usePermiso("gastos.sueldos");

  useEffect(() => {
    if (!open) return;

    const loadPaymentMethods = async () => {
      try {
        const response = await fetch("/api/paymentmethods");
        if (!response.ok) {
          throw new Error("No se pudieron cargar los métodos de pago");
        }
        const data = await response.json();
        setPaymentMethods(Array.isArray(data) ? mediosSinCuentaCorriente(data) : []);
        if (Array.isArray(data) && data.length > 0) {
          setSelectedPaymentMethod(String(data[0].id));
        }
      } catch (error) {
        console.error(error);
      }
    };

    loadPaymentMethods();
  }, [open]);

  // Por defecto descuenta de la caja si el medio es efectivo; el usuario puede cambiarlo.
  useEffect(() => {
    const medio = paymentMethods.find((m) => String(m.id) === selectedPaymentMethod);
    setAfectaCaja(!!medio?.esEfectivo);
  }, [selectedPaymentMethod, paymentMethods]);

  const handleDialogClose = () => {
    setOpen(false);
    setFormData(getDefaultFormValues());
    setSelectedPaymentMethod("");
    setAfectaCaja(false);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);

    const payload = {
      nombre: formData.nombre.trim(),
      tipo: formData.tipo,
      fecha: formData.fecha,
      observaciones: formData.observaciones?.trim() || undefined,
      total: Number(formData.total),
      medioId: Number(selectedPaymentMethod),
      afectaCaja,
    };

    try {
      gastoSchema.parse(payload);

      const response = await fetch("/api/gastos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const responseData = await response.json().catch(() => null);
        throw new Error(responseData?.error || "No se pudo crear el gasto");
      }

      const createdGasto: Gasto = await response.json();
      onGastoAdded(createdGasto);
      toast.success("Gasto agregado correctamente");
      handleDialogClose();
    } catch (error) {
      if (error instanceof ZodError) {
        toast.error(error.issues[0]?.message || "Datos de gasto inválidos");
      } else {
        toast.error(error instanceof Error ? error.message : "Error al crear el gasto");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFieldChange = (
    field: keyof ReturnType<typeof getDefaultFormValues>,
    value: string
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <Dialog
      aria-modal
      open={open}
      onClose={handleDialogClose}
      PaperProps={{
        component: "form",
        onSubmit: handleSubmit,
        sx: {
          width: "40vw",
          minWidth: "360px",
        },
      }}
    >
      <DialogTitle>Agregar gasto</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
        <TextField
          required
          id="nombre"
          name="nombre"
          label="Nombre"
          variant="standard"
          fullWidth
          value={formData.nombre}
          onChange={(event) => handleFieldChange("nombre", event.target.value)}
        />
        <FormControl variant="standard" fullWidth>
          <InputLabel id="tipo-gasto-label">Tipo de gasto</InputLabel>
          <Select
            labelId="tipo-gasto-label"
            id="tipo"
            name="tipo"
            value={formData.tipo}
            onChange={(event: SelectChangeEvent<string>) =>
              handleFieldChange("tipo", event.target.value)
            }
            label="Tipo de gasto"
          >
            {TipoGastoEnum.options.filter((option) => option !== "Sueldos" || puedeSueldos).map((option) => (
              <MenuItem key={option} value={option}>
                {option.replace('_', ' ')}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <TextField
          required
          id="fecha"
          name="fecha"
          label="Fecha"
          type="date"
          variant="standard"
          fullWidth
          value={formData.fecha}
          onChange={(event) => handleFieldChange("fecha", event.target.value)}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          required
          id="total"
          name="total"
          label="Total"
          type="number"
          inputProps={{ min: 0, step: 1 }}
          variant="standard"
          fullWidth
          value={formData.total}
          onChange={(event) => handleFieldChange("total", event.target.value)}
        />
        <FormControl variant="standard" fullWidth>
          <InputLabel id="metodo-pago-label">Método de pago</InputLabel>
          <Select
            labelId="metodo-pago-label"
            id="metodoPago"
            name="metodoPago"
            value={selectedPaymentMethod}
            onChange={(event: SelectChangeEvent<string>) =>
              setSelectedPaymentMethod(event.target.value)
            }
            label="Método de pago"
          >
            {paymentMethods.length === 0 ? (
              <MenuItem value="" disabled>
                No hay métodos disponibles
              </MenuItem>
            ) : (
              paymentMethods.map((method) => (
                <MenuItem key={method.id} value={String(method.id)}>
                {/* Solo dejo la primera letra en mayúscula */}
                  {method.nombre.charAt(0).toUpperCase() + method.nombre.slice(1).toLowerCase()}
                </MenuItem>
              ))
            )}
          </Select>
        </FormControl>
        <FormControl>
          <FormControlLabel
            control={<Checkbox checked={afectaCaja} onChange={(e) => setAfectaCaja(e.target.checked)} />}
            label={esEfectivo ? ETIQUETA_RESTA_CAJA : "Descontar este gasto del resumen del día"}
          />
          {esEfectivo && (
            <FormHelperText>
              {afectaCaja
                ? "Se paga con efectivo de la caja: no puede superar lo disponible."
                : "Se paga con efectivo que no es de la caja: el gasto queda registrado y la caja no cambia."}
            </FormHelperText>
          )}
        </FormControl>
        <TextField
          id="observaciones"
          name="observaciones"
          label="Observaciones"
          variant="standard"
          fullWidth
          multiline
          minRows={3}
          value={formData.observaciones}
          onChange={(event) => handleFieldChange("observaciones", event.target.value)}
        />
      </DialogContent>
      <DialogActions sx={{ color: "black" }}>
        <Button onClick={handleDialogClose} color="inherit">
          Cancelar
        </Button>
        <Button type="submit" color="success" variant="contained" disabled={isSubmitting}>
          {isSubmitting ? "Guardando..." : "Agregar"}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
