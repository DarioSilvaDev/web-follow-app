/**
 * Tipos del CRUD de permisos y roles de tenant (superadmin).
 *
 * Contrato backend (api-follow-app, endpoints bajo /api/admin):
 * - GET    /api/admin/permissions?module=       → Permission[] (sin envoltura)
 * - POST   /api/admin/permissions               → Permission (code se deriva en backend)
 * - PATCH  /api/admin/permissions/:id           → Permission (module, resource, action, description)
 * - DELETE /api/admin/permissions/:id           → 409 si el permiso está en uso
 * - GET/POST/PATCH/DELETE /api/admin/workshops/:workshopId/roles
 * - GET/POST/PATCH/DELETE /api/admin/dealerships/:dealershipId/roles
 *   Body create: { code, name, description?, priority, permissionCodes[] }
 *   DELETE 400 si el rol tiene miembros/invitaciones.
 *
 * Las respuestas vienen como objeto/array directo (sin { data, meta }).
 * El prefijo `admin/*` NO inyecta headers de contexto activo (workspace PLATFORM).
 *
 * ⚠️ Ninguno de estos tipos asume reglas de negocio ausentes del contrato.
 * El backend devuelve los permisos del rol como filas puente RolePermission
 * (`permissions[].permission`); el frontend deriva de ahí `permissionCodes`
 * (campo canónico que consumen los formularios).
 */

/** Valores de prioridad predefinidos por el backend (D-TL: fuente de verdad = backend). */
export const ROLE_PRIORITY_VALUES = [100, 80, 50, 30] as const;

export type RolePriority = (typeof ROLE_PRIORITY_VALUES)[number];

export function isRolePriority(value: unknown): value is RolePriority {
  return ROLE_PRIORITY_VALUES.includes(value as RolePriority);
}

/**
 * Permiso de plataforma (módulo / recurso / acción).
 * `code` se deriva en el backend; el cliente lo recibe pero no lo envía al crear.
 */
export interface Permission {
  id: string;
  module: string;
  resource: string;
  action: string;
  code: string;
  description: string | null;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Asignación rol–permiso tal como la devuelve el listado de roles del tenant:
 * fila puente RolePermission con el `Permission` anidado.
 */
export interface RolePermissionAssignment {
  id?: string;
  roleId?: string;
  permissionId?: string;
  permission: Permission;
}

/** Cuerpo de POST /api/admin/permissions. */
export interface CreatePermissionInput {
  module: string;
  resource: string;
  action: string;
  description?: string;
}

/** Cuerpo de PATCH /api/admin/permissions/:id (parcial). */
export interface UpdatePermissionInput {
  module?: string;
  resource?: string;
  action?: string;
  description?: string;
}

/**
 * Rol de tenant (taller o concesionaria).
 * Coincide con AdminEntityRoleItem en los campos comunes; agrega
 * permissionCodes (códigos de permiso asignados) y prioridad tipada.
 */
export interface TenantRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priority: RolePriority;
  permissionCodes: string[];
  isSystem?: boolean;
  permissions?: RolePermissionAssignment[];
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

/** Cuerpo de POST /api/admin/{workshops|dealerships}/:id/roles. */
export interface CreateTenantRoleInput {
  code: string;
  name: string;
  description?: string;
  priority: RolePriority;
  permissionCodes: string[];
}

/** Cuerpo de PATCH /api/admin/{workshops|dealerships}/:id/roles/:roleId (parcial). */
export interface UpdateTenantRoleInput {
  code?: string;
  name?: string;
  description?: string | null;
  priority?: RolePriority;
  permissionCodes?: string[];
}

/** Tipo de entidad tenant para los endpoints de roles. */
export type TenantRoleEntity = "workshop" | "dealership";

export function tenantRolePath(
  entityType: TenantRoleEntity,
  entityId: string,
): string {
  return entityType === "workshop"
    ? `admin/workshops/${encodeURIComponent(entityId)}/roles`
    : `admin/dealerships/${encodeURIComponent(entityId)}/roles`;
}
