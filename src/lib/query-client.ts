import { QueryClient } from "@tanstack/react-query";

/**
 * Instancia estable y exportable de QueryClient.
 *
 * Permite invalidar queries (p.ej. `['session']`) desde fuera del árbol
 * React (selectores de taller, manejadores de 403, etc.) sin depender de
 * `useQueryClient()` dentro de un componente.
 *
 * El QueryProvider de `src/providers/query-provider.tsx` reutiliza esta
 * misma instancia para que la invalidación sea coherente en toda la app.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 300_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
