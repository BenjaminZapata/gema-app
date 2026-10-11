import axios from "axios";
import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { Rol } from "@/lib/auth/permisos";
import { localURL } from "@/utils/Utils";

export interface UsuarioActual {
  id: number;
  nombre: string;
  rol: Rol;
}

interface SesionState {
  usuario: UsuarioActual | null;
  estado: "idle" | "pending" | "succeded" | "failed";
}

const initialState: SesionState = { usuario: null, estado: "idle" };

export const cargarSesion = createAsyncThunk("sesion/cargar", async () => {
  const res = await axios.get<UsuarioActual>(`${localURL}/api/auth/yo`);
  return res.data;
});

const sesionSlice = createSlice({
  name: "sesion",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(cargarSesion.pending, (state) => {
      state.estado = "pending";
    });
    builder.addCase(cargarSesion.fulfilled, (state, { payload }) => {
      state.estado = "succeded";
      state.usuario = payload;
    });
    builder.addCase(cargarSesion.rejected, (state) => {
      state.estado = "failed";
      state.usuario = null;
    });
  },
});

export default sesionSlice.reducer;
