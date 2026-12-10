"use client";

/**
 * Gate de UX: disponibilidad de sucursales activas del taller en contexto.
 *
 * Regla ÚNICA (no reimplementar en las pantallas):
 * - Fuera de WORKSHOP (`PERSONAL`/`DEALERSHIP`) no hay gate → `"personal"`.
 * - `GET /workshops/:id` devuelve solo `branches` activas: con ≥1 basta
 *   (`"ready"`). NUNCA se usa `branchCount` (incluye inactivas) para decidir.
 * - Con 0 activas, el CTA depende de `workshop.branch.create` vía
 *   `canInWorkshop` (owner / super_admin): `"blocked-can-manage"` o
 *   `"blocked-read-only"`.
 * - Error de red/API → `"error"`: no afirmamos que no hay sucursales, por eso
 *   los CTAs siguen habilitados.
 *
 * La query usa la MISMA key que el detalle del taller y el check-in
 * (`["workshop", workshopId]`) → cache compartida, sin fetch duplicado; al
 * crear una sucursal se invalida esa key y este hook se actualiza solo.
 *
 * NUNCA es security boundary: el backend sigue siendo la frontera real.
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useActiveContext } from "@/hooks/use-active-context";
import { useAuth } from "@/hooks/use-auth";
import { canInWorkshop } from "@/lib/admin-access";
import { workshopApi } from "@/lib/api";
import { workshopKeys } from "@/lib/query-keys";

export type WorkshopBranchReadinessStatus =
  | "personal"
  | "loading"
  | "ready"
  | "blocked-can-manage"
  | "blocked-read-only"
  | "error";

export interface WorkshopBranchReadiness {
  status: WorkshopBranchReadinessStatus;
  /** Solo sucursales ACTIVAS (`branches` del GET /workshops/:id). */
  activeBranchCount: number;
  canManageBranches: boolean;
}

/** `true` solo para los estados que bloquean el alta de atenciones. */
export function isWorkshopBranchBlocked(
  status: WorkshopBranchReadinessStatus,
): status is "blocked-can-manage" | "blocked-read-only" {
  return status === "blocked-can-manage" || status === "blocked-read-only";
}

export function useWorkshopBranchReadiness(): WorkshopBranchReadiness {
  const activeContext = useActiveContext();
  const { user } = useAuth();
  const workshopId =
    activeContext?.type === "WORKSHOP" ? activeContext.workshopId : null;

  const canManageBranches = canInWorkshop(
    user,
    workshopId,
    "workshop.branch.create",
  );

  const workshopQuery = useQuery({
    queryKey: workshopKeys.detail(workshopId),
    queryFn: () => workshopApi.getWorkshop(workshopId as string),
    enabled: Boolean(workshopId),
    retry: false,
  });

  const activeBranchCount = workshopQuery.data?.branches?.length ?? 0;

  let status: WorkshopBranchReadinessStatus;
  if (!workshopId) {
    status = "personal";
  } else if (workshopQuery.isError) {
    status = "error";
  } else if (workshopQuery.isPending || workshopQuery.isLoading) {
    status = "loading";
  } else if (activeBranchCount >= 1) {
    status = "ready";
  } else {
    status = canManageBranches ? "blocked-can-manage" : "blocked-read-only";
  }

  return useMemo(
    () => ({ status, activeBranchCount, canManageBranches }),
    [status, activeBranchCount, canManageBranches],
  );
}
