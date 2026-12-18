/**
 * Resolución de errores del catálogo de atención en el workspace admin
 * (especialidades y tipos de atención).
 *
 * Shape del error consumido: `{ status, message?, code? }` (top-level del
 * body, normalizado por `toApiError` en src/lib/api.ts).
 *
 * El frontend NUNCA muestra el mensaje crudo del backend. Copy en voseo
 * rioplatense.
 *
 * Reglas de negocio del contrato que se reflejan aquí:
 * - POST/PATCH especialidad o tipo de atención → 409 si el `code` ya existe.
 * - DELETE tipo de atención → 409 si está en uso por atenciones: la
 *   alternativa es desactivarlo (isActive=false), no borrarlo.
 * - PUT especialidades de un tipo de atención → 404 si el tipo o alguna
 *   especialidad ya no existe.
 */

export interface ServiceCatalogApiError {
  status?: number;
  message?: string;
  code?: string;
}

function catalogErrorStatus(error: unknown): number | undefined {
  return (error as ServiceCatalogApiError)?.status;
}

function catalogErrorCode(error: unknown): string | undefined {
  return (error as ServiceCatalogApiError)?.code;
}

/* ------------------------------------------------------------------ */
/* Especialidades                                                     */
/* ------------------------------------------------------------------ */

/** Listado (GET /admin/specialties). */
export function resolveSpecialtiesListError(): string {
  return "No se pudieron cargar las especialidades. Intentá nuevamente.";
}

/** Alta (POST /admin/specialties). */
export function resolveCreateSpecialtyError(error: unknown): string {
  const status = catalogErrorStatus(error);
  const code = catalogErrorCode(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe una especialidad con ese código.";
  }
  if (status === 403) {
    return "No tenés permisos para crear especialidades.";
  }
  if (status === 400) {
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo crear la especialidad. Intentá nuevamente.";
}

/** Edición (PATCH /admin/specialties/:id). */
export function resolveUpdateSpecialtyError(error: unknown): string {
  const status = catalogErrorStatus(error);
  const code = catalogErrorCode(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe otra especialidad con ese código.";
  }
  if (status === 404) {
    return "La especialidad ya no existe o fue eliminada.";
  }
  if (status === 403) {
    return "No tenés permisos para editar especialidades.";
  }
  if (status === 400) {
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo actualizar la especialidad. Intentá nuevamente.";
}

/** Baja (DELETE /admin/specialties/:id). */
export function resolveDeleteSpecialtyError(error: unknown): string {
  const status = catalogErrorStatus(error);

  if (status === 404) {
    return "La especialidad ya no existe o fue eliminada.";
  }
  if (status === 403) {
    return "No tenés permisos para eliminar especialidades.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo eliminar la especialidad. Intentá nuevamente.";
}

/* ------------------------------------------------------------------ */
/* Tipos de atención                                                  */
/* ------------------------------------------------------------------ */

/** Listado (GET /admin/service-types). */
export function resolveServiceTypesListError(): string {
  return "No se pudieron cargar los tipos de atención. Intentá nuevamente.";
}

/** Alta (POST /admin/service-types). */
export function resolveCreateServiceTypeError(error: unknown): string {
  const status = catalogErrorStatus(error);
  const code = catalogErrorCode(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe un tipo de atención con ese código.";
  }
  if (status === 403) {
    return "No tenés permisos para crear tipos de atención.";
  }
  if (status === 400) {
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo crear el tipo de atención. Intentá nuevamente.";
}

/** Edición / activar / desactivar (PATCH /admin/service-types/:id). */
export function resolveUpdateServiceTypeError(error: unknown): string {
  const status = catalogErrorStatus(error);
  const code = catalogErrorCode(error);

  if (status === 409 || code === "CONFLICT") {
    return "Ya existe otro tipo de atención con ese código.";
  }
  if (status === 404) {
    return "El tipo de atención ya no existe o fue eliminado.";
  }
  if (status === 403) {
    return "No tenés permisos para editar tipos de atención.";
  }
  if (status === 400) {
    return "Revisá los datos ingresados e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo actualizar el tipo de atención. Intentá nuevamente.";
}

/**
 * Baja (DELETE /admin/service-types/:id). 409 = en uso por atenciones:
 * se sugiere desactivarlo para conservar la trazabilidad.
 */
export function resolveDeleteServiceTypeError(error: unknown): string {
  const status = catalogErrorStatus(error);

  if (status === 409) {
    return "El tipo de atención está en uso por atenciones registradas. Desactivalo en lugar de eliminarlo.";
  }
  if (status === 404) {
    return "El tipo de atención ya no existe o fue eliminado.";
  }
  if (status === 403) {
    return "No tenés permisos para eliminar tipos de atención.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudo eliminar el tipo de atención. Intentá nuevamente.";
}

/** Vinculación de especialidades (PUT /admin/service-types/:id/specialties). */
export function resolveSetServiceTypeSpecialtiesError(error: unknown): string {
  const status = catalogErrorStatus(error);

  if (status === 404) {
    return "El tipo de atención o alguna de las especialidades ya no existe. Actualizá la lista e intentá nuevamente.";
  }
  if (status === 403) {
    return "No tenés permisos para vincular especialidades.";
  }
  if (status === 400) {
    return "Revisá la selección de especialidades e intentá nuevamente.";
  }
  if (status && status >= 500) {
    return "Error interno del servidor. Intentá más tarde.";
  }
  return "No se pudieron guardar las especialidades vinculadas. Intentá nuevamente.";
}
