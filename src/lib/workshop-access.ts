/**
 * Gate de "administrador del taller" para el detalle `/workshops/[id]`
 * (contexto MIEMBRO).
 *
 * ── Contrato de datos (verificado, no inventado) ────────────────────────────
 * `GET /auth/me` NO expone `workshopMemberships[].role.priority`: el select del
 * backend solo trae `id`, `code`, `name` y `permissions`
 * (`api-follow-app/src/modules/auth/queries/get-session/get-session.handler.ts`)
 * y `src/types/auth.ts` no declara `priority`.
 *
 * La única fuente REAL de `priority` accesible a un miembro es
 * `GET /workshops/:id/roles` (`workshop.roles.list`), que devuelve el rol con su
 * `priority`; se cruza con `role.id` de la membresía activa. Mientras el backend
 * no agregue `priority` a `/auth/me`, este cruce es la fuente canónica.
 *
 * ── Regla de visibilidad ────────────────────────────────────────────────────
 * `priority >= 80` (owner 100, administrador de taller 80; mechanic 50 y
 * employee 30 quedan fuera). NO se compara `role.code` ni se usa el permiso del
 * rol como regla: un rol custom con prioridad 30 y muchos permisos NO ve los
 * tabs, y uno con prioridad 80 sin permisos de gestión SÍ (si la fuente de
 * priority es alcanzable).
 *
 * ⚠️ Gate de UX, NUNCA frontera de seguridad: el backend autoriza de verdad.
 */

import { PERMISSIONS } from "@/constants/permissions";
import type { WorkshopMember, WorkshopRole } from "@/types/workshop";

/** Prioridad mínima de un rol para considerarse administrador del taller. */
export const WORKSHOP_ADMIN_MIN_PRIORITY = 80;

/**
 * Permisos de recuperación del rol sistémico `owner`.
 *
 * ESPEJO de `OWNER_RECOVERY_PERMISSIONS` en el backend
 * (`api-follow-app/src/modules/workshops/workshops.constants.ts`) — esa es la
 * fuente de verdad. El owner no puede perderlos (el backend responde 409):
 * sin ellos nadie podría volver a administrar el taller desde la app.
 * Mismo orden que el backend para que el diff sea trivial.
 */
export const OWNER_RECOVERY_PERMISSION_CODES = [
  PERMISSIONS.memberRoleUpdate,
  PERMISSIONS.memberRemove,
  PERMISSIONS.memberInvite,
  PERMISSIONS.memberList,
  PERMISSIONS.workshopRolesUpdate,
  PERMISSIONS.workshopRolesList,
] as const;

/**
 * ¿La prioridad corresponde a un administrador del taller?
 * `null`/`undefined`/NaN ⇒ false (fallback seguro: no mostrar).
 */
export function isWorkshopAdminPriority(
  priority: number | null | undefined,
): boolean {
  return (
    typeof priority === "number" &&
    Number.isFinite(priority) &&
    priority >= WORKSHOP_ADMIN_MIN_PRIORITY
  );
}

/**
 * Prioridad del rol de la membresía activa dentro del listado de roles.
 * Match por `role.id` (uuid), nunca por `code` (los roles custom pueden
 * reutilizar nombres). Devuelve `null` si el rol no está en el listado.
 */
export function findMembershipRolePriority(
  roles: readonly WorkshopRole[] | null | undefined,
  membershipRoleId: string | null | undefined,
): number | null {
  if (!roles || !membershipRoleId) {
    return null;
  }
  const role = roles.find((item) => item.id === membershipRoleId);
  return typeof role?.priority === "number" ? role.priority : null;
}

/**
 * ID del único owner activo del taller, o `null` si hay cero o más de uno.
 *
 * Espejo UX del invariante del backend (`WorkshopOwnerInvariant`): owner
 * activo = membresía `status = 'active'` con rol del sistema
 * `isSystem = true` y `code = 'owner'`. El listado de miembros solo expone
 * `role.code`, por eso la fuente primaria cruza `member.roleId` contra el rol
 * del sistema del listado de roles (`GET /workshops/:id/roles`, que sí trae
 * `isSystem`). Si ese listado todavía no cargó o no incluye al rol, se usa el
 * `code` visible de la membresía como fallback.
 *
 * Limitación: la respuesta de miembros no expone el `status` del usuario; el
 * backend además exige usuario activo/no eliminado. Este helper es un gate de
 * UX (ocultar una acción que el backend rechazaría), nunca la frontera: el
 * backend vuelve a contar owners dentro de la transacción.
 */
export function findSoleActiveOwnerMemberId(
  members: readonly WorkshopMember[] | null | undefined,
  roles: readonly WorkshopRole[] | null | undefined,
): string | null {
  if (!members || members.length === 0) {
    return null;
  }

  const systemOwnerRoleIds = new Set(
    (roles ?? [])
      .filter((role) => role.isSystem && role.code === "owner")
      .map((role) => role.id),
  );

  const activeOwners = members.filter((member) => {
    if (member.status !== "active") {
      return false;
    }
    if (systemOwnerRoleIds.size > 0) {
      return (
        systemOwnerRoleIds.has(member.roleId) ||
        systemOwnerRoleIds.has(member.role?.id ?? "")
      );
    }
    return member.role?.code === "owner";
  });

  return activeOwners.length === 1 ? activeOwners[0].id : null;
}
