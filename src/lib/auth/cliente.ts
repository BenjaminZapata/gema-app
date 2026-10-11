// Solo cliente. Redirige a /login ante 401 y avisa ante 403, para axios y fetch.
import axios from "axios";
import { toast } from "sonner";

export const RUTAS_PUBLICAS = ["/login", "/setup"];

const MENSAJE_403 = "No tenés permiso para realizar esta acción";

function irALogin() {
  if (!RUTAS_PUBLICAS.includes(window.location.pathname)) window.location.href = "/login";
}

let instalado = false;

export function instalarInterceptores() {
  if (instalado || typeof window === "undefined") return;
  instalado = true;

  axios.interceptors.response.use(
    (respuesta) => respuesta,
    (error) => {
      const status = error?.response?.status;
      if (status === 401) irALogin();
      if (status === 403) toast.error(MENSAJE_403);
      return Promise.reject(error);
    }
  );

  const fetchOriginal = window.fetch.bind(window);
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const respuesta = await fetchOriginal(...args);
    if (respuesta.status === 401) irALogin();
    if (respuesta.status === 403) toast.error(MENSAJE_403);
    return respuesta;
  };
}
