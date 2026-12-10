"use client";

import { RouteError } from "@/components/shared/route-error";

interface DashboardErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  retry?: () => void;
}

export default function DashboardError({
  error,
  reset,
  retry,
}: DashboardErrorProps) {
  return (
    <RouteError
      error={error}
      reset={reset}
      retry={retry}
      title="No pudimos cargar esta sección"
      description="El panel sigue funcionando: podés reintentar o volver a otra sección."
    />
  );
}
