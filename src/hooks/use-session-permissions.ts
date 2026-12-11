"use client";

import { useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sessionQueryKey } from "@/hooks/use-session-query";
import { usePermission } from "@/hooks/use-permission";
import { useAuth } from "@/hooks/use-auth";
import type { SessionUser } from "@/types/auth";

export interface UseSessionPermissionsResult {
  /** Usuario de la sesión (GET /auth/me). */
  user: SessionUser | null;
  /** Solo verdadero mientras `/auth/me` no resuelve por primera vez. */
  isSessionLoading: boolean;
  /** Error de la query de sesión (p.ej. red caída). */
  isError: boolean;
  /** Permisos vigentes en el contexto activo (Set). Igual que usePermission().permissions. */
  permissions: ReturnType<typeof usePermission>["permissions"];
  can: ReturnType<typeof usePermission>["can"];
  canAll: ReturnType<typeof usePermission>["canAll"];
  canAny: ReturnType<typeof usePermission>["canAny"];
  /**
   * Recarga la sesión y los permisos desde /auth/me.
   * Útil tras un 403 o tras cambiar de rol/membresía en el backend.
   */
  refresh: () => Promise<SessionUser | null>;
  /** Invalidar la caché de sesión (forzar refetch en el próximo render). */
  invalidate: () => void;
}

/**
 * Fuente única de permisos de UI.
 *
 * No crea una query propia: consume la identidad compartida de AuthProvider
 * (`["session"]`, ver use-session-query.ts) y deriva permisos en memoria.
 * Así `refreshSession()` actualiza a la vez el shell, los gates y este hook.
 *
 * - Los permisos se derivan sincrónicamente de `user` + `activeContext`, así
 *   que al cambiar de taller (selectWorkshop/clearWorkshop) se recalculan al
 *   instante sin red. Si se sospecha que el rol cambió en BD, llamar refresh().
 *
 * ⚠️ Gates de UX, NUNCA security boundary. El backend devuelve 403.
 */
export function useSessionPermissions(): UseSessionPermissionsResult {
  const { status, user, refreshSession, isSessionError } = useAuth();
  const { can, canAll, canAny, permissions } = usePermission();
  const queryClient = useQueryClient();

  const refresh = useMemo(
    () => (): Promise<SessionUser | null> => refreshSession(),
    [refreshSession],
  );

  const invalidate = useMemo(
    () => () => {
      void queryClient.invalidateQueries({ queryKey: sessionQueryKey });
    },
    [queryClient],
  );

  return useMemo(
    () => ({
      user,
      // `status` ya deriva del bootstrap de la query compartida.
      isSessionLoading: status === "loading",
      isError: isSessionError,
      permissions,
      can,
      canAll,
      canAny,
      refresh,
      invalidate,
    }),
    [
      user,
      status,
      isSessionError,
      permissions,
      can,
      canAll,
      canAny,
      refresh,
      invalidate,
    ],
  );
}
