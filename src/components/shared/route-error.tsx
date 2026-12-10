"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Fallback compartido de los `error.tsx` de ruta (error boundary).
 *
 * Next.js 16.3 pasa `retry` (re-fetch + re-render del segmento) y `reset`
 * (solo re-render). Se prefiere `retry`; `reset` queda como fallback para no
 * romper si el runtime solo pasa uno. Nunca muestra el mensaje crudo del
 * error al usuario: el detalle queda en consola y, si existe, se muestra el
 * `digest` como código de referencia.
 */
interface RouteErrorProps {
  error: Error & { digest?: string };
  reset?: () => void;
  retry?: () => void;
  title?: string;
  description?: string;
}

export function RouteError({
  error,
  reset,
  retry,
  title = "No pudimos cargar esta sección",
  description = "Ocurrió un error inesperado. Podés intentar de nuevo.",
}: RouteErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const handleRetry = retry ?? reset;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 py-10">
      <Card>
        <CardContent className="grid gap-4">
          <Callout variant="destructive" role="alert" icon={AlertTriangle}>
            <p className="font-medium">{title}</p>
            <p className="mt-0.5 text-sm">{description}</p>
            {error.digest && (
              <p className="mt-1 text-xs text-muted-foreground">
                Código de referencia: {error.digest}
              </p>
            )}
          </Callout>

          {handleRetry && (
            <Button type="button" onClick={handleRetry} className="w-fit">
              Reintentar
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
