import type { ReactNode } from "react";

/** Error de campo inline (mismo rol/estilo en todas las secciones). */
export function FieldError({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm text-destructive" role="alert">
      {children}
    </p>
  );
}
