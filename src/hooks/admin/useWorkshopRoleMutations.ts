"use client";

import { adminApi } from "@/lib/api";
import { workshopRoleKeys } from "@/lib/query-keys";
import {
  useCreateTenantRole,
  useDeleteTenantRole,
  useUpdateTenantRole,
} from "./tenantRoleHooks";

const workshopRoleHooksConfig = {
  keys: (id: string) => workshopRoleKeys(id, "admin"),
  create: (id: string, input: Parameters<typeof adminApi.createWorkshopRole>[1]) =>
    adminApi.createWorkshopRole(id, input),
  update: (
    id: string,
    roleId: string,
    input: Parameters<typeof adminApi.updateWorkshopRole>[2],
  ) => adminApi.updateWorkshopRole(id, roleId, input),
  remove: (id: string, roleId: string) =>
    adminApi.deleteWorkshopRole(id, roleId),
};

export function useCreateWorkshopRole(workshopId: string) {
  return useCreateTenantRole(workshopId, workshopRoleHooksConfig);
}

export function useUpdateWorkshopRole(workshopId: string) {
  return useUpdateTenantRole(workshopId, workshopRoleHooksConfig);
}

export function useDeleteWorkshopRole(workshopId: string) {
  return useDeleteTenantRole(workshopId, workshopRoleHooksConfig);
}
