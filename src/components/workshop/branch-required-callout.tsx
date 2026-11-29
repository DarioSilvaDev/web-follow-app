"use client";

/**
 * Banner centralizado del gate de sucursales activas.
 *
 * Envuelve al `Callout` del DS con copys e `id` estables para que cualquier
 * pantalla pueda referenciarlo desde `aria-describedby` (select de sucursal,
 * submit del check-in, etc.). La decisión de cuándo mostrarlo se toma en
 * `useWorkshopBranchReadiness`; acá solo se presenta.
 *
 * - `can-manage` / `read-only`: `role="status"`, título en negrita + cuerpo +
 *   acción opcional (por defecto un link al tab Sucursales del taller).
 * - `error`: `role="alert"` y "Reintentar". NO afirma que no hay sucursales:
 *   los CTAs de la pantalla siguen habilitados.
 *
 * Para suprimir la acción (p. ej. cuando el CTA primario ya es "Agregar
 * sucursal") pasar `action={null}`.
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { RotateCw, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";

/** Id estable para `aria-describedby` en todos los consumidores del gate. */
export const BRANCH_REQUIRED_BANNER_ID = "workshop-branch-required";

export type BranchRequiredCalloutVariant = "can-manage" | "read-only" | "error";

interface BranchRequiredCalloutProps {
  variant: BranchRequiredCalloutVariant;
  /** Usado por la acción por defecto: `/workshops/:id?tab=sucursales`. */
  workshopId?: string | null;
  /** `null` suprime la acción; `undefined` usa el link por defecto. */
  action?: ReactNode | null;
  onRetry?: () => void;
  className?: string;
}

export function BranchRequiredCallout({
  variant,
  workshopId,
  action,
  onRetry,
  className,
}: BranchRequiredCalloutProps) {
  if (variant === "error") {
    return (
      <Callout
        id={BRANCH_REQUIRED_BANNER_ID}
        variant="destructive"
        role="alert"
        className={className}
      >
        <div className="flex flex-col items-start gap-2">
          <p className="font-semibold">
            No pudimos verificar las sucursales del taller.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={onRetry}
          >
            <RotateCw className="mr-1.5" aria-hidden="true" />
            Reintentar
          </Button>
        </div>
      </Callout>
    );
  }

  const canManage = variant === "can-manage";
  const defaultAction = workshopId ? (
    <Link href={`/workshops/${workshopId}?tab=sucursales`}>
      <Button
        type="button"
        variant={canManage ? "default" : "outline"}
        className="min-h-11 px-5"
      >
        <Store className="mr-1.5" aria-hidden="true" />
        {canManage ? "Agregar sucursal" : "Ver sucursales"}
      </Button>
    </Link>
  ) : null;
  const resolvedAction = action === undefined ? defaultAction : action;

  return (
    <Callout
      id={BRANCH_REQUIRED_BANNER_ID}
      variant="info"
      role="status"
      className={className}
    >
      <div className="flex flex-col items-start gap-2">
        <p className="font-semibold">Tu taller no tiene sucursales activas</p>
        <p className="font-normal">
          {canManage
            ? "Necesitás al menos una sucursal activa para registrar atenciones."
            : "Para registrar atenciones, pedile a un administrador del taller que agregue una."}
        </p>
        {resolvedAction}
      </div>
    </Callout>
  );
}
