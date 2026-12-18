"use client";

/**
 * Lista COMPACTA de especialidades del catálogo (admin) para mobile (< md).
 *
 * La tabla ancha queda solo para desktop: acá cada especialidad es una fila de
 * 3 líneas (nombre, código, descripción) con acciones directas a la derecha.
 *
 * Accesibilidad: el bloque de datos es un <button> que abre la edición (si hay
 * permiso) y las acciones son botones HERMANOS, nunca anidados dentro de él.
 *
 * Presentacional pura: recibe datos y callbacks; el backend es la autoridad.
 */
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminSpecialtyItem } from "@/types/admin";

export interface SpecialtyMobileListProps {
  specialties: AdminSpecialtyItem[];
  canUpdate: boolean;
  canDelete: boolean;
  onEdit: (specialty: AdminSpecialtyItem) => void;
  onDelete: (specialty: AdminSpecialtyItem) => void;
}

export function SpecialtyMobileList({
  specialties,
  canUpdate,
  canDelete,
  onEdit,
  onDelete,
}: SpecialtyMobileListProps) {
  return (
    <ul
      aria-label="Especialidades"
      className="flex flex-col rounded-xl border bg-card shadow-sm md:hidden"
    >
      {specialties.map((specialty) => (
        <li
          key={specialty.id}
          className="relative border-b border-border last:border-b-0"
        >
          <div className="flex items-start gap-1 px-3 py-3">
            <button
              type="button"
              onClick={() => onEdit(specialty)}
              disabled={!canUpdate}
              className="min-w-0 flex-1 rounded-md text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
            >
              <span className="block truncate font-medium text-foreground">
                {specialty.name}
              </span>
              <span className="block truncate font-mono text-xs text-muted-foreground">
                {specialty.code}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {specialty.description ?? "Sin descripción"}
              </span>
            </button>

            {canDelete && (
              <div className="flex shrink-0 items-center">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onDelete(specialty)}
                  aria-label={`Eliminar especialidad ${specialty.name}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
