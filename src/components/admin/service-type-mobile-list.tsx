"use client";

/**
 * Filas compactas MOBILE (< md) del catálogo de tipos de atención (admin).
 *
 * El catálogo tiene ~200 tipos y crece: se usan filas de 2-3 líneas en lugar
 * de tarjetas altas.
 *
 * Anatomía de fila (py-3 px-4, borde inferior):
 * 1. Punto de estado (verde activo / gris inactivo + texto sr-only),
 *    título completo y trigger "⋯" a la derecha.
 * 2. Especialidades resumidas (máx. 2 nombres + "+N").
 * 3. Meta discreta: "{N usos · slug}" o "Sin usos · slug".
 *
 * La búsqueda/pills/FAB viven en las piezas compartidas
 * (`service-type-filters.tsx` y la página): acá solo se renderiza la lista
 * YA filtrada.
 *
 * Accesibilidad: la fila es un <button> y el trigger "⋯" es un HERMANO
 * absoluto (nunca button dentro de button). El "⋯" abre un Bottom Sheet con
 * las acciones secundarias; tocar la fila abre la edición (si canUpdate).
 */
import { useState } from "react";
import {
  MoreHorizontal,
  Power,
  Tags,
  Trash2,
} from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AdminServiceTypeItem } from "@/types/admin";

export interface ServiceTypeMobileListProps {
  serviceTypes: AdminServiceTypeItem[];
  canUpdate: boolean;
  canDelete: boolean;
  canLink: boolean;
  onEdit: (serviceType: AdminServiceTypeItem) => void;
  onDelete: (serviceType: AdminServiceTypeItem) => void;
  onLink: (serviceType: AdminServiceTypeItem) => void;
  onToggleActive: (serviceType: AdminServiceTypeItem) => void;
  /** Id del tipo con el toggle de estado en vuelo. */
  togglingId?: string | null;
}

function SheetAction({
  onClick,
  disabled = false,
  destructive = false,
  icon: Icon,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  destructive?: boolean;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
        destructive
          ? "text-destructive hover:bg-destructive/10"
          : "text-foreground hover:bg-muted",
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
      {children}
    </button>
  );
}

/** Resumen de especialidades: máx. 2 nombres + "+N". */
function specialtySummary(serviceType: AdminServiceTypeItem): string {
  const names = serviceType.specialties.map((specialty) => specialty.name);
  if (names.length === 0) return "Sin especialidades";
  if (names.length <= 2) return names.join(" · ");
  return `${names.slice(0, 2).join(" · ")} +${names.length - 2}`;
}

export function ServiceTypeMobileList({
  serviceTypes,
  canUpdate,
  canDelete,
  canLink,
  onEdit,
  onDelete,
  onLink,
  onToggleActive,
  togglingId = null,
}: ServiceTypeMobileListProps) {
  const [actionsItem, setActionsItem] =
    useState<AdminServiceTypeItem | null>(null);

  const runAction = (action: () => void) => {
    setActionsItem(null);
    action();
  };

  const inUse = (actionsItem?.usageCount ?? 0) > 0;

  return (
    <>
      <ul
        aria-label="Tipos de atención"
        className="flex flex-col md:hidden"
      >
        {serviceTypes.map((serviceType) => (
          <li key={serviceType.id} className="relative border-b border-border">
            <button
              type="button"
              onClick={() => onEdit(serviceType)}
              disabled={!canUpdate}
              className="flex w-full flex-col gap-0.5 px-4 py-3 pr-12 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    serviceType.isActive
                      ? "bg-success"
                      : "bg-muted-foreground/50",
                  )}
                />
                <span className="sr-only">
                  {serviceType.isActive ? "Activo" : "Inactivo"}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {serviceType.name}
                </span>
              </span>
              <span className="truncate pl-4 text-xs text-muted-foreground">
                {specialtySummary(serviceType)}
              </span>
              <span className="pl-4 text-xs text-muted-foreground">
                {serviceType.usageCount === 0
                  ? "Sin usos"
                  : `${serviceType.usageCount} usos`}{" "}
                · {serviceType.code}
              </span>
            </button>

            {(canLink || canUpdate || canDelete) && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Más acciones para ${serviceType.name}`}
                onClick={() => setActionsItem(serviceType)}
                className="absolute right-2 top-2 text-muted-foreground"
              >
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            )}
          </li>
        ))}
      </ul>

      {/* ── Bottom Sheet: acciones secundarias ─────────────────────────── */}
      <BottomSheet
        open={actionsItem !== null}
        onOpenChange={(next) => {
          if (!next) setActionsItem(null);
        }}
      >
        {actionsItem && (
          <BottomSheetContent
            title={actionsItem.name}
            onClose={() => setActionsItem(null)}
          >
            <div className="flex flex-col gap-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)_+_1rem)]">
              {canLink && (
                <SheetAction
                  icon={Tags}
                  onClick={() => runAction(() => onLink(actionsItem))}
                >
                  Gestionar especialidades
                </SheetAction>
              )}
              {canUpdate && (
                <SheetAction
                  icon={Power}
                  disabled={togglingId === actionsItem.id}
                  onClick={() => runAction(() => onToggleActive(actionsItem))}
                >
                  {actionsItem.isActive ? "Desactivar" : "Activar"}
                </SheetAction>
              )}
              {canDelete && (
                <>
                  <div className="my-2 h-px bg-border" role="separator" />
                  <SheetAction
                    icon={Trash2}
                    destructive
                    disabled={inUse}
                    onClick={() => runAction(() => onDelete(actionsItem))}
                  >
                    Eliminar
                  </SheetAction>
                  {inUse && (
                    <p className="px-2 pb-1 text-xs text-muted-foreground">
                      En uso por {actionsItem.usageCount} atención(es).
                      Desactivalo para no comprometer referencias históricas.
                    </p>
                  )}
                </>
              )}
            </div>
          </BottomSheetContent>
        )}
      </BottomSheet>
    </>
  );
}
