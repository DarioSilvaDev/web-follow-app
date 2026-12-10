"use client";

/**
 * Estados compartidos de las listas del detalle de taller para MIEMBROS
 * (Equipo e invitaciones, Roles y permisos).
 *
 * Por qué existe: las dos secciones nuevas repiten el mismo triplete
 * carga/error con reintento. Se centraliza acá en vez de duplicarlo o crear un
 * componente genérico de tabla: sigue siendo presentacional y específico del
 * dominio taller.
 *
 * Accesibilidad:
 * - Carga: `role="status"` con texto para lectores de pantalla (el skeleton es
 *   decorativo, `aria-hidden`).
 * - Error: `Callout` destructivo con `role="alert"` y botón Reintentar
 *   (target táctil `min-h-11`).
 */

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";

interface WorkshopListSkeletonProps {
  /** Texto anunciado por lectores de pantalla, p. ej. "Cargando miembros…". */
  label: string;
  rows?: number;
}

export function WorkshopListSkeleton({
  label,
  rows = 3,
}: WorkshopListSkeletonProps) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="h-14 animate-pulse rounded-lg border bg-muted/50"
        />
      ))}
    </div>
  );
}

interface WorkshopListErrorProps {
  /** Copy ya mapeado (nunca el mensaje crudo del backend). */
  message: string;
  onRetry: () => void;
}

export function WorkshopListError({ message, onRetry }: WorkshopListErrorProps) {
  return (
    <Callout variant="destructive" role="alert">
      <div className="flex flex-col items-start gap-2">
        <span>{message}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={onRetry}
        >
          <RefreshCw className="mr-1" aria-hidden="true" />
          Reintentar
        </Button>
      </div>
    </Callout>
  );
}
