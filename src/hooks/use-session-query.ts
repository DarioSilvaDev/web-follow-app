"use client";

import { queryOptions, useQuery } from "@tanstack/react-query";
import { authApi } from "@/lib/api";
import { errorStatus } from "@/lib/api-error";
import { SESSION_GC_TIME, SESSION_STALE_TIME } from "@/lib/constants";
import type { SessionUser } from "@/types/auth";

/**
 * Clave ÚNICA de la identidad de sesión en la caché de TanStack Query.
 * AuthProvider, useSessionPermissions y las invalidaciones apuntan acá.
 */
export const sessionQueryKey = ["session"] as const;

/**
 * Opciones de la query de sesión (`GET /auth/me`).
 *
 * Es la única copia de la identidad en el cliente: cualquier observer con esta
 * clave comparte caché y TanStack dedupea los fetch concurrentes (un solo
 * roundtrip por resolución de sesión).
 */
export function sessionQueryOptions() {
  return queryOptions<SessionUser | null>({
    queryKey: sessionQueryKey,
    queryFn: () => authApi.me().then((u) => u ?? null),
    staleTime: SESSION_STALE_TIME,
    gcTime: SESSION_GC_TIME,
    refetchOnWindowFocus: false,
    // Los 4xx (p. ej. 401) no se reintentan: lib/api.ts ya maneja el
    // refresh/retry del 401. Solo un error de red merece un segundo intento.
    // `errorStatus` cubre las dos formas de error que circulan: el ApiError
    // mapeado por toApiError ({ status }) y el HTTPError crudo de ky
    // (response.status).
    retry: (failureCount, error) => {
      const status = errorStatus(error);
      if (typeof status === "number" && status >= 400 && status < 500) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

/** Observa la sesión cacheada compartida (no crea una query propia). */
export function useSessionQuery() {
  return useQuery(sessionQueryOptions());
}
