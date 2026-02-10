import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import * as auth from "../services/auth";
import { api, getApiErrorMessage } from "../services/api";

export type Role = {
  id: number;
  key: string;
  name: string;
};

type AuthState = {
  user: auth.User | null;
  roles: Role[];
  loading: boolean;
  error: string | null;

  isAdmin: boolean;
  isStudent: boolean;

  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

const TOKEN_KEY = "token";

/** ✅ Aplica (o limpia) Authorization en Axios para siguientes requests (me, roles, etc.) */
function applyTokenToApi(token: string | null) {
  if (token && token.trim() && token !== "undefined" && token !== "null") {
    api.defaults.headers.common.Authorization = `Bearer ${token.trim()}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

function extractToken(payload: any): string | null {
  const t =
    payload?.token ??
    payload?.access_token ??
    payload?.data?.token ??
    payload?.data?.access_token ??
    null;

  return typeof t === "string" && t.trim() ? t.trim() : null;
}

// Soporta respuestas tipo:
// A) { user, roles, token }
// B) { roles, ...userFields }
// C) { user: {...}, roles: [...] } (sin token)
// D) { data: { user/roles/token... } }
function extractUser(payload: any): any {
  if (payload?.user) return payload.user;
  if (payload?.data?.user) return payload.data.user;

  const looksLikeUser =
    payload && (payload.id || payload.name || payload.email || payload.dni);
  if (looksLikeUser) return payload;

  const looksLikeUserInData =
    payload?.data && (payload.data.id || payload.data.name || payload.data.email || payload.data.dni);
  return looksLikeUserInData ? payload.data : null;
}

function extractRoles(payload: any): Role[] {
  const r = payload?.roles ?? payload?.data?.roles;
  if (!Array.isArray(r)) return [];
  return r as Role[];
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<auth.User | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function clearAuth() {
    setUser(null);
    setRoles([]);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem("user");
    localStorage.removeItem("roles");
    applyTokenToApi(null); // ✅ limpia header Authorization
  }

  function setAuthPayload(payload: any) {
    const u = extractUser(payload);
    const r = extractRoles(payload);
    setUser(u ?? null);
    setRoles(r);
  }

  async function refresh() {
    setError(null);

    // ✅ fallback visual: recupera cache local (si existe)
    try {
      const cachedUser = localStorage.getItem("user");
      const cachedRoles = localStorage.getItem("roles");
      if (cachedUser) setUser(JSON.parse(cachedUser));
      if (cachedRoles) setRoles(JSON.parse(cachedRoles));
    } catch {
      // ignore
    }

    const token = localStorage.getItem(TOKEN_KEY);
    applyTokenToApi(token); // ✅ importantísimo para que /me lleve Bearer si existe

    const canTryMe =
      (token && token !== "undefined" && token !== "null" && token.trim() !== "") ||
      api.defaults.withCredentials === true; // por si algún día usas cookies

    if (!canTryMe) {
      setLoading(false);
      return;
    }

    try {
      const payload = await auth.me(); // ideal: { user, roles }
      setAuthPayload(payload);

      localStorage.setItem("user", JSON.stringify(extractUser(payload) ?? null));
      localStorage.setItem("roles", JSON.stringify(extractRoles(payload)));
    } catch {
      clearAuth();
    } finally {
      setLoading(false);
    }
  }





  async function signIn(identifier: string, password: string) {
  setError(null);
  setLoading(true);

  try {
    const payload = await auth.login(identifier, password);

    const token = extractToken(payload);
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);

    applyTokenToApi(token);

    // ✅ CLAVE: luego del login, trae el user+roles reales desde /auth/me
    let finalPayload: any = payload;
    try {
      finalPayload = await auth.me(); // { user, roles }
    } catch {
      // si falla /me, al menos usamos lo que vino en login
    }

    setAuthPayload(finalPayload);

    localStorage.setItem("user", JSON.stringify(extractUser(finalPayload) ?? null));
    localStorage.setItem("roles", JSON.stringify(extractRoles(finalPayload)));
  } catch (e) {
    clearAuth();
    setError(getApiErrorMessage(e));
    throw e;
  } finally {
    setLoading(false);
  }
}





  async function signOut() {
    setError(null);
    setLoading(true);

    try {
      await auth.logout();
    } catch (e) {
      setError(getApiErrorMessage(e));
    } finally {
      clearAuth();
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isAdmin = roles.some((r) => r.key === "admin");
  const isStudent = roles.some((r) => r.key === "student");

  const value = useMemo<AuthState>(
    () => ({
      user,
      roles,
      loading,
      error,
      isAdmin,
      isStudent,
      signIn,
      signOut,
      refresh,
    }),
    [user, roles, loading, error, isAdmin, isStudent]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
