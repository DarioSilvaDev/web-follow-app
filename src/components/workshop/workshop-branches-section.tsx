"use client";

/**
 * Sucursales del taller — auto-servicio "Mi taller"
 * (DECISION-REGISTER PROD-001, PROD-003).
 *
 * Matriz de acceso:
 * - VER: cualquier miembro activo del taller y super_admin. `GET /workshops/:id`
 *   (WorkshopResponseDto) devuelve las sucursales activas, sede primero.
 * - EDITAR: `workshop.branch.update` (owner / super_admin con membresía).
 *   El super_admin SIN membresía no pasa `WorkshopGuard`, así que usa el
 *   endpoint de plataforma `PATCH /admin/workshops/:id/branches/:branchId`
 *   (`admin.workshops.branches`).
 * - CREAR: `workshop.branch.create` (owner / super_admin).
 *
 * No hay alta/baja de sucursales inactivas ni horarios acá: `GET /workshops/:id`
 * solo devuelve activas y no existe un listado de inactivas (BE-002). Por eso
 * la edición tampoco permite desactivar ni cambiar la sede (BE-003: el backend
 * todavía no garantiza una sola sede principal).
 *
 * La UI es un gate: el backend (`WorkshopGuard` + `PermissionsGuard`) es la
 * frontera real.
 */

import { useState } from "react";
import {
  Building2,
  ChevronRight,
  MapPin,
  Mail,
  Phone,
  Plus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { TourLauncher } from "@/components/onboarding/tour-launcher";
import { WorkshopBranchForm } from "@/components/workshop/workshop-branch-form";
import { useAuth } from "@/hooks/use-auth";
import { useWorkshopBranchReadiness } from "@/hooks/use-workshop-branch-readiness";
import { adminApi, workshopApi } from "@/lib/api";
import { can, canInWorkshop } from "@/lib/admin-access";
import { PERMISSIONS } from "@/constants/permissions";
import type {
  UpdateBranchInput,
  WorkshopBranch,
  WorkshopDetail,
} from "@/types/workshop";

interface WorkshopBranchesSectionProps {
  workshop: WorkshopDetail;
}

function branchAddress(branch: WorkshopBranch): string {
  return [branch.street, branch.streetNumber, branch.city, branch.state]
    .filter(Boolean)
    .join(", ");
}

export function WorkshopBranchesSection({
  workshop,
}: WorkshopBranchesSectionProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingBranch, setEditingBranch] = useState<WorkshopBranch | null>(
    null,
  );
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const { canManageBranches } = useWorkshopBranchReadiness();
  const { user } = useAuth();

  // `GET /workshops/:id` ordena por `isHeadquarters desc`: la sede ya viene
  // primera, pero el orden no es un contrato de la API — se ordena acá para no
  // depender de él.
  const branches = [...(workshop.branches ?? [])].sort(
    (a, b) => Number(b.isHeadquarters) - Number(a.isHeadquarters),
  );

  // Edición: permiso del taller (owner) o de plataforma (super_admin sin
  // membresía → endpoint admin). `canInWorkshop` incluye el bypass de
  // super_admin, por eso se exige membresía para elegir el endpoint del taller.
  const isMember = Boolean(
    user?.workshopMemberships?.some(
      (membership) => membership.workshopId === workshop.id,
    ),
  );
  const canEditAsMember =
    isMember &&
    canInWorkshop(user, workshop.id, PERMISSIONS.workshopBranchUpdate);
  const canEditAsAdmin = can(user, PERMISSIONS.adminWorkshopsBranches);
  const canEditBranches = canEditAsMember || canEditAsAdmin;
  const updateBranch = canEditAsMember
    ? (branchId: string, input: UpdateBranchInput) =>
        workshopApi.updateBranch(workshop.id, branchId, input)
    : (branchId: string, input: UpdateBranchInput) =>
        adminApi.updateWorkshopBranch(workshop.id, branchId, input);

  const showSuccess = (message: string) => {
    setSuccessBanner(message);
    setTimeout(() => setSuccessBanner(null), 4000);
  };

  // Pantalla de edición/alta: reemplaza la lista (como la referencia mobile).
  if (showForm || editingBranch) {
    return (
      <div className="flex flex-col gap-4">
        {showForm && (
          <WorkshopBranchForm
            workshop={workshop}
            onSuccess={() => {
              setShowForm(false);
              showSuccess("La sucursal se agregó.");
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
        {editingBranch && (
          <WorkshopBranchForm
            key={editingBranch.id}
            workshop={workshop}
            branch={editingBranch}
            onUpdate={updateBranch}
            onSuccess={() => {
              setEditingBranch(null);
              showSuccess("La sucursal se actualizó.");
            }}
            onCancel={() => setEditingBranch(null)}
            onError={(status) => {
              if (status === 403) {
                setAccessDenied(true);
                setEditingBranch(null);
              }
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Sucursales</h2>
        <div className="flex flex-wrap items-center gap-2">
          <TourLauncher
            tourId="branch"
            label="Ver tutorial"
            variant="ghost"
          />
          {canManageBranches && !accessDenied && (
            <Button
              type="button"
              onClick={() => {
                setSuccessBanner(null);
                setShowForm(true);
              }}
              data-tour="workshop-btn-nueva-sucursal"
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Agregar sucursal
            </Button>
          )}
        </div>
      </div>

      {branches.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Todavía no tenés sucursales activas"
          description="Registrá la sede donde recibís vehículos para poder registrar atenciones."
          action={
            canManageBranches && !accessDenied ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setSuccessBanner(null);
                  setShowForm(true);
                }}
              >
                Agregar la primera sucursal
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="flex flex-col gap-2">
          {branches.map((branch) => {
            const address = branchAddress(branch);
            const body = (
              <>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {branch.name}
                    </span>
                    {branch.isHeadquarters && (
                      <Badge variant="secondary">Sede</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <MapPin
                      className="size-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    {address ||
                      (canEditBranches
                        ? "Completar dirección"
                        : "Sin dirección registrada")}
                  </p>
                  {(branch.phone || branch.email) && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                      {branch.phone && (
                        <span className="inline-flex items-center gap-1.5">
                          <Phone
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          {branch.phone}
                        </span>
                      )}
                      {branch.email && (
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <Mail
                            className="size-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{branch.email}</span>
                        </span>
                      )}
                    </p>
                  )}
                </div>
                {canEditBranches && (
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                )}
              </>
            );

            return (
              <li key={branch.id}>
                {canEditBranches ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSuccessBanner(null);
                      setEditingBranch(branch);
                    }}
                    aria-label={`Editar sucursal ${branch.name}`}
                    className="group flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 rounded-lg border p-3">
                    {body}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {accessDenied && (
        <p className="rounded-lg border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          Necesitás permiso de administrador del taller para administrar
          sucursales.
        </p>
      )}

      {successBanner && <Callout variant="success">{successBanner}</Callout>}
    </div>
  );
}
