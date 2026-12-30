// Importes de terceros
import { configureStore } from "@reduxjs/toolkit";
// Importes propios
import productsSlice from "./slices/productsSlice";
import salesSlice from "./slices/salesSlice";
import sesionSlice from "./slices/sesionSlice";

const store = configureStore({
  devTools: true,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false,
    }),
  reducer: {
    productos: productsSlice,
    ventas: salesSlice,
    sesion: sesionSlice,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
