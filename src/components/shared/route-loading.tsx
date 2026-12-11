import { cn } from "@/lib/utils";

/**
 * Estado de carga para los `loading.tsx` de ruta (Suspense boundary).
 *
 * Mismo spinner que usan los gates del shell (borde neutro + arco
 * `foreground`) para que la transición entre segmentos no cambie de
 * lenguaje visual. `fullScreen` para el boundary raíz; el default deja
 * aire suficiente dentro de un layout ya montado.
 */
interface RouteLoadingProps {
  /** Texto accesible (visible solo para lectores de pantalla). */
  label?: string;
  /** Ocupa todo el viewport (boundary raíz). */
  fullScreen?: boolean;
  className?: string;
}

export function RouteLoading({
  label = "Cargando…",
  fullScreen = false,
  className,
}: RouteLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex w-full items-center justify-center",
        fullScreen ? "min-h-screen" : "min-h-[40vh]",
        className,
      )}
    >
      <div
        className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-foreground"
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </div>
  );
}
