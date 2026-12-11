"use client";

import { useQuery } from "@tanstack/react-query";
import { workshopApi } from "@/lib/api";
import { workshopMemberKeys } from "@/lib/query-keys";

/**
 * Miembros del taller (GET /workshops/:id/members, `member.list`).
 *
 * `enabled` es el gate de UX (`isWorkshopAdmin`): sin permiso de
 * administrador no se dispara la query para no generar un 403. Si el backend
 * igual responde 403 (permisos personalizados desincronizados), la sección
 * muestra el copy mapeado por `workshop-role-errors.ts`.
 */
export function useWorkshopMembers(workshopId: string, enabled: boolean) {
  return useQuery({
    queryKey: workshopMemberKeys(workshopId).list(),
    queryFn: () => workshopApi.listMembers(workshopId),
    enabled: Boolean(workshopId) && enabled,
    retry: false,
  });
}
