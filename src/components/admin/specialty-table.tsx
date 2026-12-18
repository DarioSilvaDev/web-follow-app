"use client";

/**
 * Tabla de especialidades del catálogo (admin).
 *
 * Presentacional pura: recibe datos y callbacks. Las acciones se ocultan si
 * el usuario no tiene el permiso correspondiente (gate de UX; el backend es
 * la autoridad).
 */
import { Edit2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminSpecialtyItem } from "@/types/admin";

export interface SpecialtyTableProps {
  specialties: AdminSpecialtyItem[];
  canUpdate: boolean;
  canDelete: boolean;
  onEdit: (specialty: AdminSpecialtyItem) => void;
  onDelete: (specialty: AdminSpecialtyItem) => void;
}

export function SpecialtyTable({
  specialties,
  canUpdate,
  canDelete,
  onEdit,
  onDelete,
}: SpecialtyTableProps) {
  return (
    <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-sm md:block">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">
          Especialidades del catálogo de atención
        </caption>
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-4 py-2.5 font-medium">
              Especialidad
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Descripción
            </th>
            {(canUpdate || canDelete) && (
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Acciones
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {specialties.map((specialty) => (
            <tr
              key={specialty.id}
              className="border-b border-border align-middle last:border-b-0"
            >
              <td className="max-w-72 px-4 py-2">
                <span className="block truncate font-medium text-foreground">
                  {specialty.name}
                </span>
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {specialty.code}
                </span>
              </td>
              <td className="max-w-96 px-3 py-2 text-muted-foreground">
                {specialty.description ? (
                  <span className="line-clamp-2">{specialty.description}</span>
                ) : (
                  "—"
                )}
              </td>
              {(canUpdate || canDelete) && (
                <td className="px-3 py-2">
                  <div className="flex items-center justify-end gap-1">
                    {canUpdate && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onEdit(specialty)}
                        aria-label={`Editar especialidad ${specialty.name}`}
                      >
                        <Edit2 className="h-3 w-3" />
                        Editar
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onDelete(specialty)}
                        aria-label={`Eliminar especialidad ${specialty.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
