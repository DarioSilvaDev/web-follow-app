"use client";

/**
 * <Can /> — gate declarativo de UI.
 *
 * Uso (visibilidad):
 *   <Can perform={PERMISSIONS.careEpisodeCreate} fallback={null}>
 *     <Button>Registrar servicio</Button>
 *   </Can>
 *
 * Uso (estado deshabilitado — children como render-prop):
 *   <Can perform={PERMISSIONS.memberInvite}>
 *     {(allowed) => <Button disabled={!allowed}>Invitar</Button>}
 *   </Can>
 *
 * `perform` acepta uno o varios códigos. Por defecto alcanza con UNO;
 * `requireAll` exige todos. NUNCA es security boundary: el backend
 * autoriza de verdad (403).
 */

import type { ReactNode } from "react";
import type { PermissionCode } from "@/constants/permissions";
import { useSessionPermissions } from "@/hooks/use-session-permissions";

export interface CanProps {
  perform: PermissionCode | readonly PermissionCode[];
  requireAll?: boolean;
  /** Contenido cuando NO hay permiso (default: null). */
  fallback?: ReactNode;
  /** ReactNode = mostrar/ocultar; función = decidir disabled/estado. */
  children: ReactNode | ((allowed: boolean) => ReactNode);
}

export function Can({
  perform,
  requireAll = false,
  fallback = null,
  children,
}: CanProps) {
  const { can, isSessionLoading } = useSessionPermissions();
  const allowed = can(perform, requireAll);
  const denied = !isSessionLoading && !allowed;

  if (typeof children === "function") return <>{children(allowed)}</>;
  if (isSessionLoading) return <>{children}</>;
  return <>{denied ? fallback : children}</>;
}
