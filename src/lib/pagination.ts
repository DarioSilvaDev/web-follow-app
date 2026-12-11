/**
 * Helpers de paginación compartidos.
 *
 * `toPage` es la ÚNICA tolerancia de contrato durante la transición de deploy:
 * acepta el array plano viejo o el `{ data, meta }` nuevo y siempre devuelve
 * `Paginated<T>`. Vive acá (y no en cada hook) para poder eliminarla en un solo
 * lugar cuando el backend paginado esté desplegado.
 */
import {
  PAGE_DEFAULTS,
  type MaybePaginated,
  type PageMeta,
  type Paginated,
} from "@/types/pagination";

/** Página vacía válida (meta coherente: total 0 → totalPages 0). */
export function emptyPage<T>(limit: number = PAGE_DEFAULTS.limit): Paginated<T> {
  return {
    data: [],
    meta: { total: 0, page: 1, limit, totalPages: 0 },
  };
}

/**
 * Normaliza el contrato viejo (array) o el nuevo (`{ data, meta }`).
 *
 * Con array plano no hay meta real: se sintetiza una única página para que el
 * paginador quede deshabilitado hasta que el backend pagine.
 */
export function toPage<T>(
  res: MaybePaginated<T> | null | undefined,
  fallbackLimit: number = PAGE_DEFAULTS.limit,
): Paginated<T> {
  if (!res) return emptyPage<T>(fallbackLimit);
  if (Array.isArray(res)) {
    return {
      data: res,
      meta: {
        total: res.length,
        page: 1,
        limit: fallbackLimit,
        totalPages: res.length > 0 ? 1 : 0,
      },
    };
  }
  return res;
}

/**
 * Meta combinada de varias páginas (historial: 4 fuentes en una sola llamada).
 * `total` suma, `totalPages` es el máximo (la sección más profunda manda) y
 * page/limit salen de la primera fuente definida.
 */
export function combinedPageMeta(
  pages: Array<Paginated<unknown> | undefined>,
  fallbackLimit: number = PAGE_DEFAULTS.limit,
): PageMeta {
  const defined = pages.filter(
    (page): page is Paginated<unknown> => page !== undefined,
  );
  if (defined.length === 0) {
    return { total: 0, page: 1, limit: fallbackLimit, totalPages: 0 };
  }
  return {
    total: defined.reduce((sum, page) => sum + page.meta.total, 0),
    page: defined[0].meta.page,
    limit: defined[0].meta.limit,
    totalPages: defined.reduce(
      (max, page) => Math.max(max, page.meta.totalPages),
      0,
    ),
  };
}
