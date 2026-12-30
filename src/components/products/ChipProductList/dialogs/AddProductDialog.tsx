import { useState, useEffect } from "react";
import {
  Box,
  Button,
  capitalize,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Tooltip,
  Theme,
  useTheme,
} from "@mui/material";
import { Add } from "@mui/icons-material";
import { toast } from "sonner";
import { ZodError } from "zod";
import { ChipProductListButton } from "../ChipProductListButton";
import { addProductsInputs } from "@/utils/Utils";
import { CreateProductFormData, createProductSchema } from "@/types/validationSchemas";
import { addProduct, getProducts } from "@/redux/slices/productsSlice";
import { CustomInput } from "@/components/commons/CustomInput";
import { useAppDispatch, useAppSelector } from "@/hooks/reduxHooks";
import type { CrearProductoDatos } from "@/types/productosSchemas";

// Helper para inicializar el formulario para un nuevo producto
const getInitialFormValues = (): Record<
  string,
  string | string[] | number | null
> => {
  const defaults: Record<string, string | string[] | number | null> = {};
  addProductsInputs.forEach((input) => {
    if (input.nombre === "tiendaonline") {
      defaults[input.nombre] = "false";
    } else if (input.type === "date") {
      defaults[input.nombre] = null;
    } else {
      defaults[input.nombre] = "";
    }
  });
  return defaults;
};

interface AddProductDialogProps {
  // Usado por "Ingreso de stock": sin botón propio, se abre desde afuera con el código ya cargado.
  controlado?: { abierto: boolean; codigo: string; onCerrar: () => void; onCreado: () => void };
}

export const AddProductDialog = ({ controlado }: AddProductDialogProps = {}) => {
  const [open, setOpen] = useState(false);
  const abierto = controlado ? controlado.abierto : open;
  const { categories, suppliers } = useAppSelector((state) => state.productos);
  const dispatch = useAppDispatch();
  const theme = useTheme();

  const [formData, setFormData] =
    useState<Record<string, string | string[] | number | null>>(
      getInitialFormValues
    );
  const [isFormInvalid, setIsFormInvalid] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [fieldErrors, setFieldErrors] = useState<
    Record<string, string | undefined>
  >({});

  const handleClickOpen = () => {
    if (!suppliers?.length || !categories?.length) {
      toast.error("Primero debe cargar categorías y proveedores.");
      return;
    }
    setFormData(getInitialFormValues());
    setIsFormInvalid(true);
    setFieldErrors({});
    setOpen(true);
  };

  const handleClose = () => {
    if (controlado) controlado.onCerrar();
    else setOpen(false);
  };

  useEffect(() => {
    if (!controlado?.abierto) return;
    setFormData({ ...getInitialFormValues(), id: controlado.codigo });
    setFieldErrors({});
  }, [controlado?.abierto, controlado?.codigo]);

  // Validación con Zod cada vez que formData cambie
  useEffect(() => {
    if (!abierto || !categories?.length || !suppliers?.length) {
      return;
    }

    try {
      createProductSchema.parse(formData);
      setIsFormInvalid(false);
      setFieldErrors({});
    } catch (err) {
      setIsFormInvalid(true);
      if (err instanceof ZodError) {
        const newErrors: Record<string, string | undefined> = {};
        err.errors.forEach((e) => {
          if (e.path.length > 0) {
            newErrors[e.path[0] as string] = e.message;
          }
        });
        setFieldErrors(newErrors);
      } else {
        setFieldErrors({});
      }
    }
  }, [formData, abierto, categories, suppliers]);

  const handleInputChange = (
    name: string,
    value: string | string[] | number | null
  ) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleActualSubmit = async () => {
    setIsSubmitting(true);
    try {
      const validatedData = createProductSchema.parse(
        formData
      ) as CreateProductFormData;

      const resultado = await dispatch(addProduct(validatedData as unknown as CrearProductoDatos));
      // Si el servidor rechazó (por ejemplo, código repetido), el formulario queda abierto.
      if (addProduct.fulfilled.match(resultado)) {
        await dispatch(getProducts());
        controlado?.onCreado();
        handleClose();
      }
    } catch (err: any) {
      if (err instanceof ZodError) {
        const newErrors: Record<string, string | undefined> = {};
        err.errors.forEach((e) => {
          if (e.path.length > 0) {
            newErrors[e.path[0] as string] = e.message;
          }
        });
        setFieldErrors(newErrors);
        toast.error("Por favor, corrige los errores en el formulario.");
      } else {
        console.error("Error al agregar producto:", err);
        const errorMessage =
          err?.response?.data?.message ||
          err.message ||
          "Error al agregar el producto.";
        toast.error(errorMessage);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const tooltipTitle =
    !suppliers?.length || !categories?.length
      ? capitalize(
          `${[
            !suppliers?.length ? "proveedores" : null,
            !categories?.length ? "categorías" : null,
          ]
            .filter((v) => v !== null)
            .join(" y ")} faltantes`
        )
      : "Agregar producto";

  return (
    <>
      {!controlado && (
      <Tooltip disableInteractive title={tooltipTitle}>
        <Box component={"span"}>
          {" "}
          <ChipProductListButton
            variant="contained"
            color="success"
            disabled={!suppliers?.length || !categories?.length}
            onClick={handleClickOpen}
            sx={(theme) => ({
              background: theme.palette.success.main,
              borderBottomRightRadius: theme.spacing(0),
              borderTopRightRadius: theme.spacing(0),
            })}
          >
            <Add
              sx={(theme) => ({ color: theme.palette.primary.contrastText })}
            />
          </ChipProductListButton>
        </Box>
      </Tooltip>
      )}
      <Dialog
        aria-modal
        open={abierto}
        onClose={handleClose}
        PaperProps={{
          component: "form",
          onSubmit: (e: React.FormEvent) => {
            e.preventDefault();
            handleActualSubmit();
          },
        }}
        sx={{
          "& .MuiDialog-paper": {
            width: "50vw",
            minWidth: (theme: Theme) => theme.spacing(60),
          },
        }}
      >
        <DialogTitle>Agregar un producto</DialogTitle>
        <DialogContent
          sx={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            gap: (theme: Theme) => theme.spacing(2),
            pt: (theme: Theme) => `${theme.spacing(1)} !important`,
          }}
        >
          {addProductsInputs.map((inputConfig) => (
            <CustomInput
              key={inputConfig.nombre}
              data={inputConfig}
              currentFieldValue={formData[inputConfig.nombre]}
              onValueChange={handleInputChange}
              isEditMode={false}
              fieldError={fieldErrors[inputConfig.nombre]}
              sx={{
                width: { xs: "100%", sm: `calc(50% - ${theme.spacing(1)})` },
              }}
            />
          ))}
        </DialogContent>
        <DialogActions
          sx={{
            color: (theme: Theme) => theme.palette.common.black,
            px: 3,
            pb: 2,
          }}
        >
          <Button onClick={handleClose} color="inherit">
            Cancelar
          </Button>
          <Button
            color="success"
            disabled={isFormInvalid || isSubmitting} // Habilitar basado en el estado de validación
            type="submit"
            variant="contained"
          >
            Agregar
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};
