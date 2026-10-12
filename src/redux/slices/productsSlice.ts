// Importes de terceros
import axios from "axios";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { toast } from "sonner";
// Importes propios
import {
  CategoryTypes,
  ProductTypes,
  SupplierTypes,
} from "@/types/CommonTypes";
import { localURL, status } from "@/utils/Utils";
import { StatusTypes } from "@/utils/Commons";
import { cleanObjectNullValues } from "@/utils/Functions";
import { mensajeDeError } from "@/lib/mensajeDeError";
import type { AjusteStockDatos, CrearProductoDatos, IngresoStockDatos } from "@/types/productosSchemas";

interface productsSliceType {
  categories: Array<CategoryTypes>;
  error: null;
  products: Array<ProductTypes>;
  suppliers: Array<SupplierTypes>;
  statusCategories: StatusTypes;
  statusProducts: StatusTypes;
  statusSuppliers: StatusTypes;
}

const initialState: productsSliceType = {
  categories: [],
  error: null,
  products: [],
  suppliers: [],
  statusCategories: "idle",
  statusProducts: "idle",
  statusSuppliers: "idle",
};

//* categorías
export const addCategory = createAsyncThunk(
  "products/addCategories",
  async (nombre: string) => {
    try {
      const res = await axios.post(`${localURL}/api/categories`, {
        nombre: nombre,
      });
      toast.success("Se ha creado la categoría");
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo eliminar la categoría");
    }
  }
);

export const deleteCategory = createAsyncThunk(
  "products/deleteCategories",
  async (id: string) => {
    try {
      const res = await axios.delete(`${localURL}/api/categories/${id}`);
      toast.success("Se ha eliminado la categoría");
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo eliminar la categoría");
    }
  }
);

export const getCategories = createAsyncThunk(
  "products/getCategories",
  async () => {
    try {
      const res = await axios.get(`${localURL}/api/categories`);
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo obtener las categorías");
    }
  }
);

//* Productos

export const addProduct = createAsyncThunk<ProductTypes, CrearProductoDatos, { rejectValue: string }>(
  "products/addProducts",
  async (datos, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/products`, datos);
      toast.success("Se ha agregado el producto");
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "ERROR: No se pudo añadir el producto");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

// Da de baja (el producto conserva su historial y se puede reactivar).
export const deleteProduct = createAsyncThunk<ProductTypes, string, { rejectValue: string }>(
  "products/deleteProducts",
  async (id, { rejectWithValue }) => {
    try {
      const res = await axios.delete(`${localURL}/api/products/${id}`);
      toast.success("Se dio de baja el producto");
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "ERROR: No se pudo dar de baja el producto");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const reactivarProducto = createAsyncThunk<ProductTypes, string, { rejectValue: string }>(
  "products/reactivar",
  async (id, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/products/${id}/reactivar`);
      toast.success("Producto reactivado");
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "ERROR: No se pudo reactivar el producto");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const ajustarStock = createAsyncThunk<ProductTypes, { id: string; datos: AjusteStockDatos }, { rejectValue: string }>(
  "products/ajustarStock",
  async ({ id, datos }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/products/${id}/ajuste`, datos);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "ERROR: No se pudo ajustar el stock");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const ingresarStock = createAsyncThunk<ProductTypes, { id: string; datos: IngresoStockDatos }, { rejectValue: string }>(
  "products/ingresarStock",
  async ({ id, datos }, { rejectWithValue }) => {
    try {
      const res = await axios.post(`${localURL}/api/products/${id}/ingreso`, datos);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "ERROR: No se pudo ingresar el stock");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

export const getProducts = createAsyncThunk(
  "products/getProducts",
  async () => {
    try {
      const res = await axios.get(`${localURL}/api/products`);
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo obtener los productos");
    }
  }
);

export const modifyProduct = createAsyncThunk<ProductTypes, ProductTypes, { rejectValue: string }>(
  "products/modifyProducts",
  async (data, { rejectWithValue }) => {
    try {
      const res = await axios.put(`${localURL}/api/products/${data.id}`, data);
      return res.data;
    } catch (e) {
      const mensaje = mensajeDeError(e, "ERROR: No se pudo modificar el producto");
      toast.error(mensaje);
      return rejectWithValue(mensaje);
    }
  }
);

//* Proveedores

export const addSupplier = createAsyncThunk(
  "products/addSupplier",
  async (data: SupplierTypes) => {
    try {
      const res = await axios.post(
        `${localURL}/api/suppliers`,
        cleanObjectNullValues(data)
      );
      toast.success("Se ha agregado al proveedor");
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo añadir el proveedor");
    }
  }
);

export const deleteSupplier = createAsyncThunk(
  "products/deleteSuppliers",
  async (id: string) => {
    try {
      const res = await axios.delete(`${localURL}/api/suppliers/${id}`);
      toast.success("Se ha eliminado el proveedor");
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo eliminar el proveedor");
    }
  }
);

export const getSuppliers = createAsyncThunk(
  "products/getSuppliers",
  async () => {
    try {
      const res = await axios.get(`${localURL}/api/suppliers`);
      return res.data;
    } catch {
      toast.error("ERROR: No se pudo obtener los proveedores");
    }
  }
);

const productsSlice = createSlice({
  name: "products",
  initialState: initialState,
  reducers: {},
  extraReducers: (builder) => {
    // addCategory
    builder.addCase(addCategory.fulfilled, () => {
      getCategories();
    });
    // deleteCategory
    builder.addCase(deleteCategory.fulfilled, () => {
      getCategories();
    });
    // getCategories
    builder.addCase(getCategories.pending, (state) => {
      state.statusCategories = status.pending;
    });
    builder.addCase(getCategories.fulfilled, (state, { payload }) => {
      state.statusCategories = status.succeded;
      state.categories = payload;
    });
    // getProducts
    builder.addCase(getProducts.pending, (state) => {
      state.statusProducts = status.pending;
    });
    builder.addCase(getProducts.fulfilled, (state, { payload }) => {
      state.statusProducts = status.succeded;
      state.products = payload;
    });
    // ajustarStock / ingresarStock: se reemplaza el producto por la versión del servidor
    const reemplazarProducto = (state: typeof initialState, producto: ProductTypes) => {
      state.products = state.products.map((p) => (p.id === producto.id ? producto : p));
    };
    builder.addCase(ajustarStock.fulfilled, (state, { payload }) => reemplazarProducto(state, payload));
    builder.addCase(ingresarStock.fulfilled, (state, { payload }) => reemplazarProducto(state, payload));
    // addSuppliers
    builder.addCase(addSupplier.pending, (state) => {
      state.statusSuppliers = status.pending;
    });
    builder.addCase(addSupplier.fulfilled, (state) => {
      state.statusSuppliers = status.succeded;
    });
    // getSuppliers
    builder.addCase(getSuppliers.pending, (state) => {
      state.statusSuppliers = status.pending;
    });
    builder.addCase(getSuppliers.fulfilled, (state, { payload }) => {
      state.statusSuppliers = status.succeded;
      state.suppliers = payload;
    });
    // deleteSupplier
    builder.addCase(deleteSupplier.pending, (state) => {
      state.statusSuppliers = status.pending;
    });
    builder.addCase(deleteSupplier.fulfilled, (state) => {
      state.statusSuppliers = status.succeded;
    });
  },
});

export default productsSlice.reducer;
