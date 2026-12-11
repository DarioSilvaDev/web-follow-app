"use client";

/**
 * Mutaciones de roles del taller en el contexto MIEMBRO
 * (`/workshops/[id]` → tab Roles y permisos).
 *
 * Fase 2: SOLO edición de permisos de roles existentes
 * (`PATCH /workshops/:id/roles/:roleId`, `workshop.roles.update`).
 * Alta/baja de roles y membresías quedan para fases posteriores.
 *
 * El nombre `useUpdateWorkshopRole` convive con el del workspace admin
 * (`src/hooks/admin/useWorkshopRoleMutations.ts`): aquel pega a
 * `/admin/workshops/:id/roles`, este al endpoint del miembro
 * `/workshops/:id/roles/:roleId`. No se reutiliza el admin a propósito: distinto
 * contrato de permisos y de payload.
 *
 * Invalidación/refresh: los gates de UI (`usePermission`, `canInWorkshop`) leen
 * de `AuthProvider` (`useAuth`), que es una fachada de la query `["session"]`.
 * Por eso, después de guardar se invalida la lista de roles y se llama
 * `refreshSession()` (refetch forzado de esa misma query): no hace falta
 * invalidar `["session"]` por separado, haría un segundo GET /auth/me.
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { workshopApi } from "@/lib/api";
import {
  workshopInvitationKeys,
  workshopMemberKeys,
  workshopRoleKeys,
} from "@/lib/query-keys";
import type {
  CreateWorkshopRoleInput,
  UpdateWorkshopRoleDetailsInput,
  WorkshopInvitationCreated,
  WorkshopRole,
} from "@/types/workshop";

export interface UpdateWorkshopRoleVariables {
  roleId: string;
  permissionCodes: string[];
}

export function useUpdateWorkshopRole(workshopId: string) {
  const queryClient = useQueryClient();
  const { refreshSession } = useAuth();

  return useMutation<WorkshopRole, unknown, UpdateWorkshopRoleVariables>({
    mutationFn: ({ roleId, permissionCodes }) =>
      workshopApi.updateWorkshopRole(workshopId, roleId, { permissionCodes }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopRoleKeys(workshopId, "member").all,
      });
      await refreshSession();
    },
    retry: false,
  });
}

export function useCreateWorkshopRole(workshopId: string) {
  const queryClient = useQueryClient();
  return useMutation<WorkshopRole, unknown, CreateWorkshopRoleInput>({
    mutationFn: (input) => workshopApi.createWorkshopRole(workshopId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopRoleKeys(workshopId, "member").all,
      });
    },
    retry: false,
  });
}

export function useUpdateWorkshopRoleDetails(workshopId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    WorkshopRole,
    unknown,
    { roleId: string; input: UpdateWorkshopRoleDetailsInput }
  >({
    mutationFn: ({ roleId, input }) =>
      workshopApi.updateWorkshopRoleDetails(workshopId, roleId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopRoleKeys(workshopId, "member").all,
      });
    },
    retry: false,
  });
}

export function useDeleteWorkshopRole(workshopId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, unknown, string>({
    mutationFn: (roleId) => workshopApi.deleteWorkshopRole(workshopId, roleId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopRoleKeys(workshopId, "member").all,
      });
    },
    retry: false,
  });
}

export function useInviteWorkshopMember(workshopId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    WorkshopInvitationCreated,
    unknown,
    { email: string; roleId: string }
  >({
    mutationFn: (input) => workshopApi.inviteWorkshopMember(workshopId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopInvitationKeys(workshopId).list(),
      });
      await queryClient.invalidateQueries({
        queryKey: workshopMemberKeys(workshopId).list(),
      });
    },
    retry: false,
  });
}

export function useUpdateWorkshopMemberRole(workshopId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, unknown, { memberId: string; roleId: string }>({
    mutationFn: ({ memberId, roleId }) =>
      workshopApi.updateWorkshopMemberRole(workshopId, memberId, { roleId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopMemberKeys(workshopId).list(),
      });
      await queryClient.invalidateQueries({
        queryKey: workshopRoleKeys(workshopId, "member").all,
      });
    },
    retry: false,
  });
}

export function useRemoveWorkshopMember(workshopId: string) {
  const queryClient = useQueryClient();
  return useMutation<void, unknown, string>({
    mutationFn: (memberId) =>
      workshopApi.removeWorkshopMember(workshopId, memberId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: workshopMemberKeys(workshopId).list(),
      });
      await queryClient.invalidateQueries({
        queryKey: workshopRoleKeys(workshopId, "member").all,
      });
    },
    retry: false,
  });
}
