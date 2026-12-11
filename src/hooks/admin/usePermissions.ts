"use client";

/**
 * Query de permisos de plataforma.
 * GET /api/admin/permissions?module= → Permission[] (array directo, sin envoltura).
 * No hay paginación server-side; el filtrado por módulo se pasa como query param.
 */
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { permissionKeys } from "@/lib/query-keys";

export function usePermissions({ module }: { module?: string } = {}) {
  return useQuery({
    queryKey: permissionKeys.list(module),
    queryFn: () => adminApi.listPermissions({ module }),
    retry: false,
  });
}
