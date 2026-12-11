/**
 * Contrato de paginación compartido por TODOS los listados del backend.
 *
 * El backend devuelve `{ data, meta }` con `meta = { total, page, limit,
 * totalPages }` (mismo envelope en admin, concesionaria, transferencias,
 * historial y atenciones). Este módulo es la ÚNICA definición del shape: los
 * tipos de dominio lo componen (`Paginated<X>`) en lugar de redeclarar `meta`.
 *
 * Defaults del backend: page 1, limit 20, máximo 100. Página fuera de rango →
 * `data: []` con `meta` coherente (no es 404): la UI debe usar `meta`, nunca
 * `data.length`, para decidir vacío/paginador.
 */

/** `meta` de cualquier respuesta paginada. */
export interface PageMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Respuesta paginada estándar `{ data, meta }`. */
export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

/**
 * Forma tolerante durante la transición de deploy: el contrato viejo devolvía
 * el array plano. Se usa SOLO en la frontera API (`src/lib/api.ts`) para
 * normalizar; el resto de la app siempre consume `Paginated<T>`.
 */
export type MaybePaginated<T> = Paginated<T> | T[];

/** Query string estándar de paginación (`?page&limit`). */
export interface PageQuery {
  page?: number;
  limit?: number;
}

/** Defaults del backend (no inventar otros valores). */
export const PAGE_DEFAULTS = {
  page: 1,
  limit: 20,
  maxLimit: 100,
} as const;
