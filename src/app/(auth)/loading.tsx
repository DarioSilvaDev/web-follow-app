import { RouteLoading } from "@/components/shared/route-loading";

/** Fallback de navegación para el grupo público de autenticación. */
export default function AuthLoading() {
  return <RouteLoading label="Cargando…" />;
}
