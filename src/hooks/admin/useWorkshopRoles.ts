"use client";

import { adminApi } from "@/lib/api";
import { workshopRoleKeys } from "@/lib/query-keys";
import { useTenantRoles } from "./tenantRoleHooks";

/**
 * Query de roles de un taller (tenant).
 * GET /api/admin/workshops/:workshopId/roles → TenantRole[] (array directo).
 */
export function useWorkshopRoles(workshopId: string | null | undefined) {
  return useTenantRoles(workshopId, {
    keys: (id) => workshopRoleKeys(id, "admin"),
    list: (id) => adminApi.listWorkshopRoles(id),
  });
}
