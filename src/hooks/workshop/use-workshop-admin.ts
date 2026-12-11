"use client";

/**
 * Gate de "administrador del taller" para `/workshops/[id]` (contexto MIEMBRO).
 *
 * ── Por qué no se lee `role.priority` de la sesión ─────────────────────────
 * `GET /auth/me` HOY no expone `workshopMemberships[].role.priority`: el select
 * del backend trae `id`, `code`, `name` y `permissions`
 * (`api-follow-app/src/modules/auth/queries/get-session/get-session.handler.ts`)
 * y `src/types/auth.ts` no lo declara. No se inventa ese campo.
 *
 * ── Fuente real de priority ────────────────────────────────────────────────
 * `GET /workshops/:id/roles` devuelve cada `WorkshopRole` con su `priority`.
 * Se cruza con `role.id` de la membresía activa (`findMembershipRolePriority`,
 * nunca por `code`). Ese endpoint exige `workshop.roles.list`: si el rol no
 * declara el permiso, la prioridad es inalcanzable y el gate queda cerrado
 * (fallback seguro) sin disparar un 403 garantizado.
 *
 * El chequeo de `workshop.roles.list` es CAPACIDAD de la fuente de datos, NO la
 * regla de visibilidad: la visibilidad la decide únicamente `priority >= 80`
 * sobre el rol devuelto (un rol de prioridad 30 con todos los permisos sigue
 * sin ver los tabs; ver `src/lib/workshop-access.ts`).
 *
 * Limitaciones conocidas (mientras `/auth/me` no exponga `priority`):
 * - Un rol de prioridad >= 80 SIN `workshop.roles.list` no puede probar su
 *   prioridad → tabs ocultos (falso negativo).
 * - Una sesión sin `role.permissions` (cache vieja) también queda oculta.
 *
 * ⚠️ Gate de UX, NUNCA frontera de seguridad: el backend responde 403.
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { PERMISSIONS } from "@/constants/permissions";
import { useAuth } from "@/hooks/use-auth";
import { workshopApi } from "@/lib/api";
import { workshopRoleKeys } from "@/lib/query-keys";
import {
  findMembershipRolePriority,
  isWorkshopAdminPriority,
} from "@/lib/workshop-access";

export interface WorkshopAdminGate {
  /** `true` solo si la prioridad del rol de la membresía activa es >= 80. */
  isWorkshopAdmin: boolean;
  /** La fuente de prioridad todavía está resolviendo (primera carga). */
  isResolving: boolean;
  /** Id del rol de la membresía activa (null sin membresía en el taller). */
  membershipRoleId: string | null;
  /** Prioridad resuelta del rol (null si desconocida). */
  priority: number | null;
}

export function useWorkshopAdmin(workshopId: string): WorkshopAdminGate {
  const { user } = useAuth();

  const membership = (user?.workshopMemberships ?? []).find(
    (item) => item.workshopId === workshopId,
  );
  const membershipRoleId = membership?.role.id ?? null;

  // Capacidad de la fuente: solo el rol con `workshop.roles.list` puede leer
  // prioridades. Sin permiso no se consulta (evita 403) y el gate queda cerrado.
  const canReachPrioritySource = (
    membership?.role.permissions ?? []
  ).includes(PERMISSIONS.workshopRolesList);

  const rolesQuery = useQuery({
    queryKey: workshopRoleKeys(workshopId, "member").list(),
    queryFn: () => workshopApi.listRoles(workshopId),
    enabled: Boolean(workshopId && membershipRoleId && canReachPrioritySource),
    retry: false,
  });

  const priority = findMembershipRolePriority(
    rolesQuery.data,
    membershipRoleId,
  );
  const isWorkshopAdmin = isWorkshopAdminPriority(priority);
  const isResolving = rolesQuery.isLoading;

  return useMemo(
    () => ({ isWorkshopAdmin, isResolving, membershipRoleId, priority }),
    [isWorkshopAdmin, isResolving, membershipRoleId, priority],
  );
}
