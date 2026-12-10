"use client";

import { useQuery } from "@tanstack/react-query";
import { workshopApi } from "@/lib/api";
import { workshopInvitationKeys } from "@/lib/query-keys";

/**
 * Invitaciones del taller (GET /workshops/:id/invitations,
 * `member.invitation.list`).
 *
 * El contrato de listado NO incluye `token` ni datos de quien invitó: la UI no
 * los muestra ni los inventa. `enabled` es el mismo gate de UX que members
 * (`isWorkshopAdmin`), para evitar 403 en roles no administradores.
 */
export function useWorkshopInvitations(workshopId: string, enabled: boolean) {
  return useQuery({
    queryKey: workshopInvitationKeys(workshopId).list(),
    queryFn: () => workshopApi.listInvitations(workshopId),
    enabled: Boolean(workshopId) && enabled,
    retry: false,
  });
}
