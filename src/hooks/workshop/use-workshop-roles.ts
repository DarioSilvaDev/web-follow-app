"use client";

import { useQuery } from "@tanstack/react-query";
import { workshopApi } from "@/lib/api";
import { workshopRoleKeys } from "@/lib/query-keys";

/**
 * Roles del taller vistos desde el contexto MIEMBRO
 * (GET /workshops/:id/roles, `workshop.roles.list`).
 *
 * Usa `workshopRoleKeys(workshopId, "member").list()`: misma clave que
 * `useWorkshopAdmin` (gate de prioridad), así que React Query deduplica el
 * fetch y comparte estado. El CRUD admin vive en otro scope
 * (`workshopRoleKeys(workshopId, "admin")`) porque su DTO es distinto.
 *
 * El nombre difiere de `useWorkshopRoles` (`src/hooks/admin`) a propósito: ese
 * hook pega al endpoint admin (`/admin/workshops/:id/roles`); este, al endpoint
 * del miembro (`/workshops/:id/roles`, con contexto WORKSHOP).
 */
export function useWorkshopMemberRoles(workshopId: string, enabled: boolean) {
  return useQuery({
    queryKey: workshopRoleKeys(workshopId, "member").list(),
    queryFn: () => workshopApi.listRoles(workshopId),
    enabled: Boolean(workshopId) && enabled,
    retry: false,
  });
}
