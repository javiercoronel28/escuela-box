// src/services/api.ts
import axios from "axios";

/**
 * ENV recomendadas:
 * - VITE_API_URL=https://api.eltigrecorporacion.com   (SIN /api)
 *   => baseURL final: https://api.eltigrecorporacion.com/api
 *
 * (Opcional) Si tú ya guardas con /api:
 * - VITE_API_BASE_URL=https://api.eltigrecorporacion.com/api
 */

const TOKEN_KEY = "token";

function trimSlashEnd(v: string) {
  return v.replace(/\/+$/, "");
}

const ENV_API_URL = String(import.meta.env.VITE_API_URL ?? "").trim();
const ENV_API_BASE_URL = String(import.meta.env.VITE_API_BASE_URL ?? "").trim();

const baseURL = (() => {
  if (ENV_API_BASE_URL) return trimSlashEnd(ENV_API_BASE_URL);
  if (ENV_API_URL) return `${trimSlashEnd(ENV_API_URL)}/api`;
  return "http://localhost:8000/api";
})();

function normalizeUrl(url?: string) {
  if (!url) return url;
  if (/^https?:\/\//i.test(url)) return url;

  let u = String(url).trim();
  if (!u.startsWith("/")) u = `/${u}`;

  // si baseURL ya tiene /api y alguien pide /api/xxx => quitamos el /api del inicio
  if (baseURL.endsWith("/api") && u.startsWith("/api/")) {
    u = u.replace(/^\/api(?=\/)/, "");
  }

  // evita dobles slashes (excepto http(s)://)
  u = u.replace(/\/{2,}/g, "/");
  return u;
}

export const api = axios.create({
  baseURL,
  withCredentials: false, // ✅ usando Bearer (sin cookies)
  headers: {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
    // OJO: NO forces Content-Type global aquí, lo manejamos en interceptor (por FormData)
  },
});

// ✅ Request interceptor: normaliza URL + aplica token + setea Content-Type solo si corresponde
api.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};

  // ✅ normaliza /api/api
  const originalUrl = config.url;
  config.url = normalizeUrl(config.url);

  if (originalUrl && config.url && originalUrl !== config.url) {
    console.warn("⚠️ Ruta corregida automáticamente:", originalUrl, "→", config.url);
  }

  // ✅ Bearer token si existe y es válido
  const raw = localStorage.getItem(TOKEN_KEY);
  const token = raw ? raw.trim() : "";

  if (token && token !== "undefined" && token !== "null") {
    (config.headers as any).Authorization = `Bearer ${token}`;
  } else {
    delete (config.headers as any).Authorization;
  }

  // ✅ Content-Type: si es FormData, NO lo fijes (axios pone boundary)
  const isFormData =
    typeof FormData !== "undefined" && config.data instanceof FormData;

  if (isFormData) {
    delete (config.headers as any)["Content-Type"];
  } else {
    // si no es FormData, trabajamos JSON
    (config.headers as any)["Content-Type"] =
      (config.headers as any)["Content-Type"] || "application/json";
  }

  return config;
});

export function getApiErrorMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) return "Error inesperado";
  if (!error.response) return "Sin respuesta del servidor (red / CORS / backend apagado)";

  const data: any = error.response.data;

  // Laravel suele mandar message o errors
  if (data?.message) return String(data.message);
  if (data?.error) return String(data.error);

  if (data?.errors && typeof data.errors === "object") {
    const firstKey = Object.keys(data.errors)[0];
    const firstVal = Array.isArray(data.errors[firstKey])
      ? data.errors[firstKey][0]
      : data.errors[firstKey];
    if (firstVal) return String(firstVal);
  }

  if (typeof data === "string" && data.trim()) return data;

  return `Error HTTP ${error.response.status}`;
}
