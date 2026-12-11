"use client";

import { adminApi } from "@/lib/api";
import { dealershipRoleKeys } from "@/lib/query-keys";
import { useTenantRoles } from "./tenantRoleHooks";

/**
 * Query de roles de una concesionaria (tenant).
 * GET /api/admin/dealerships/:dealershipId/roles → TenantRole[] (array directo).
 */
export function useDealershipRoles(dealershipId: string | null | undefined) {
  return useTenantRoles(dealershipId, {
    keys: (id) => dealershipRoleKeys(id),
    list: (id) => adminApi.listDealershipRoles(id),
  });
}
