// src/services/auth.ts
import { api } from "./api";

export type Role = {
  id: number;
  key: string;
  name: string;
};

export type User = {
  id: number;
  name: string;
  email: string | null;
  dni: string | null;
  email_verified_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type LoginPayload = { token?: string; user: User; roles: Role[] };

function extractToken(raw: any): string | undefined {
  const t =
    raw?.token ??
    raw?.access_token ??
    raw?.data?.token ??
    raw?.data?.access_token ??
    raw?.data?.data?.token ??
    raw?.data?.data?.access_token ??
    undefined;

  return typeof t === "string" && t.trim() ? t.trim() : undefined;
}

function looksLikeUser(x: any) {
  return x && (x.id || x.name || x.email || x.dni);
}

function extractUser(raw: any): User | null {
  const container = raw?.data?.data ?? raw?.data ?? raw;

  if (container?.user) return container.user as User;
  if (looksLikeUser(container)) return container as User;

  if (looksLikeUser(raw)) return raw as User;
  return null;
}

function extractRoles(raw: any): Role[] {
  const container = raw?.data?.data ?? raw?.data ?? raw;

  const r = container?.roles ?? raw?.roles ?? raw?.data?.roles ?? raw?.data?.data?.roles;
  return Array.isArray(r) ? (r as Role[]) : [];
}

export async function login(identifier: string, password: string): Promise<LoginPayload> {
  // ✅ Mandamos email como tu backend espera, pero también identifier como extra (no molesta en Laravel)
  const res = await api.post("/auth/login", {
    email: identifier,      // tu backend ya está usando esto
    identifier,             // extra por compatibilidad
    password,
  });

  const raw = res.data;

  const token = extractToken(raw);
  const user = extractUser(raw);
  const roles = extractRoles(raw);

  if (!user) {
    // Para que no salga "Error inesperado" sin contexto
    throw new Error("Login OK pero no llegó 'user' en la respuesta del servidor");
  }

  return { token, user, roles };
}

export async function me(): Promise<{ user: User; roles: Role[] }> {
  const res = await api.get("/auth/me");
  const raw = res.data;

  const user = extractUser(raw);
  const roles = extractRoles(raw);

  if (!user) {
    throw new Error("No llegó 'user' en /auth/me");
  }

  return { user, roles };
}

export async function logout(): Promise<void> {
  await api.post("/auth/logout");
}
