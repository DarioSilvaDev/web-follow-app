import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { Callout } from "@/components/ui/callout";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader, PageTitle } from "@/components/ui/page-header";

/**
 * Destino de los guards de ruta por permiso. Fuera del grupo (dashboard)
 * para que no vuelva a entrar en el `PermissionGate` (evita redirect loop).
 */
export default function ForbiddenPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-10">
      <PageHeader>
        <PageTitle
          title="Sin permiso para esta sección"
          description="Tu usuario no tiene los permisos necesarios para ver esta pantalla."
        />
      </PageHeader>

      <Callout variant="warning" role="alert" icon={ShieldAlert}>
        Si creés que tenés que acceder, pedile al administrador que revise los
        permisos de tu rol.
      </Callout>

      <Link href="/dashboard" className={buttonVariants({ className: "w-fit" })}>
        Volver al inicio
      </Link>
    </div>
  );
}
