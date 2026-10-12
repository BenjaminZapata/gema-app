// Importes de terceros
import axios from "axios";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { toast } from "sonner";
// Importes propios
import { PaymentMethodsTypes, SalesTypes } from "@/types/CommonTypes";
import type { CrearVentaDatos, ModificarVentaDatos } from "@/types/ventasSchemas";
import { localURL, status } from "@/utils/Utils";
import { StatusTypes } from "@/utils/Commons";

interface salesSliceTypes {
  error: null | string;
  paymentMethods: Array<PaymentMethodsTypes>;
  sales: SalesTypes[];
  statusPaymentMethods: StatusTypes;
  statusSales: StatusTypes;
}

const initialState: salesSliceTypes = {
  error: null,
  paymentMethods: [],
  sales: [],
  statusPaymentMethods: "idle",
  statusSales: "idle",
};

//* metodos de pago
export const addPaymentMethod = createAsyncThunk(
  "sales/addPaymentMethod",
  async (data: { nombre: string; observaciones?: string }) => {
    try {
      const res = await axios.post(`${localURL}/api/paymentmethods`, {
        nombre: data.nombre,
        observaciones: data.observaciones,
      });
      toast.success("Se ha creado el metodo de pago");
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo eliminar el metodo de pago");
    }
  }
);

export const deletePaymentMethod = createAsyncThunk(
  "sales/deletePaymentMethod",
  async (id: string) => {
    try {
      const res = await axios.delete(`${localURL}/api/paymentmethods/${id}`);
      toast.success("Se ha eliminado el metodo de pago");
      return res.data;
    } catch (e) {
      // Por ejemplo, "Ese medio de pago tiene ventas registradas".
      toast.error(mensajeDeError(e, "ERROR: No se pudo eliminar el metodo de pago"));
    }
  }
);

export const getPaymentMethods = createAsyncThunk(
  "sales/getPaymentMethods",
  async () => {
    try {
      const res = await axios.get(`${localURL}/api/paymentmethods`);
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo obtener los metodos de pago");
    }
  }
);

//* ventas
const mensajeDeError = (e: unknown, porDefecto: string): string =>
  axios.isAxiosError(e) && typeof e.response?.data?.error === "string" ? e.response.data.error : porDefecto;

export const addSale = createAsyncThunk<SalesTypes, CrearVentaDatos, { rejectValue: string }>(
  "sales/addSale",
  async (datos, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/sales`, datos);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo registrar la venta");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const anularVenta = createAsyncThunk<SalesTypes, { id: number; motivo: string }, { rejectValue: string }>(
  "sales/anularVenta",
  async ({ id, motivo }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/sales/${id}/anular`, { motivo });
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo anular la venta");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const modificarVenta = createAsyncThunk<SalesTypes, { id: number; datos: ModificarVentaDatos }, { rejectValue: string }>(
  "sales/modificarVenta",
  async ({ id, datos }, { rejectWithValue }) => {
    try {
      const res = await axios.put(`${localURL}/api/sales/${id}`, datos);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "No se pudo modificar la venta");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const getSales = createAsyncThunk("sales/getSales", async () => {
  try {
    const res = await axios.get(`${localURL}/api/sales`);
    return res.data;
  } catch {
    toast.error("ERROR: No se pudo obtener las ventas");
  }
});


const salesSlice = createSlice({
  name: "salesSlice",
  initialState: initialState,
  reducers: {},
  extraReducers: (builder) => {
    // addPaymentMethod
    builder.addCase(addPaymentMethod.fulfilled, () => {
      getPaymentMethods();
    });
    // deletePaymentMethod
    builder.addCase(deletePaymentMethod.fulfilled, () => {
      getPaymentMethods();
    });
    // getPaymentMethods
    builder.addCase(getPaymentMethods.pending, (state) => {
      state.statusPaymentMethods = status.pending;
    });
    builder.addCase(getPaymentMethods.fulfilled, (state, { payload }) => {
      state.statusPaymentMethods = status.succeded;
      state.paymentMethods = payload;
    });
    // addSale: la venta nueva va primero (la lista está ordenada por fecha descendente)
    builder.addCase(addSale.fulfilled, (state, { payload }) => {
      state.sales.unshift(payload);
    });
    // anularVenta / modificarVenta: se reemplaza la venta por la versión del servidor
    const reemplazar = (state: salesSliceTypes, venta: SalesTypes) => {
      state.sales = state.sales.map((s) => (s.id === venta.id ? venta : s));
    };
    builder.addCase(anularVenta.fulfilled, (state, { payload }) => reemplazar(state, payload));
    builder.addCase(modificarVenta.fulfilled, (state, { payload }) => reemplazar(state, payload));
    // getSales
    builder.addCase(getSales.pending, (state) => {
      state.statusSales = status.pending;
    });
    builder.addCase(getSales.fulfilled, (state, { payload }) => {
      state.statusSales = status.succeded;
      state.sales = payload;
    });
    builder.addCase(getSales.rejected, (state) => {
      state.statusSales = status.failed;
      toast.error("Hubo un error al obtener las ventas");
    });
  },
});

export default salesSlice.reducer;
