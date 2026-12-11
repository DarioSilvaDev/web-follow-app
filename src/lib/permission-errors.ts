/**
 * Resolución de errores del CRUD de permisos y roles de tenant (superadmin).
 *
 * Shape del error consumido: `{ status, message?, code? }` (top-level del body,
 * normalizado por `toApiError` en src/lib/api.ts).
 *
 * El frontend NUNCA muestra el mensaje crudo del backend. Todo el copy está
 * en voseo rioplatense.
 *
 * Reglas de negocio del contrato que se reflejan aquí:
 * - DELETE permiso → 409 si el permiso está en uso.
 * - POST/PATCH rol → 409 si el código de rol ya existe.
 * - PATCH del rol Owner isSystem → 409 si se quitan permisos de recuperación
 *   (D-8; el backend distingue este conflicto por el mensaje, no por `code`).
 * - Asignar permiso del módulo 'admin' a un rol de tenant → 400 (el backend lo rechaza).
 * - DELETE rol → 400 si el rol tiene miembros o invitaciones activas.
 */

export interface PermissionApiError {
  status?: number;
  message?: string;
  code?: string;
}

function permErrorStatus(error: unknown): number | undefined {
  return (error as PermissionApiError)?.status;
}

function permErrorCode(error: unknown): string | undefined {
  return (error as PermissionApiError)?.code;
}

function permErrorMessage(error: unknown): string {
  return ((error as PermissionApiError)?.message ?? "").toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Permisos                                                           */
/* ------------------------------------------------------------------ */

/** Listado (GET /api/admin/permissions). */
export function resolveListPermissionsError(): string {
  return "No se pudieron cargar los permisos. Intentá nuevamente.";
}

/** Alta (POST /api/admin/permissions). */
export function resolveCreatePermissionError(error: unknown): string {
  const status = permErrorStatus(error);
  const code = permErrorCode(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe un permiso con esos datos.";
  }
  if (status === 403) {
    return "No tenés permisos para crear permisos.";
  }
  if (status === 400) {
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo crear el permiso. Intentá nuevamente.";
}

/** Edición (PATCH /api/admin/permissions/:id). */
export function resolveUpdatePermissionError(error: unknown): string {
  const status = permErrorStatus(error);
  const code = permErrorCode(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe un permiso con esos datos.";
  }
  if (status === 404) {
    return "El permiso ya no existe o fue eliminado.";
  }
  if (status === 403) {
    return "No tenés permisos para editar permisos.";
  }
  if (status === 400) {
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo actualizar el permiso. Intentá nuevamente.";
}

/** Baja (DELETE /api/admin/permissions/:id). */
export function resolveDeletePermissionError(error: unknown): string {
  const status = permErrorStatus(error);

  if (status === 409) {
    return "No se puede eliminar el permiso porque está en uso por uno o más roles.";
  }
  if (status === 404) {
    return "El permiso ya no existe o fue eliminado.";
  }
  if (status === 403) {
    return "No tenés permisos para eliminar permisos.";
  }
  if (status === 400) {
    return "Revisá los datos e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo eliminar el permiso. Intentá nuevamente.";
}

/* ------------------------------------------------------------------ */
/* Roles de tenant (taller / concesionaria)                           */
/* ------------------------------------------------------------------ */

/** Listado (GET /api/admin/{workshops|dealerships}/:id/roles). */
export function resolveListTenantRolesError(): string {
  return "No se pudieron cargar los roles. Intentá nuevamente.";
}

/** Alta (POST .../roles). */
export function resolveCreateTenantRoleError(error: unknown): string {
  const status = permErrorStatus(error);
  const code = permErrorCode(error);
  const message = permErrorMessage(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe un rol con ese código.";
  }
  if (status === 400) {
    // El backend rechaza con 400 si se asigna un permiso del módulo 'admin'
    // a un rol de tenant.
    if (
      message.includes("admin") ||
      message.includes("módulo") ||
      message.includes("modulo") ||
      message.includes("permiso")
    ) {
      return "No se puede asignar un permiso del módulo admin a un rol de taller o concesionaria.";
    }
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status === 403) {
    return "No tenés permisos para crear roles.";
  }
  if (status === 404) {
    return "La entidad (taller o concesionaria) ya no existe.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo crear el rol. Intentá nuevamente.";
}

/** Edición (PATCH .../roles/:roleId). */
export function resolveUpdateTenantRoleError(error: unknown): string {
  const status = permErrorStatus(error);
  const code = permErrorCode(error);
  const message = permErrorMessage(error);

  // Antes del 409 genérico: el backend lanza ConflictException con el mensaje
  // "Cannot remove owner recovery permissions: ..." (sin `code` propio).
  if (
    status === 409 &&
    (message.includes("owner recovery") || code === "OWNER_RECOVERY_PERMISSIONS")
  ) {
    return "No se pueden quitar los permisos de recuperación del Owner.";
  }
  if (status === 409 || code === "CONFLICT") {
    return "Ya existe un rol con ese código.";
  }
  if (status === 400) {
    if (
      message.includes("admin") ||
      message.includes("módulo") ||
      message.includes("modulo") ||
      message.includes("permiso")
    ) {
      return "No se puede asignar un permiso del módulo admin a un rol de taller o concesionaria.";
    }
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status === 404) {
    return "El rol ya no existe o fue eliminado.";
  }
  if (status === 403) {
    return "No tenés permisos para editar roles.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo actualizar el rol. Intentá nuevamente.";
}

/** Baja (DELETE .../roles/:roleId). */
export function resolveDeleteTenantRoleError(error: unknown): string {
  const status = permErrorStatus(error);

  if (status === 400) {
    return "No se puede eliminar el rol porque tiene miembros o invitaciones activas.";
  }
  if (status === 404) {
    return "El rol ya no existe o fue eliminado.";
  }
  if (status === 403) {
    return "No tenés permisos para eliminar roles.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo eliminar el rol. Intentá nuevamente.";
}
