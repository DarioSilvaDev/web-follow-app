import { cn } from "@/lib/utils";

/**
 * LoadingState — estado de carga estándar de sección/página.
 *
 * MISMO spinner que usan los gates del shell y `RouteLoading` (borde neutro +
 * arco `foreground`) para que toda la app hable el mismo lenguaje visual.
 * No usar para spinners de botón (un botón en vuelo muestra `Loader2` chico
 * junto a su texto): esto es para regiones que esperan datos.
 */
interface LoadingStateProps {
  /** Mensaje visible y accesible del estado de carga. */
  label?: string;
  /** Reduce el aire vertical (uso dentro de tarjetas/secciones). */
  compact?: boolean;
  /** Ocupa todo el viewport (splash de shell). */
  fullScreen?: boolean;
  className?: string;
}

export function LoadingState({
  label = "Cargando…",
  compact = false,
  fullScreen = false,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex w-full items-center justify-center gap-2 text-sm text-muted-foreground",
        fullScreen ? "min-h-screen" : compact ? "py-6" : "py-10",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent"
      />
      <span>{label}</span>
    </div>
  );
}

export type { LoadingStateProps };
