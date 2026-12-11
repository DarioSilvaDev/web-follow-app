"use client";

import { AlertTriangle } from "lucide-react";
import { Callout } from "@/components/ui/callout";

export interface InUseWarningProps {
  /** Nombre del recurso que impide la eliminación (contrato). */
  entity: string;
  /** Mensaje custom; si se omite se usa el copy por defecto. */
  message?: string;
  /** Variante del callout (default "warning"). */
  variant?: "warning" | "info";
}

const DEFAULT_MESSAGE = "No se puede eliminar porque está en uso por uno o más registros.";

export function InUseWarning({
  entity,
  message,
  variant = "warning",
}: InUseWarningProps) {
  const text = message ?? DEFAULT_MESSAGE;

  return (
    <Callout variant={variant} role="status" className="flex items-start gap-2">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 break-words">
        {text}
        <span className="text-[length:var(--type-meta)] text-muted-foreground block mt-0.5">
          La entidad “{entity}” tiene dependencias activas.
        </span>
      </div>
    </Callout>
  );
}
