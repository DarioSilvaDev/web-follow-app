/**
 * Detalle de taller para MIEMBROS — mapeo de errores de las lecturas de
 * equipo/roles (Fase 0/1).
 *
 * Espejo de `workshop-errors.ts`: mismo shape de error normalizado por
 * `toApiError` en `src/lib/api.ts` (`{ status, message?, code? }`) y misma
 * regla de producto: el frontend NUNCA muestra el mensaje crudo del backend
 * (patrón `transfer-errors.ts` / `admin-errors.ts`, DECISION-REGISTER FR-007).
 *
 * Contratos backend (existentes):
 * - GET /api/workshops/:id/members     → `member.list`
 * - GET /api/workshops/:id/invitations → `member.invitation.list`
 * - GET /api/workshops/:id/roles       → `workshop.roles.list`
 *
 * Los tres exigen contexto WORKSHOP + membresía activa (404 si el taller no
 * existe) y devuelven 403 si el rol del taller no tiene el permiso. El 403 de
 * estos endpoints NO distingue "no sos miembro" de "tu rol no tiene permiso":
 * por eso el copy es neutro y no afirma cuál de los dos casos ocurrió.
 */

export interface WorkshopRoleApiError {
  status?: number;
  message?: string;
  code?: string;
}

function status(error: unknown): number | undefined {
  return (error as WorkshopRoleApiError)?.status;
}

function message(error: unknown): string {
  return ((error as WorkshopRoleApiError)?.message ?? "").toLowerCase();
}

/** Mensaje común para 401/404/5xx; `fallback` cubre red y desconocidos. */
function resolveCommon(
  error: unknown,
  forbidden: string,
  fallback: string,
): string {
  const s = status(error);

  if (s === 403) {
    return forbidden;
  }
  if (s === 404) {
    return "El taller no existe o fue eliminado.";
  }
  if (s === 401) {
    return "Tu sesión expiró. Volvé a iniciar sesión.";
  }
  if (s && s >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return fallback;
}

/** Carga de miembros (GET /workshops/:id/members). */
export function resolveWorkshopMembersError(error: unknown): string {
  return resolveCommon(
    error,
    "No tenés permiso para ver el equipo de este taller.",
    "No se pudieron cargar los miembros. Intentá nuevamente.",
  );
}

/** Carga de invitaciones (GET /workshops/:id/invitations). */
export function resolveWorkshopInvitationsError(error: unknown): string {
  return resolveCommon(
    error,
    "No tenés permiso para ver las invitaciones de este taller.",
    "No se pudieron cargar las invitaciones. Intentá nuevamente.",
  );
}

/** Carga de roles (GET /workshops/:id/roles). */
export function resolveWorkshopRolesError(error: unknown): string {
  return resolveCommon(
    error,
    "No tenés permiso para ver los roles de este taller.",
    "No se pudieron cargar los roles. Intentá nuevamente.",
  );
}

export function resolveCreateWorkshopRoleError(error: unknown): string {
  const s = status(error);
  if (s === 409 || (s === 400 && message(error).includes("already exists"))) {
    return "Ya existe un rol con ese código en este taller.";
  }
  if (s === 400) return "Revisá los datos del rol e intentá nuevamente.";
  if (s === 403) return "No tenés permiso para crear roles en este taller.";
  if (s === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
  if (s && s >= 500) return "Error interno del servidor. Intentá más tarde.";
  return "No se pudo crear el rol. Intentá nuevamente.";
}

export function resolveDeleteWorkshopRoleError(error: unknown): string {
  const s = status(error);
  if (s === 400 || s === 409) {
    return "No se puede eliminar este rol porque tiene miembros o invitaciones asociadas. Reasignálos antes.";
  }
  if (s === 403) return "No tenés permiso para eliminar este rol.";
  if (s === 404) return "El rol ya no existe o fue eliminado.";
  if (s === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
  if (s && s >= 500) return "Error interno del servidor. Intentá más tarde.";
  return "No se pudo eliminar el rol. Intentá nuevamente.";
}

export function resolveInviteMemberError(error: unknown): string {
  const s = status(error);
  if (s === 409) return "Esta persona ya tiene una invitación pendiente o ya es miembro del taller.";
  if (s === 400) return "Revisá el email y el rol seleccionados.";
  if (s === 403) return "No tenés permiso para invitar miembros a este taller.";
  if (s === 404) return "El rol seleccionado ya no existe.";
  if (s === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
  if (s && s >= 500) return "Error interno del servidor. Intentá más tarde.";
  return "No se pudo enviar la invitación. Intentá nuevamente.";
}

export function resolveUpdateMemberRoleError(error: unknown): string {
  const s = status(error);
  const m = message(error);
  if (s === 409) {
    return "No se puede cambiar el rol porque dejaría al taller sin un dueño activo.";
  }
  if (s === 403) {
    if (m.includes("own role") || m.includes("yourself")) {
      return "No podés cambiar tu propio rol por uno de igual o menor jerarquía.";
    }
    return "No tenés permiso para cambiar el rol de este miembro.";
  }
  if (s === 404) return "El miembro o el rol ya no existe.";
  if (s === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
  if (s && s >= 500) return "Error interno del servidor. Intentá más tarde.";
  return "No se pudo cambiar el rol. Intentá nuevamente.";
}

export function resolveRemoveMemberError(error: unknown): string {
  const s = status(error);
  if (s === 409) {
    return "No se puede quitar a este miembro porque es el último dueño activo del taller.";
  }
  if (s === 403) return "No tenés permiso para quitar miembros de este taller.";
  if (s === 404) return "El miembro ya no existe.";
  if (s === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
  if (s && s >= 500) return "Error interno del servidor. Intentá más tarde.";
  return "No se pudo quitar al miembro. Intentá nuevamente.";
}

/**
 * Edición de permisos de un rol (PATCH /workshops/:id/roles/:roleId).
 *
 * El backend responde:
 * - 403 identidad de rol del sistema / sin `workshop.roles.update`.
 * - 400 código desconocido o permiso de plataforma `admin.*`.
 * - 409 si el Owner pierde algún permiso de recuperación
 *   (`Cannot remove owner recovery permissions: <codes>`).
 * - 404 rol inexistente.
 * Nunca se muestra el mensaje crudo: el 409 de recuperación se reconoce por
 * el texto del contrato y se traduce a copy de producto.
 */
export function resolveUpdateWorkshopRoleError(error: unknown): string {
  const s = status(error);

  if (s === 409) {
    if (message(error).includes("owner recovery")) {
      return "No podés quitar los permisos de recuperación del Dueño: sin ellos nadie podría volver a administrar el taller.";
    }
    return "El cambio entra en conflicto con el estado actual del rol. Actualizá la lista e intentá nuevamente.";
  }
  if (s === 400) {
    return "Hay permisos inválidos en la selección. Actualizá el catálogo e intentá nuevamente.";
  }
  if (s === 403) {
    return "No tenés permiso para editar los permisos de este rol.";
  }
  if (s === 404) {
    return "El rol ya no existe o fue eliminado.";
  }
  if (s === 401) {
    return "Tu sesión expiró. Volvé a iniciar sesión.";
  }
  if (s && s >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudieron guardar los permisos. Intentá nuevamente.";
}
