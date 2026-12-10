"use client";

/**
 * Guard de rutas por permiso (segundo nivel de protección de la UI).
 *
 * Se coloca en `(dashboard)/layout.tsx`: compara el pathname contra el mapa
 * de `lib/route-permissions.ts` y redirige a `/403` cuando la sesión ya
 * resolvió y el permiso falta. Mientras la sesión carga, muestra solo un
 * splash (evita parpadeo de contenido no autorizado).
 *
 * ¿Por qué no `proxy.ts`/middleware? La sesión es HttpOnly y los permisos se
 * resuelven en cliente desde `/auth/me`; un proxy exigiría un roundtrip extra
 * al backend. El backend SIGUE siendo la autoridad (403).
 */

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { resolveRoutePermission } from "@/lib/route-permissions";
import { LoadingState } from "@/components/ui/loading-state";
import { useSessionPermissions } from "@/hooks/use-session-permissions";

function GateSplash() {
  return <LoadingState label="Verificando permisos…" className="min-h-[40vh]" />;
}

export function PermissionGate({ children }: { children: React.ReactNode }) {
  const { can, isSessionLoading } = useSessionPermissions();
  const pathname = usePathname();
  const router = useRouter();

  const required = resolveRoutePermission(pathname);
  const denied =
    !isSessionLoading && required !== null && !can(required.permission);

  useEffect(() => {
    if (denied) {
      router.replace(`/403?from=${encodeURIComponent(pathname)}`);
    }
  }, [denied, pathname, router]);

  if (isSessionLoading || denied) return <GateSplash />;
  return <>{children}</>;
}
