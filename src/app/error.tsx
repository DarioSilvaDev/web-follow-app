"use client";

import { RouteError } from "@/components/shared/route-error";

interface RootErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  retry?: () => void;
}

export default function RootError({ error, reset, retry }: RootErrorProps) {
  return (
    <RouteError
      error={error}
      reset={reset}
      retry={retry}
      title="Algo salió mal"
      description="Ocurrió un error inesperado al cargar la aplicación. Podés intentar de nuevo."
    />
  );
}
