"use client";

/**
 * Hook único de autorización de UI.
 *
 * Lee la sesión de `useAuth()` y el contexto activo de `useActiveContext()`
 * (los permisos de taller/concesionaria solo aplican dentro de su contexto,
 * igual que `PermissionsGuard` en el backend).
 *
 * ⚠️ Gates de UX, NUNCA security boundary. El backend devuelve 403.
 */

import { useCallback, useMemo } from "react";
import type { PermissionCode } from "@/constants/permissions";
import { useActiveContext } from "@/hooks/use-active-context";
import { useAuth } from "@/hooks/use-auth";
import { checkPermissions, resolvePermissions } from "@/lib/permissions";

export interface UsePermissionResult {
  /**
   * `can(code)` → posee el permiso.
   * `can([a, b])` → posee ALGUNO (requireAll=false, default).
   * `can([a, b], true)` → posee TODOS.
   */
  can(
    permission: PermissionCode | readonly PermissionCode[],
    requireAll?: boolean,
  ): boolean;
  canAll(permissions: readonly PermissionCode[]): boolean;
  canAny(permissions: readonly PermissionCode[]): boolean;
  /** Permisos crudos de la sesión en el contexto activo (útil para debug). */
  permissions: ReadonlySet<string>;
  isLoading: boolean;
}

export function usePermission(): UsePermissionResult {
  const { status, user } = useAuth();
  const activeContext = useActiveContext();

  const permissions = useMemo(
    () => resolvePermissions(user, activeContext),
    [user, activeContext],
  );

  const can = useCallback(
    (
      permission: PermissionCode | readonly PermissionCode[],
      requireAll = false,
    ) => checkPermissions(user, permission, requireAll, activeContext),
    [user, activeContext],
  );

  const canAll = useCallback(
    (requested: readonly PermissionCode[]) => can(requested, true),
    [can],
  );
  const canAny = useCallback(
    (requested: readonly PermissionCode[]) => can(requested, false),
    [can],
  );

  const isLoading = status === "loading";

  // Identidad estable del resultado: los consumidores memoizados no se
  // re-renderizan por un objeto nuevo en cada render del hook.
  return useMemo(
    () => ({ can, canAll, canAny, permissions, isLoading }),
    [can, canAll, canAny, permissions, isLoading],
  );
}
