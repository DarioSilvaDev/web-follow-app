import { RouteLoading } from "@/components/shared/route-loading";

/** Fallback de navegación dentro del shell autenticado. */
export default function DashboardLoading() {
  return <RouteLoading label="Cargando la sección…" />;
}
