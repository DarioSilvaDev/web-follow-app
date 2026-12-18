import type { QueryClient } from "@tanstack/react-query";

/**
 * Query keys del dominio Vehículos (D-TL-19).
 *
 * ── Por qué las claves son jerárquicas aunque los endpoints difieran ────────
 * En contexto DEALERSHIP, `GET /vehicles` y `GET /dealerships/:id/vehicles`
 * (tab Exhibición) devuelven el MISMO conjunto de vehículos desde el backend
 * (`api-follow-app/.../list-vehicles.handler.ts:53`, D-TL-19), pero con DTOs
 * distintos: la exhibición usa un shape acotado (`consignedAt`, fotos, etc.).
 *
 * No se unifican fetch ni DTO (se perderían campos o se rompería el contrato
 * de cada pantalla). Lo que sí se unifica es el **namespace + invalidación**:
 * todas las superficies viven bajo el prefijo `["vehicles"]`, de modo que
 * invalidar `vehicleKeys.all` invalida TODAS de una sola vez. La clave
 * jerárquica codifica "misma familia de datos, vistas distintas".
 *
 * Prefijo `["vehicles"]` (comportamiento aceptado y documentado):
 * también matchea `vehicleKeys.transfersOwned()` (`["vehicles","transfers",
 * "owned"]`) y cualquier lista/dashboard. Es intencional: una mutación sobre
 * un vehículo puede cambiar cualquier vista del conjunto.
 *
 * `vehicleKeys.detail` queda en el namespace singular `["vehicle", id]` porque
 * es la entidad individual (ficha/fotos/documentos/historial), no una vista
 * del conjunto. Su invalidación es dirigida y se mantiene explícita en cada
 * mutación que cambia la ficha.
 */

export interface VehicleListKeyParams {
  page: number;
  limit: number;
  /** Búsqueda efectiva; `undefined`/vacío ⇒ sin filtro (misma entrada). */
  q?: string;
}

export const vehicleKeys = {
  /** Prefijo raíz: invalida todas las superficies del conjunto. */
  all: ["vehicles"] as const,

  /** Prefijo de listados paginados. */
  lists: () => [...vehicleKeys.all, "list"] as const,

  /** Listado paginado (`/vehicles`): `["vehicles","list",page,limit,q]`. */
  list: ({ page, limit, q }: VehicleListKeyParams) =>
    [...vehicleKeys.lists(), page, limit, q ?? ""] as const,

  /** Resumen del dashboard (`/dashboard`): `["vehicles","dashboard"]`. */
  dashboard: () => [...vehicleKeys.all, "dashboard"] as const,

  /** Vehículos propios del selector de transferencias. */
  transfersOwned: () => [...vehicleKeys.all, "transfers", "owned"] as const,

  /**
   * Exhibición de una concesionaria (`/dealerships/:id/vehicles`).
   * Jerárquica bajo `["vehicles"]` para que `vehicleKeys.all` la cubra.
   * Incluye la página: el endpoint es paginado ({ data, meta }).
   */
  dealershipExhibition: (dealershipId: string, page = 1) =>
    [...vehicleKeys.all, "dealership", dealershipId, page] as const,

  /** Prefijo de la entidad individual (matchea detail y sus sub-claves). */
  detailAll: () => ["vehicle"] as const,

  /** Entidad individual (`/vehicles/:id`), namespace singular independiente. */
  detail: (vehicleId: string) => ["vehicle", vehicleId] as const,

  /** Sub-claves de la ficha individual (misma entidad, vistas distintas). */
  history: (vehicleId: string, page?: number) =>
    page === undefined
      ? ([...vehicleKeys.detail(vehicleId), "history"] as const)
      : ([...vehicleKeys.detail(vehicleId), "history", page] as const),
  photos: (vehicleId: string) =>
    [...vehicleKeys.detail(vehicleId), "photos"] as const,
  documents: (vehicleId: string) =>
    [...vehicleKeys.detail(vehicleId), "documents"] as const,
} as const;

/** Catálogo de vehículos (cascada marca → modelo, D-038). */
export const vehicleCatalogKeys = {
  brands: () => ["vehicle-brands"] as const,
  models: (brandId: string) => ["vehicle-models", brandId] as const,
  documentTypes: () => ["vehicle-document-types"] as const,
} as const;

/**
 * Query keys del workspace admin — Permisos de plataforma.
 *
 * Respuesta de `/api/admin/permissions` es un array directo (sin { data, meta });
 * no hay paginación server-side, el listado se pagina en el cliente.
 */
export const permissionKeys = {
  /** Prefijo raíz: invalida todos los listados/detalles de permisos. */
  all: ["permissions"] as const,

  /** Prefijo de listados. */
  lists: () => [...permissionKeys.all, "list"] as const,

  /**
   * Listado filtrado por módulo.
   * `["permissions","list",module]` — `module` vacío ⇒ todos los módulos.
   */
  list: (module?: string) =>
    [...permissionKeys.lists(), module ?? ""] as const,

  /** Permiso individual (`/admin/permissions/:id`). */
  detail: (permissionId: string) =>
    [...permissionKeys.all, "detail", permissionId] as const,
} as const;

/**
 * Superficie que consume los roles de un taller. El MISMO taller expone dos
 * DTOs incompatibles según el contexto:
 * - "admin":  GET /admin/workshops/:id/roles → TenantRole[]  (permissionCodes)
 * - "member": GET /workshops/:id/roles       → WorkshopRole[] (permissions)
 */
export type WorkshopRoleScope = "admin" | "member";

/**
 * Query keys del recurso "roles de taller", separadas por `scope`.
 *
 * El scope es parte de la clave a propósito: si admin y miembro comparten
 * ["workshop-roles", id, "list"], TanStack Query (que cachea por key, no por
 * queryFn) entrega el DTO de una superficie a la otra y el consumidor crashea
 * al leer `permissionCodes`/`permissions`.
 *
 * `all` es el prefijo raíz compartido: invalidarlo refresca ambas superficies
 * (un cambio de rol impacta al CRUD admin y a la vista miembro).
 */
export function workshopRoleKeys(
  workshopId: string,
  scope: WorkshopRoleScope,
) {
  const all = ["workshop-roles", workshopId] as const;
  const scoped = [...all, scope] as const;
  return {
    /** Prefijo raíz (ambas superficies): invalida todos los roles del taller. */
    all,

    /** Listado de la superficie: ["workshop-roles", id, scope, "list"]. */
    list: () => [...scoped, "list"] as const,

    /** Rol individual de la superficie. */
    detail: (roleId: string) => [...scoped, "detail", roleId] as const,
  } as const;
}

/**
 * Query keys del contexto MIEMBRO del taller (detalle `/workshops/[id]`).
 * Namespaces jerárquicos por taller para invalidar todo de una:
 * `["workshop-members", workshopId]` y `["workshop-invitations", workshopId]`.
 *
 * El listado de roles del miembro usa `workshopRoleKeys(workshopId, "member")`;
 * el CRUD admin usa el scope "admin". Mismo prefijo raíz (una invalidación
 * cubre ambas superficies), claves distintas (no se mezclan los DTOs).
 */
export function workshopMemberKeys(workshopId: string) {
  return {
    /** Prefijo raíz: invalida todos los listados de miembros del taller. */
    all: ["workshop-members", workshopId] as const,

    /** Listado de miembros: ["workshop-members", workshopId, "list"]. */
    list: () => [...workshopMemberKeys(workshopId).all, "list"] as const,
  } as const;
}

/** Query keys de invitaciones del taller (mismo criterio que members). */
export function workshopInvitationKeys(workshopId: string) {
  return {
    /** Prefijo raíz: invalida todos los listados de invitaciones. */
    all: ["workshop-invitations", workshopId] as const,

    /** Listado de invitaciones: ["workshop-invitations", workshopId, "list"]. */
    list: () => [...workshopInvitationKeys(workshopId).all, "list"] as const,
  } as const;
}

/**
 * Query keys del catálogo de permisos asignables a roles del taller
 * (`GET /workshops/:id/permissions`). Namespace por taller.
 */
export function workshopAssignablePermissionKeys(workshopId: string) {
  return {
    /** Prefijo raíz: invalida el catálogo del taller. */
    all: ["workshop-assignable-permissions", workshopId] as const,

    /** Catálogo: ["workshop-assignable-permissions", workshopId, "list"]. */
    list: () =>
      [...workshopAssignablePermissionKeys(workshopId).all, "list"] as const,
  } as const;
}

/**
 * Query keys del workspace admin — Roles de concesionaria.
 * Namespace jerárquico bajo ["dealership-roles", dealershipId].
 */
export function dealershipRoleKeys(dealershipId: string) {
  return {
    /** Prefijo raíz: invalida todos los roles de la concesionaria. */
    all: ["dealership-roles", dealershipId] as const,

    /** Listado de roles de la concesionaria. */
    list: () =>
      [...dealershipRoleKeys(dealershipId).all, "list"] as const,

    /** Rol individual de la concesionaria. */
    detail: (roleId: string) =>
      [...dealershipRoleKeys(dealershipId).all, "detail", roleId] as const,
  } as const;
}

/**
 * Invalida TODAS las vistas del conjunto de vehículos (lista, dashboard,
 * transferencias, exhibición de concesionaria) en una sola llamada.
 *
 * Objetivo: que cada mutación de vehículos no tenga que recordar una lista de
 * claves (hubo bugs por olvidar la Exhibición). NO invalida
 * `vehicleKeys.detail`: la ficha individual se invalida explícitamente donde
 * corresponde (la mutación conoce el id).
 */
export function invalidateVehicleViews(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: vehicleKeys.all });
}

// ---------------------------------------------------------------------------
// Talleres y concesionarias (contexto miembro)
// ---------------------------------------------------------------------------

/** Query keys del detalle y secciones del taller (`/workshops/:id`). */
export const workshopKeys = {
  /** Detalle (`GET /workshops/:id`); cache compartida con readiness y check-in. */
  detail: (workshopId: string | null) => ["workshop", workshopId] as const,
  /** Talleres del usuario (`/workshops`). */
  mine: () => ["workshops-mine"] as const,
  /** Búsqueda de talleres en el alta de servicio. */
  search: (q: string) => ["workshops-search", q] as const,
  /** Catálogo de talleres: sugerencias del buscador. */
  catalogSuggestions: () => ["workshops-catalog", "suggestions"] as const,
  /** Catálogo de talleres: hoja de selección. */
  catalogSheet: (q: string) =>
    ["workshops-catalog", "sheet", q] as const,
  /** Últimas atenciones del taller (overview). */
  overviewEpisodes: (workshopId: string) =>
    ["workshop-overview-episodes", workshopId] as const,
  /** Últimas verificaciones del taller (overview). */
  overviewVerifications: (workshopId: string) =>
    ["workshop-overview-verifications", workshopId] as const,
  /** Especialidades del taller. */
  specialties: (workshopId: string) =>
    ["workshop-specialties", workshopId] as const,
  /** Catálogo global de especialidades. */
  specialtyCatalog: () => ["specialty-catalog"] as const,
} as const;

/** Query keys del detalle y secciones de la concesionaria (`/dealerships/:id`). */
export const dealershipKeys = {
  detail: (dealershipId: string) => ["dealership", dealershipId] as const,
  /** Concesionarias del usuario (`/dealerships`). */
  mine: () => ["dealerships-mine"] as const,
  /** Miembros de la concesionaria. */
  members: (dealershipId: string) =>
    ["dealership-members", dealershipId] as const,
} as const;

// ---------------------------------------------------------------------------
// Atenciones (care episodes)
// ---------------------------------------------------------------------------

/**
 * Query keys de atenciones. `all` y `listAll` son prefijos de invalidación:
 * matchean el detalle/listado con cualquier parámetro.
 */
export const careEpisodeKeys = {
  /** Prefijo de los detalles: matchea `["care-episode", id]`. */
  all: ["care-episode"] as const,
  detail: (careEpisodeId: string) =>
    ["care-episode", careEpisodeId] as const,
  /** Prefijo del listado paginado (cualquier taller/página/query). */
  listAll: () => ["care-episode-list"] as const,
  /** Listado (`/atenciones`): taller puede ser null (contexto PERSONAL). */
  list: (workshopId: string | null, page: number, q: string) =>
    ["care-episode-list", workshopId, page, q] as const,
  /** Prefijo del listado de un taller (invalidación dirigida). */
  listForWorkshop: (workshopId: string | null) =>
    ["care-episode-list", workshopId] as const,
  /** Prefijo de verificaciones (invalidación global). */
  verificationsAll: () => ["care-episode-verifications"] as const,
  verifications: (workshopId: string | null) =>
    ["care-episode-verifications", workshopId] as const,
  /** Prefijo de tipos de atención (invalidación global). */
  serviceTypesAll: () => ["care-episode-service-types"] as const,
  serviceTypes: (workshopId: string | null) =>
    ["care-episode-service-types", workshopId] as const,
} as const;

// ---------------------------------------------------------------------------
// Reclamos de vehículo y transferencias
// ---------------------------------------------------------------------------

export const vehicleClaimKeys = {
  /** Prefijo de listados y detalles. */
  all: ["vehicle-claims"] as const,
  list: (workshopId: string | null) =>
    ["vehicle-claims", "list", workshopId] as const,
  detail: (claimId: string | null) =>
    ["vehicle-claims", "detail", claimId] as const,
} as const;

export const transferKeys = {
  all: ["transfers"] as const,
  incoming: (page = 1) => ["transfers", "incoming", page] as const,
  outgoing: (page = 1) => ["transfers", "outgoing", page] as const,
} as const;

/** Query keys del perfil propio. */
export const profileKeys = {
  alias: () => ["my-alias"] as const,
} as const;

// ---------------------------------------------------------------------------
// Workspace admin
// ---------------------------------------------------------------------------

export const adminUserKeys = {
  all: ["admin-users"] as const,
  /** Listado con todos los filtros (q puede ser undefined y ES parte de la key). */
  list: (
    page: number,
    statusFilter: string,
    roleFilter: string,
    membershipFilter: string,
    q: string | undefined,
  ) => ["admin-users", page, statusFilter, roleFilter, membershipFilter, q] as const,
  detail: (userId: string) => ["admin-user", userId] as const,
  /** Catálogo de roles asignables del admin. */
  roles: () => ["admin-roles"] as const,
} as const;

export const adminWorkshopKeys = {
  all: ["admin-workshops"] as const,
  list: (page: number, statusFilter: string) =>
    ["admin-workshops", page, statusFilter] as const,
  detail: (workshopId: string) =>
    ["admin-workshop", workshopId] as const,
} as const;

export const adminDealershipKeys = {
  all: ["admin-dealerships"] as const,
  list: (page: number, statusFilter: string) =>
    ["admin-dealerships", page, statusFilter] as const,
  detail: (dealershipId: string) =>
    ["admin-dealership", dealershipId] as const,
} as const;

/**
 * Query keys de miembros/roles de una entidad del admin
 * (`entityType` = "workshop" | "dealership").
 */
export function adminEntityKeys(
  entityType: string,
  entityId: string | null,
) {
  return {
    members: () =>
      ["admin-entity-members", entityType, entityId] as const,
    roles: () => ["admin-entity-roles", entityType, entityId] as const,
  } as const;
}

/** Query key de la búsqueda de entidades para asignar membresías. */
export function adminEntitySearchKey(entityType: string, q: string) {
  return ["admin-entity-search", entityType, q] as const;
}

/**
 * Query keys del catálogo de atención en el workspace admin
 * (`/admin/specialties` y `/admin/service-types`).
 *
 * Un único prefijo raíz agrupa ambas listas: un cambio en una especialidad
 * impacta también en los tipos de atención que la referencian, así que la
 * invalidación del catálogo se hace de una sola vez.
 */
export const serviceCatalogKeys = {
  /** Prefijo raíz: invalida especialidades y tipos de atención. */
  all: ["service-catalog"] as const,

  /** Listado de especialidades (`GET /admin/specialties`). */
  specialties: () => [...serviceCatalogKeys.all, "specialties"] as const,

  /** Listado de tipos de atención (`GET /admin/service-types`). */
  serviceTypes: () => [...serviceCatalogKeys.all, "service-types"] as const,
} as const;

/**
 * Invalida todas las superficies que dependen del catálogo de atención:
 * las listas del admin, el catálogo público de especialidades que usa el
 * taller y los tipos de atención del check-in (se derivan de especialidades).
 */
export async function invalidateServiceCatalogViews(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: serviceCatalogKeys.all }),
    queryClient.invalidateQueries({ queryKey: workshopKeys.specialtyCatalog() }),
    queryClient.invalidateQueries({ queryKey: careEpisodeKeys.serviceTypesAll() }),
  ]);
}
