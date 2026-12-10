/**
 * Resolvedor de permisos — capa pura (sin React, sin hooks).
 *
 * Centraliza la normalización del contrato real de `GET /auth/me`:
 * - `roles[].permissions` → permisos de plataforma (super_admin = ["*"]).
 * - `workshopMemberships[].role.permissions` → permisos del rol del taller.
 * - `dealershipMemberships[].role.permissions` → idem concesionaria (campo
 *   opcional: el backend actual todavía no lo expone; se tolera su ausencia).
 * - `user.permissions` → forma plana forward-compatible, por si el backend
 *   pasa a devolver el array directamente (pedido del contrato RBAC).
 *
 * ⚠️ GATES DE UX, NUNCA security boundary. La autoridad es el backend
 * (`PermissionsGuard` → 403). Acá solo se decide qué se muestra.
 */

import type { PermissionCode } from "@/constants/permissions";
import type { ActiveContext } from "@/lib/active-context";
import type { SessionUser } from "@/types/auth";

/** `*` y el tipo de rol super_admin son bypass por contrato del backend. */
export function isSuperAdmin(user: SessionUser | null | undefined): boolean {
  if (!user) return false;
  return (user.roles ?? []).some((role) => role.type === "super_admin");
}

/**
 * Aplana TODOS los permisos vigentes para la sesión en el contexto dado.
 * No aplica wildcard: eso lo resuelve `hasPermission` (así el Set expuesto
 * por el hook refleja exactamente lo que vino del backend).
 */
export function resolvePermissions(
  user: SessionUser | null | undefined,
  context: ActiveContext | null = null,
): ReadonlySet<string> {
  const permissions = new Set<string>();
  if (!user) return permissions;

  for (const role of user.roles ?? []) {
    for (const code of role.permissions ?? []) permissions.add(code);
  }

  for (const code of user.permissions ?? []) permissions.add(code);

  if (context?.type === "WORKSHOP") {
    const membership = (user.workshopMemberships ?? []).find(
      (item) => item.workshopId === context.workshopId,
    );
    for (const code of membership?.role.permissions ?? []) {
      permissions.add(code);
    }
  }

  if (context?.type === "DEALERSHIP") {
    const membership = (user.dealershipMemberships ?? []).find(
      (item) => item.dealershipId === context.dealershipId,
    );
    for (const code of membership?.role.permissions ?? []) {
      permissions.add(code);
    }
  }

  return permissions;
}

/** ¿El permiso dado está concedido (directo o por `*`/super_admin)? */
export function hasPermission(
  user: SessionUser | null | undefined,
  permission: PermissionCode,
  context: ActiveContext | null = null,
): boolean {
  if (!user) return false;
  if (isSuperAdmin(user)) return true;

  const permissions = resolvePermissions(user, context);
  return permissions.has("*") || permissions.has(permission);
}

/** `requireAll = true` → todos; por defecto → al menos uno. */
export function checkPermissions(
  user: SessionUser | null | undefined,
  requested: PermissionCode | readonly PermissionCode[],
  requireAll = false,
  context: ActiveContext | null = null,
): boolean {
  const codes =
    typeof requested === "string" ? [requested] : Array.from(requested);
  if (codes.length === 0) return false;

  if (requireAll) {
    return codes.every((code) => hasPermission(user, code, context));
  }
  return codes.some((code) => hasPermission(user, code, context));
}

/**
 * Gate de workspace admin, compatibilidad con `hasAdminAccess`:
 * roles de plataforma `super_admin`/`admin` o permiso `admin.dashboard`.
 */
export function hasAdminWorkspaceAccess(
  user: SessionUser | null | undefined,
): boolean {
  if (!user) return false;
  if (
    (user.roles ?? []).some(
      (role) => role.type === "super_admin" || role.type === "admin",
    )
  ) {
    return true;
  }
  return hasPermission(user, "admin.dashboard");
}
