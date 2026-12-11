import { AlertTriangle, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * ErrorState — estado de error estándar de sección/página.
 *
 * Mismo esqueleto que `EmptyState` (icono + título + descripción + acción),
 * pero con semántica de error: icono de alerta por defecto y reintento
 * opcional. El mensaje siempre es propio (nunca el texto crudo del API): la
 * página pasa la descripción ya mapeada.
 */
interface ErrorStateProps {
  title: string;
  description?: string;
  /** Si existe, muestra el botón de reintento. */
  onRetry?: () => void;
  retryLabel?: string;
  icon?: LucideIcon;
  /** Reduce el padding vertical (uso dentro de tarjetas). */
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = "Reintentar",
  icon = AlertTriangle,
  compact = false,
  className,
}: ErrorStateProps) {
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      compact={compact}
      className={className}
      action={
        onRetry ? (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : undefined
      }
    />
  );
}

export type { ErrorStateProps };
