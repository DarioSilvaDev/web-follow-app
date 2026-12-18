/**
 * Mapa de rutas → permiso requerido (protección de UX para URL directa).
 *
 * Reglas:
 * - Solo rutas REALES y códigos que existen en el backend (ver
 *   `constants/permissions.ts`). No se inventan permisos ni rutas.
 * - Se elegía la regla de prefijo MÁS LARGA: `/atenciones/nueva` gana sobre
 *   `/atenciones`, `/admin/users` gana sobre `/admin`.
 * - Las rutas sin regla son fail-open: el backend sigue siendo la autoridad
 *   (403 en el API). Esto evita falsos 403 en flujos públicos/legados.
 *
 * ⚠️ NUNCA security boundary (AGENTS.md §22): es UX para no mostrar una
 * pantalla que el usuario no puede usar.
 */

import { PERMISSIONS, type PermissionCode } from "@/constants/permissions";

export interface RoutePermissionRule {
  /** Prefijo de pathname (sin trailing slash, salvo "/"). */
  prefix: string;
  permission: PermissionCode;
}

export const ROUTE_PERMISSION_RULES: readonly RoutePermissionRule[] = [
  // Workspace de plataforma
  {
    prefix: "/admin/permissions",
    permission: PERMISSIONS.adminPermissionsList,
  },
  {
    prefix: "/admin/specialties",
    permission: PERMISSIONS.adminSpecialtiesList,
  },
  {
    prefix: "/admin/service-types",
    permission: PERMISSIONS.adminServiceTypesList,
  },
  { prefix: "/admin/users", permission: PERMISSIONS.adminUsersList },
  { prefix: "/admin/workshops", permission: PERMISSIONS.adminWorkshopsList },
  {
    prefix: "/admin/dealerships",
    permission: PERMISSIONS.adminDealershipsList,
  },
  { prefix: "/admin", permission: PERMISSIONS.adminDashboard },

  // Taller — atenciones (employee NO tiene list/create/verify en el seed)
  {
    prefix: "/atenciones/nueva",
    permission: PERMISSIONS.careEpisodeCreate,
  },
  {
    prefix: "/atenciones/verificaciones",
    permission: PERMISSIONS.careEpisodeVerify,
  },
  { prefix: "/atenciones", permission: PERMISSIONS.careEpisodeList },
];

function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split("?")[0].split("#")[0];
  const trimmed = withoutQuery.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

function matches(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** Regla aplicable (la más específica) o `null` si la ruta no está gobernada. */
export function resolveRoutePermission(
  pathname: string,
): RoutePermissionRule | null {
  const normalized = normalizePathname(pathname);
  let best: RoutePermissionRule | null = null;

  for (const rule of ROUTE_PERMISSION_RULES) {
    if (matches(normalized, rule.prefix)) {
      if (!best || rule.prefix.length > best.prefix.length) best = rule;
    }
  }

  return best;
}
