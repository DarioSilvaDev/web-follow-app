"use client";

import { createContext, useCallback, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { SessionUser } from "@/types/auth";
import { clearActiveContext } from "@/lib/active-context";
import {
  sessionQueryKey,
  sessionQueryOptions,
  useSessionQuery,
} from "@/hooks/use-session-query";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  status: AuthStatus;
  user: SessionUser | null;
  /** true si GET /auth/me falló (red caída o 401 sin sesión recuperable). */
  isSessionError: boolean;
  /** Reload session from /auth/me (called after login, etc.) */
  refreshSession: () => Promise<SessionUser | null>;
  /** Load session and return the user (or null) */
  loadSession: () => Promise<SessionUser | null>;
  /** Clear session state (used after logout / refresh failure) */
  clearSession: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Fachada de la sesión sobre la ÚNICA query de identidad (`["session"]`,
 * ver use-session-query.ts).
 *
 * - `status`: `isPending → "loading"`, datos → `"authenticated"`,
 *   error o sin datos → `"unauthenticated"`.
 * - `refreshSession()` / `loadSession()`: refetch forzado de esa query
 *   (staleTime 0), así actualizan a TODOS los consumidores a la vez.
 * - `clearSession()`: deja la query en null (logout) y resetea el contexto
 *   activo.
 *
 * No crea estado propio: cualquier observer de `["session"]` (p. ej.
 * useSessionPermissions) ve exactamente la misma identidad.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useSessionQuery();

  const status: AuthStatus = isPending
    ? "loading"
    : isError || !data
      ? "unauthenticated"
      : "authenticated";

  const loadSession = useCallback(async (): Promise<SessionUser | null> => {
    try {
      // staleTime 0: refreshSession SIEMPRE revalida contra el backend. Sin
      // este override, fetchQuery devolvería la caché fresca sin ir a la red.
      return await queryClient.fetchQuery({
        ...sessionQueryOptions(),
        staleTime: 0,
      });
    } catch {
      return null;
    }
  }, [queryClient]);

  const refreshSession = useCallback(
    async (): Promise<SessionUser | null> => loadSession(),
    [loadSession],
  );

  const clearSession = useCallback(() => {
    // F-020 / RF-3 + milstone consignación (D-TL-12): logout resetea el
    // contexto activo a null (WORKSHOP o DEALERSHIP). Si no, el próximo
    // login hereda un contexto stale y toda la navegación PERSONAL falla
    // con 403 INVALID_CONTEXT (ContextResolver, D-020).
    clearActiveContext();
    // Identidad en null → los consumidores pasan a "unauthenticated" sin
    // flash de loading. No se remueve la entrada: el observer activo
    // dispararía un GET /auth/me inmediato post-logout. El próximo login la
    // repuebla con refreshSession().
    queryClient.setQueryData(sessionQueryKey, null);
  }, [queryClient]);

  const value = useMemo(
    () => ({
      status,
      user: data ?? null,
      isSessionError: isError,
      refreshSession,
      loadSession,
      clearSession,
    }),
    [status, data, isError, refreshSession, loadSession, clearSession],
  );

  // Siempre renderiza children: el bootstrap de sesión corre en segundo plano.
  // Los consumidores deciden qué hacer con `status` (los gates de rutas
  // protegidas muestran su splash; las rutas públicas renderizan de una, sin
  // esperar el roundtrip de /auth/me ni bloquear el SSR del contenido).
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
