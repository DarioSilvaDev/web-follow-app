"use client";

import { RouteError } from "@/components/shared/route-error";

interface AuthErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  retry?: () => void;
}

export default function AuthError({ error, reset, retry }: AuthErrorProps) {
  return (
    <RouteError
      error={error}
      reset={reset}
      retry={retry}
      title="No pudimos cargar esta pantalla"
      description="Reintentá en unos segundos; si el problema sigue, volvé a iniciar sesión."
    />
  );
}
