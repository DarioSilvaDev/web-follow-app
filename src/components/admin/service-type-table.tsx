"use client";

/**
 * Tabla DESKTOP (md+) de tipos de atención del catálogo (admin).
 *
 * La vista mobile vive en `service-type-mobile-list.tsx` (filas compactas +
 * header sticky + Bottom Sheet de acciones). Acá se conserva la tabla densa
 * original, oculta en mobile.
 *
 * Presentacional pura: recibe datos y callbacks. Cada acción se oculta si el
 * usuario no tiene el permiso correspondiente (gate de UX; el backend es la
 * autoridad).
 */
import { Edit2, Power, Tags, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AdminServiceTypeItem } from "@/types/admin";

export interface ServiceTypeTableProps {
  serviceTypes: AdminServiceTypeItem[];
  canUpdate: boolean;
  canDelete: boolean;
  canLink: boolean;
  onEdit: (serviceType: AdminServiceTypeItem) => void;
  onDelete: (serviceType: AdminServiceTypeItem) => void;
  onLink: (serviceType: AdminServiceTypeItem) => void;
  onToggleActive: (serviceType: AdminServiceTypeItem) => void;
  /** Id del tipo con el toggle de estado en vuelo (deshabilita el botón). */
  togglingId?: string | null;
}

export function ServiceTypeTable({
  serviceTypes,
  canUpdate,
  canDelete,
  canLink,
  onEdit,
  onDelete,
  onLink,
  onToggleActive,
  togglingId = null,
}: ServiceTypeTableProps) {
  const hasActions = canUpdate || canDelete || canLink;

  return (
    <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-sm md:block">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">
          Tipos de atención del catálogo, con sus especialidades vinculadas
        </caption>
        <thead>
          <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="px-4 py-2.5 font-medium">
              Tipo de atención
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Estado
            </th>
            <th scope="col" className="px-3 py-2.5 font-medium">
              Especialidades
            </th>
            <th scope="col" className="px-3 py-2.5 text-center font-medium">
              Usos
            </th>
            {hasActions && (
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Acciones
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {serviceTypes.map((serviceType) => (
            <tr
              key={serviceType.id}
              className="border-b border-border align-middle last:border-b-0"
            >
              <td className="max-w-72 px-4 py-2">
                <span className="block truncate font-medium text-foreground">
                  {serviceType.name}
                </span>
                <span className="block truncate font-mono text-xs text-muted-foreground">
                  {serviceType.code}
                </span>
              </td>
              <td className="px-3 py-2">
                {serviceType.isActive ? (
                  <Badge variant="success">Activo</Badge>
                ) : (
                  <Badge variant="secondary">Inactivo</Badge>
                )}
              </td>
              <td className="max-w-64 px-3 py-2">
                {serviceType.specialties.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {serviceType.specialties.map((specialty) => (
                      <Badge
                        key={specialty.id}
                        variant="outline"
                        className="whitespace-nowrap"
                        title={specialty.code}
                      >
                        {specialty.name}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </td>
              <td className="px-3 py-2 text-center">
                <span
                  className={
                    serviceType.usageCount === 0
                      ? "tabular-nums text-muted-foreground"
                      : "tabular-nums font-medium text-foreground"
                  }
                  title={
                    serviceType.usageCount === 0
                      ? "Sin atenciones asociadas"
                      : "Atenciones que usan este tipo"
                  }
                >
                  {serviceType.usageCount === 0 ? "—" : serviceType.usageCount}
                </span>
              </td>
              {hasActions && (
                <td className="px-3 py-2">
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    {canUpdate && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onEdit(serviceType)}
                        aria-label={`Editar tipo de atención ${serviceType.name}`}
                      >
                        <Edit2 className="h-3 w-3" />
                        Editar
                      </Button>
                    )}
                    {canLink && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onLink(serviceType)}
                        aria-label={`Vincular especialidades a ${serviceType.name}`}
                      >
                        <Tags className="h-3.5 w-3.5" />
                        Especialidades
                      </Button>
                    )}
                    {canUpdate && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={togglingId === serviceType.id}
                        onClick={() => onToggleActive(serviceType)}
                        aria-label={
                          serviceType.isActive
                            ? `Desactivar ${serviceType.name}`
                            : `Activar ${serviceType.name}`
                        }
                      >
                        <Power className="h-3.5 w-3.5" />
                        {serviceType.isActive ? "Desactivar" : "Activar"}
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onDelete(serviceType)}
                        aria-label={`Eliminar tipo de atención ${serviceType.name}`}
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
