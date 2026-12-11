import { isHTTPError } from "ky";

/**
 * Helper compartido para leer el status HTTP de un error del cliente.
 *
 * Cubre las dos formas que circulan por la app:
 * - `ApiError` normalizado por `toApiError` (src/lib/api.ts): `{ status }`.
 * - `HTTPError` crudo de ky (cuando el error no pasó por el cliente):
 *   `response.status`.
 */
export function errorStatus(error: unknown): number | undefined {
  if (isHTTPError(error)) return error.response.status;
  return (error as { status?: number })?.status;
}
