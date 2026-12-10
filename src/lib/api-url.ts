/**
 * Base URL de la API (`NEXT_PUBLIC_API_URL`), validada UNA sola vez.
 *
 * Valores válidos:
 * - URL absoluta http(s) (ej. `https://api.ejemplo.com/api`), o
 * - path root-relative (ej. `/api`): el browser pega al mismo origen y Next lo
 *   proxya al backend vía `rewrites()` de `next.config.ts`.
 *
 * - En producción es obligatoria: sin ella se falla explícitamente en vez de
 *   apuntar en silencio a localhost.
 * - En dev/test se permite el fallback local para no exigir `.env`.
 * - Se normaliza sin barra final para que ky componga `prefix + path` sin `//`.
 */
const LOCAL_FALLBACK = "http://localhost:3001/api";

export function resolveApiBaseUrl(
  raw: string | undefined = process.env.NEXT_PUBLIC_API_URL,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): string {
  const value = raw?.trim();

  if (!value) {
    if (nodeEnv === "production") {
      throw new Error(
        "NEXT_PUBLIC_API_URL es obligatoria en producción: configurá la URL de la API (ej. https://api.ejemplo.com/api o /api).",
      );
    }
    return LOCAL_FALLBACK;
  }

  // Root-relative: "/api". "//host" sería protocol-relative (otro origen):
  // se rechaza para no aceptar hosts no intencionales.
  if (value.startsWith("/")) {
    if (value.startsWith("//")) {
      throw new Error(
        `NEXT_PUBLIC_API_URL inválida ("${value}"): usá un path root-relative ("/api") o una URL absoluta http(s).`,
      );
    }
    return value.replace(/\/+$/, "") || "/";
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(
      `NEXT_PUBLIC_API_URL inválida ("${value}"): debe ser una URL absoluta http(s) o un path root-relative (ej. /api).`,
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `NEXT_PUBLIC_API_URL inválida ("${value}"): el protocolo debe ser http(s).`,
    );
  }

  return value.replace(/\/+$/, "");
}

/** Base URL efectiva de la API (validada al importar el módulo). */
export const API_BASE_URL = resolveApiBaseUrl();

/**
 * Pathname del base URL, para relativizar requests:
 * `https://host/api` → `/api`; `/api` → `/api`.
 */
export function apiBasePathname(): string {
  return API_BASE_URL.startsWith("/")
    ? API_BASE_URL
    : new URL(API_BASE_URL).pathname;
}
