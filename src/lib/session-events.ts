/**
 * Bus mínimo de eventos de sesión (sin dependencias, sin React).
 *
 * ¿Por qué existe? `lib/api.ts` necesita avisar que hubo un 403, pero NO
 * puede importar `providers/auth-provider.tsx` (el provider ya importa
 * `lib/api.ts` → ciclo). Este módulo rompe el ciclo: el cliente HTTP emite,
 * `SessionGuardProvider` suscribe y revalida la sesión.
 */

export interface ForbiddenEvent {
  /** Path relativo del request (para logging/DX, no se muestra al usuario). */
  path: string;
  at: number;
}

type ForbiddenListener = (event: ForbiddenEvent) => void;

const listeners = new Set<ForbiddenListener>();

export function emitForbidden(path: string): void {
  const event: ForbiddenEvent = { path, at: Date.now() };
  // Un listener que falla no debe impedir que los demás revaliden.
  for (const listener of Array.from(listeners)) {
    try {
      listener(event);
    } catch {
      // Best-effort: el backend ya devolvió 403, la UI no puede empeorarlo.
    }
  }
}

export function subscribeForbidden(listener: ForbiddenListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
