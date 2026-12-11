"use client";

/**
 * Acciones del dashboard por contexto activo.
 *
 * - PRIMARIA (una sola, en el header del dashboard):
 *     PERSONAL    → "Agregar vehículo" (/vehicles/new)
 *     WORKSHOP    → "Nueva atención" (/atenciones/nueva). Si el taller no tiene
 *                   sucursales activas se reemplaza por "Agregar sucursal"
 *                   (owner) o "Ver sucursales" (solo lectura), sin botón gris.
 *     DEALERSHIP  → sin acción propia (no existe alta de vehículo/atención
 *                   para concesionaria en este flujo — no se inventa ruta)
 * - SECUNDARIAS (las quick actions que ya existían — F-023 / D-105;
 *   + Reclamos de F-2):
 *     WORKSHOP    → Atenciones · Verificaciones · Reclamos
 *     DEALERSHIP  → Ver vehículos · Miembros
 *
 * Todas las rutas son las MISMAS que usaba el dashboard anterior: cambia la
 * presentación, no los flujos. El gate de sucursales vive en
 * `useWorkshopBranchReadiness`; acá solo se consumen sus estados.
 */

import Link from "next/link";
import { PERMISSIONS } from "@/constants/permissions";
import { Car, FileText, Link2, Plus, Store, Users, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveContext } from "@/hooks/use-active-context";
import { useSessionPermissions } from "@/hooks/use-session-permissions";
import {
  isWorkshopBranchBlocked,
  useWorkshopBranchReadiness,
} from "@/hooks/use-workshop-branch-readiness";
import { BranchRequiredCallout } from "@/components/workshop/branch-required-callout";
import { cn } from "@/lib/utils";

interface DashboardAction {
  href: string;
  label: string;
  icon: LucideIcon;
  variant?: "default" | "outline";
}

interface DashboardActionsProps {
  className?: string;
}

export function DashboardActions({ className }: DashboardActionsProps) {
  const activeContext = useActiveContext();
  const { can } = useSessionPermissions();
  const canCreateCare = can(PERMISSIONS.careEpisodeCreate);
  const canListCare = can(PERMISSIONS.careEpisodeList);
  const canVerifyCare = can(PERMISSIONS.careEpisodeVerify);
  const isWorkshop = activeContext?.type === "WORKSHOP";
  const isDealership = activeContext?.type === "DEALERSHIP";
  const workshopId =
    activeContext?.type === "WORKSHOP" ? activeContext.workshopId : null;
  const { status } = useWorkshopBranchReadiness();
  const isBranchBlocked = isWorkshop && isWorkshopBranchBlocked(status);
  const canManageBranches = status === "blocked-can-manage";
  const branchHref = `/workshops/${workshopId ?? ""}?tab=sucursales`;

  const primary: DashboardAction | null = isWorkshop
    ? isBranchBlocked
      ? {
          href: branchHref,
          label: canManageBranches ? "Agregar sucursal" : "Ver sucursales",
          icon: Store,
          variant: canManageBranches ? "default" : "outline",
        }
      : canCreateCare
        ? { href: "/atenciones/nueva", label: "Nueva atención", icon: Wrench }
        : null
    : isDealership
      ? null
      : { href: "/vehicles/new", label: "Agregar vehículo", icon: Plus };

  const secondary: DashboardAction[] = [];
  if (isWorkshop) {
    // Gates de UX: un rol sin `care-episode.list` / `verify` no ve estas
    // acciones (el backend también las rechaza con 403).
    if (canListCare) {
      secondary.push({
        href: "/atenciones",
        label: "Atenciones",
        icon: FileText,
      });
    }
    if (canVerifyCare) {
      secondary.push({
        href: "/atenciones/verificaciones",
        label: "Verificaciones",
        icon: FileText,
      });
    }
    secondary.push(
      // F-2: acceso al listado de reclamos del taller (sin nav item —
      // decisión derivada, flag en el reporte). La página maneja su propio
      // estado sin permiso (§2.14).
      { href: "/reclamos", label: "Reclamos", icon: Link2 },
    );
  }
  if (isDealership && activeContext?.type === "DEALERSHIP") {
    secondary.push(
      { href: "/vehicles", label: "Ver vehículos", icon: Car },
      {
        href: `/dealerships/${activeContext.dealershipId}?tab=members`,
        label: "Miembros",
        icon: Users,
      },
    );
  }

  if (!primary && secondary.length === 0) return null;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {primary && (
          <Link href={primary.href}>
            <Button
              className="min-h-11 px-5"
              variant={primary.variant}
              data-tour={
                primary.label === "Nueva atención"
                  ? "dashboard-nueva-atencion"
                  : undefined
              }
            >
              <primary.icon className="mr-1.5" aria-hidden="true" />
              {primary.label}
            </Button>
          </Link>
        )}
        {secondary.map((action) => (
          <Link key={action.href} href={action.href}>
            <Button variant="outline" size="sm">
              <action.icon className="mr-1.5" aria-hidden="true" />
              {action.label}
            </Button>
          </Link>
        ))}
      </div>
      {isBranchBlocked && (
        <BranchRequiredCallout
          variant={canManageBranches ? "can-manage" : "read-only"}
          workshopId={workshopId}
          // El CTA primario ya hace esta acción: no duplicar el link acá.
          action={null}
        />
      )}
    </div>
  );
}
