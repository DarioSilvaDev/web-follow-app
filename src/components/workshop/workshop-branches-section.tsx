"use client";

/**
 * Sucursales del taller — auto-servicio "Mi taller"
 * (DECISION-REGISTER PROD-001, PROD-003).
 *
 * ALCANCE DE ESTA ITERACIÓN: **alta y lectura**. No hay edición, ni
 * desactivación, ni horarios.
 *
 * Por qué: `POST /workshops/:id/branches` sí existe (`workshop.branch.create`),
 * pero NO existen `GET /:id/branches`, `PATCH /:id/branches/:branchId` ni
 * desactivar (`BE-002`, pendiente en backend). Además `GET /workshops/:id`
 * devuelve únicamente sucursales **activas** y no hay forma de listar las
 * inactivas: sin el endpoint de listado, una sucursal desactivada quedaría
 * inaccesible e inmanejable. Implementar edición o baja antes de ese endpoint
 * produciría datos irrecuperables.
 *
 * Los horarios quedan fuera por la misma razón: existe
 * `POST /:id/branches/:branchId/hours` (`workshop.hours.set`) pero no existe su
 * getter, y escribir sin poder leer preclude sobrescribir a ciegas.
 *
 * Esta pantalla es la que cierra el bloqueo funcional del taller: `/atenciones/
 * nueva` deshabilita el submit cuando no hay sucursales activas, y hasta ahora
 * no existía ninguna forma de crear la primera. El formulario se extrajo a
 * `WorkshopBranchForm` para reutilizarlo en el diálogo inline del check-in.
 */

import { useState } from "react";
import { Building2, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { TourLauncher } from "@/components/onboarding/tour-launcher";
import { WorkshopBranchForm } from "@/components/workshop/workshop-branch-form";
import { useWorkshopBranchReadiness } from "@/hooks/use-workshop-branch-readiness";
import type { WorkshopDetail } from "@/types/workshop";

interface WorkshopBranchesSectionProps {
  workshop: WorkshopDetail;
}

export function WorkshopBranchesSection({
  workshop,
}: WorkshopBranchesSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const { canManageBranches } = useWorkshopBranchReadiness();

  // `GET /workshops/:id` ordena por `isHeadquarters desc`: la sede ya viene
  // primera, pero el orden no es un contrato de la API — se ordena acá para no
  // depender de él.
  const branches = [...(workshop.branches ?? [])].sort(
    (a, b) => Number(b.isHeadquarters) - Number(a.isHeadquarters),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-end">
        <TourLauncher tourId="branch" label="Ver tutorial: Cargar sucursal" />
      </div>
      {branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Todavía no tenés sucursales activas"
          description="Registrá la sede donde recibís vehículos para poder registrar atenciones."
          action={
            canManageBranches && !accessDenied ? (
              <Button type="button" size="sm" onClick={() => setShowForm(true)}>
                Agregar la primera sucursal
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {branches.map((branch) => (
            <li key={branch.id} className="rounded-lg border p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{branch.name}</span>
                {branch.isHeadquarters && (
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                    Sede
                  </span>
                )}
              </div>
              {(branch.street || branch.city) && (
                <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {[branch.street, branch.streetNumber, branch.city, branch.state]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
              {branch.phone && (
                <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  {branch.phone}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {branches.length > 0 && canManageBranches && !accessDenied && !showForm && (
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setShowForm(true)}
            data-tour="workshop-btn-nueva-sucursal"
          >
            Agregar sucursal
          </Button>
        </div>
      )}

      {accessDenied && (
        <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Necesitás permiso de administrador del taller para agregar sucursales.
        </p>
      )}

      {successBanner && <Callout variant="success">{successBanner}</Callout>}

      {showForm && (
        <WorkshopBranchForm
          workshop={workshop}
          onSuccess={() => {
            setShowForm(false);
            setSuccessBanner("La sucursal se agregó.");
            setTimeout(() => setSuccessBanner(null), 4000);
          }}
          onCancel={() => setShowForm(false)}
          onError={(status) => {
            if (status === 403) {
              setAccessDenied(true);
              setShowForm(false);
            }
          }}
        />
      )}
    </div>
  );
}
