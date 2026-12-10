"use client";

import { adminApi } from "@/lib/api";
import { dealershipRoleKeys } from "@/lib/query-keys";
import {
  useCreateTenantRole,
  useDeleteTenantRole,
  useUpdateTenantRole,
} from "./tenantRoleHooks";

const dealershipRoleHooksConfig = {
  keys: (id: string) => dealershipRoleKeys(id),
  create: (
    id: string,
    input: Parameters<typeof adminApi.createDealershipRole>[1],
  ) => adminApi.createDealershipRole(id, input),
  update: (
    id: string,
    roleId: string,
    input: Parameters<typeof adminApi.updateDealershipRole>[2],
  ) => adminApi.updateDealershipRole(id, roleId, input),
  remove: (id: string, roleId: string) =>
    adminApi.deleteDealershipRole(id, roleId),
};

export function useCreateDealershipRole(dealershipId: string) {
  return useCreateTenantRole(dealershipId, dealershipRoleHooksConfig);
}

export function useUpdateDealershipRole(dealershipId: string) {
  return useUpdateTenantRole(dealershipId, dealershipRoleHooksConfig);
}

export function useDeleteDealershipRole(dealershipId: string) {
  return useDeleteTenantRole(dealershipId, dealershipRoleHooksConfig);
}
