"use client";

/**
 * Piezas compartidas de los listados admin de entidades (talleres /
 * concesionarias): filtro de estado, estados de carga/error/vacío, acordeón de
 * filas y grilla de detalle.
 *
 * Son presentacionales: no consultan la API ni conocen el dominio. Cada página
 * aporta sus datos, copy y el contenido de la fila expandida.
 */

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export interface AdminDirectoryStatusFilterProps {
  /** id del <select> (único por página). */
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Etiqueta de la opción "todos" (Todos / Todas). */
  allLabel: string;
  /** Etiqueta de la opción de entidades activas (Activos / Activas). */
  activeLabel: string;
  /** Nota a la derecha del filtro. */
  helper?: string;
}

export function AdminDirectoryStatusFilter({
  id,
  value,
  onChange,
  allLabel,
  activeLabel,
  helper = "Orden: pendientes primero (server-side)",
}: AdminDirectoryStatusFilterProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-col gap-1">
        <label
          htmlFor={id}
          className="text-xs font-medium text-muted-foreground"
        >
          Estado
        </label>
        <Select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-44"
        >
          <option value="all">{allLabel}</option>
          <option value="pending_claim">Pendiente de claim</option>
          <option value="active">{activeLabel}</option>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground">{helper}</p>
    </div>
  );
}

export interface AdminDirectoryStateProps {
  isLoading: boolean;
  isError: boolean;
  /** Mensaje de error ya resuelto (nunca texto crudo del API). */
  errorDescription: string;
  /** Si el listado está vacío, renderiza `empty` en lugar de `children`. */
  isEmpty?: boolean;
  empty?: ReactNode;
  children: ReactNode;
}

/** Estados estándar de un listado admin: carga, error, vacío o contenido. */
export function AdminDirectoryState({
  isLoading,
  isError,
  errorDescription,
  isEmpty = false,
  empty,
  children,
}: AdminDirectoryStateProps) {
  if (isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-xl border bg-muted/50"
          />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            No se pudieron cargar los datos
          </CardTitle>
          <CardDescription>{errorDescription}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (isEmpty && empty) {
    return <>{empty}</>;
  }

  return <>{children}</>;
}

export interface AdminEntityAccordionListProps<TItem> {
  items: TItem[];
  getItemId: (item: TItem) => string;
  expandedId: string | null;
  onExpandedChange: (id: string | null) => void;
  /** Prefijo del id del panel expandido (uno por página). */
  panelIdPrefix: string;
  /** Marca el listado como refrescándose en segundo plano. */
  isFetching?: boolean;
  /** Resumen de la fila (nombre + línea secundaria). */
  renderSummary: (item: TItem) => ReactNode;
  /** Badge de estado de la entidad. */
  renderBadge: (item: TItem) => ReactNode;
  /** Contenido del panel expandido. */
  renderPanel: (item: TItem) => ReactNode;
}

/**
 * Listado acordeón de entidades admin: una sola fila expandida, controlada
 * por el padre (se cierra al cambiar filtro/página).
 */
export function AdminEntityAccordionList<TItem>({
  items,
  getItemId,
  expandedId,
  onExpandedChange,
  panelIdPrefix,
  isFetching = false,
  renderSummary,
  renderBadge,
  renderPanel,
}: AdminEntityAccordionListProps<TItem>) {
  return (
    <ul
      aria-busy={isFetching}
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
    >
      {items.map((item) => {
        const id = getItemId(item);
        const expanded = expandedId === id;
        return (
          <li key={id} className="border-b border-border last:border-b-0">
            <div className="px-2 py-1.5">
              <button
                type="button"
                onClick={() => onExpandedChange(expanded ? null : id)}
                aria-expanded={expanded}
                aria-controls={expanded ? `${panelIdPrefix}-${id}` : undefined}
                className="flex min-h-12 w-full items-center gap-4 rounded-lg px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none"
              >
                <div className="min-w-0 flex-1">{renderSummary(item)}</div>
                <div className="shrink-0">{renderBadge(item)}</div>
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none",
                    expanded && "rotate-180",
                  )}
                />
              </button>
            </div>

            {expanded && (
              <div
                id={`${panelIdPrefix}-${id}`}
                className="border-t border-border bg-muted/30 px-4 py-4"
              >
                {renderPanel(item)}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface AdminDirectoryDetailField {
  label: string;
  value: ReactNode;
  /** Línea secundaria opcional (p. ej. email del dueño). */
  detail?: ReactNode;
}

/** Grilla de datos del panel expandido (mismo layout en ambas entidades). */
export function AdminDirectoryDetailGrid({
  fields,
}: {
  fields: AdminDirectoryDetailField[];
}) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((field) => (
        <div key={field.label} className="flex flex-col gap-1">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {field.label}
          </dt>
          <dd className="text-sm text-foreground">{field.value}</dd>
          {field.detail && (
            <dd className="text-xs text-muted-foreground">{field.detail}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}
