"use client";

/**
 * Reacción global al 403 del backend.
 *
 * 1. Muestra un aviso claro (sin librería de toast: convención del repo,
 *    `Callout` con `role="alert"`, mensaje propio — nunca texto crudo del API).
 * 2. Revalida la sesión (`GET /auth/me`) para refrescar permisos y
 *    invalida las queries activas para que la UI se re-renderice con ellos.
 *
 * El evento llega desde `lib/api.ts` vía `lib/session-events.ts` (rompe el
 * ciclo de imports api ↔ auth-provider).
 */

import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Callout } from "@/components/ui/callout";
import { useAuth } from "@/hooks/use-auth";
import { sessionQueryKey } from "@/hooks/use-session-query";
import { subscribeForbidden } from "@/lib/session-events";

const FORBIDDEN_MESSAGE =
  "No tenés permiso para realizar esta acción. Actualizamos tu sesión; si creés que es un error, contactá al administrador.";
const AUTO_DISMISS_MS = 6_000;

export function SessionGuardProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const { refreshSession } = useAuth();
  const [notice, setNotice] = useState(false);
  const revalidatingRef = useRef(false);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    setNotice(false);
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = null;
  }, []);

  useEffect(() => {
    return subscribeForbidden(() => {
      setNotice(true);
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = setTimeout(() => setNotice(false), AUTO_DISMISS_MS);

      // Un batch de 403 concurrentes no debe disparar N refreshes.
      if (revalidatingRef.current) return;
      revalidatingRef.current = true;
      void (async () => {
        try {
          // refreshSession ya revalida la identidad: invalidar también
          // ["session"] dispararía un segundo GET /auth/me.
          await refreshSession();
          await queryClient.invalidateQueries({
            predicate: (query) => query.queryKey[0] !== sessionQueryKey[0],
          });
        } catch {
          // La sesión puede haberse perdido; AuthProvider ya lo resuelve.
        } finally {
          revalidatingRef.current = false;
        }
      })();
    });
  }, [refreshSession, queryClient]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, []);

  return (
    <>
      {children}
      {notice && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
          <div className="pointer-events-auto flex w-full max-w-md items-start gap-2">
            <Callout variant="destructive" role="alert" className="flex-1 shadow-lg">
              {FORBIDDEN_MESSAGE}
            </Callout>
            <button
              type="button"
              onClick={dismiss}
              aria-label="Cerrar aviso"
              className="mt-0.5 rounded-md p-2 text-foreground/70 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
