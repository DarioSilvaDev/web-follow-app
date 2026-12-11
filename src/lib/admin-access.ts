import type { PermissionCode } from "@/constants/permissions";
import {
  checkPermissions,
  hasAdminWorkspaceAccess,
  hasPermission,
  isSuperAdmin,
} from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";

/**
 * ADAPTER de compatibilidad — la lógica vive en `lib/permissions.ts`.
 *
 * Estos helpers siguen siendo GATES DE UX (NUNCA security boundary):
 * el enforcement real lo hace el backend (PermissionsGuard → 403).
 * Se mantienen las firmas para no migrar de golpe los ~20 call sites y
 * sus tests; el código nuevo debe usar `usePermission()` / `<Can />`.
 *
 * Contrato de sesión real (GET /auth/me → SessionUser):
 * - `roles[].type`: "super_admin" | "admin" | "support" | "user".
 * - `roles[].permissions`: permisos de plataforma (super_admin = ["*"]).
 * - `workshopMemberships[].role.permissions`: permisos del taller.
 */

export function hasAdminAccess(user: SessionUser | null | undefined): boolean {
  return hasAdminWorkspaceAccess(user);
}

export function can(
  user: SessionUser | null | undefined,
  permission: PermissionCode,
): boolean {
  return hasPermission(user, permission);
}

/**
 * Gate de permiso DENTRO de un taller concreto.
 * `can()` primero conserva el bypass de super_admin y roles de plataforma;
 * después exige membresía activa en `workshopId` y el permiso en su rol.
 * Sesiones viejas sin `role.permissions` → false (fallback seguro).
 */
export function canInWorkshop(
  user: SessionUser | null | undefined,
  workshopId: string | null | undefined,
  permission: PermissionCode,
): boolean {
  if (!user) return false;
  if (can(user, permission)) return true;
  if (!workshopId) return false;

  const membership = (user.workshopMemberships ?? []).find(
    (m) => m.workshopId === workshopId,
  );
  return checkPermissions(
    { ...user, permissions: membership?.role.permissions ?? [] },
    permission,
  );
}

/** ¿El usuario tiene un role TYPE concreto? (reglas de UX puntuales). */
export function hasRole(
  user: SessionUser | null | undefined,
  roleType: string,
): boolean {
  if (!user) return false;
  return (user.roles ?? []).some((role) => role.type === roleType);
}

export { isSuperAdmin };
