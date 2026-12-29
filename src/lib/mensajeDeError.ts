import axios from "axios";

// El mensaje que mandó el servidor ({ error }) o uno genérico.
export function mensajeDeError(e: unknown, porDefecto: string): string {
  return axios.isAxiosError(e) && typeof e.response?.data?.error === "string" ? e.response.data.error : porDefecto;
}
