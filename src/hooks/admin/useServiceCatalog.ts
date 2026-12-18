"use client";

/**
 * Queries del catálogo de atención en el workspace admin
 * (`/admin/specialties` y `/admin/service-types`).
 *
 * - GET /admin/specialties  → SpecialtyResponseDto[] (array directo).
 * - GET /admin/service-types → ServiceTypeResponseDto[] (con usos y
 *   especialidades vinculadas).
 */
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { serviceCatalogKeys } from "@/lib/query-keys";

export function useAdminSpecialties({
  enabled = true,
}: {
  enabled?: boolean;
} = {}) {
  return useQuery({
    queryKey: serviceCatalogKeys.specialties(),
    queryFn: () => adminApi.listSpecialties(),
    enabled,
    retry: false,
  });
}

export function useAdminServiceTypes() {
  return useQuery({
    queryKey: serviceCatalogKeys.serviceTypes(),
    queryFn: () => adminApi.listServiceTypes(),
    retry: false,
  });
}
