import { RouteLoading } from "@/components/shared/route-loading";

/** Fallback raíz: cubre la navegación inicial de cualquier segmento. */
export default function RootLoading() {
  return <RouteLoading fullScreen label="Cargando la aplicación…" />;
}
