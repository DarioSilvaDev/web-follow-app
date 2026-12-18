"use client";

/**
 * Diálogo para reemplazar el set de especialidades vinculadas a un tipo de
 * atención (PUT /admin/service-types/:id/specialties).
 *
 * Presentacional puro: mantiene la selección local y la entrega por
 * `onSubmit(specialtyIds)`. Un array vacío desvincula todas. El estado se
 * re-inicializa por tipo vía `key` interno (no hay sync en efectos).
 */
import { useState } from "react";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { AdminServiceTypeItem, AdminSpecialtyItem } from "@/types/admin";
import { cn } from "@/lib/utils";

export interface ServiceTypeSpecialtiesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serviceType: AdminServiceTypeItem | null;
  /** Catálogo completo de especialidades disponibles. */
  specialties: AdminSpecialtyItem[];
  isLoadingSpecialties?: boolean;
  onSubmit: (specialtyIds: string[]) => void;
  isPending?: boolean;
  error?: string | null;
}

export function ServiceTypeSpecialtiesDialog(
  props: ServiceTypeSpecialtiesDialogProps,
) {
  if (!props.serviceType) return null;
  // Re-monta el contenido (y su estado local) al cambiar de tipo.
  return (
    <ServiceTypeSpecialtiesDialogContent
      key={props.serviceType.id}
      {...props}
      serviceType={props.serviceType}
    />
  );
}

function ServiceTypeSpecialtiesDialogContent({
  open,
  onOpenChange,
  serviceType,
  specialties,
  isLoadingSpecialties = false,
  onSubmit,
  isPending = false,
  error = null,
}: ServiceTypeSpecialtiesDialogProps & { serviceType: AdminServiceTypeItem }) {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    serviceType.specialties.map((specialty) => specialty.id),
  );

  const selectedSet = new Set(selectedIds);
  const term = search.trim().toLowerCase();
  const filtered = term
    ? specialties.filter(
        (specialty) =>
          specialty.name.toLowerCase().includes(term) ||
          specialty.code.toLowerCase().includes(term),
      )
    : specialties;

  const toggle = (specialtyId: string) => {
    setSelectedIds((previous) =>
      previous.includes(specialtyId)
        ? previous.filter((id) => id !== specialtyId)
        : [...previous, specialtyId],
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogTitle>Especialidades de {serviceType.name}</DialogTitle>
        <DialogDescription>
          Elegí las especialidades que cubre este tipo de atención. Se
          reemplaza el set completo: lo que no esté marcado queda desvinculado.
        </DialogDescription>

        {error && (
          <Callout variant="destructive" role="alert" className="mt-3">
            {error}
          </Callout>
        )}

        <div className="mt-4 flex flex-col gap-3">
          <div className="relative">
            <Search
              className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre o código…"
              className="pl-8"
              aria-label="Buscar especialidades"
              disabled={isPending}
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {selectedIds.length}{" "}
              {selectedIds.length === 1
                ? "especialidad seleccionada"
                : "especialidades seleccionadas"}{" "}
              de {specialties.length}
            </p>
            {selectedIds.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setSelectedIds([])}
                disabled={isPending}
              >
                Limpiar selección
              </Button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto rounded-xl border bg-background">
            {isLoadingSpecialties ? (
              <div className="space-y-2 p-3" aria-label="Cargando especialidades">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-9 animate-pulse rounded-lg bg-muted/50"
                  />
                ))}
              </div>
            ) : specialties.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                No hay especialidades cargadas. Creá una primero en la sección
                Especialidades.
              </p>
            ) : filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Ninguna especialidad coincide con la búsqueda.
              </p>
            ) : (
              <ul className="divide-y divide-border/60">
                {filtered.map((specialty) => {
                  const checked = selectedSet.has(specialty.id);
                  return (
                    <li key={specialty.id}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-sm transition-colors hover:bg-muted/40",
                          checked && "bg-primary/5",
                          isPending && "cursor-not-allowed opacity-60",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggle(specialty.id)}
                          disabled={isPending}
                          className="h-4 w-4 shrink-0 rounded border-input accent-primary"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {specialty.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">
                          {specialty.code}
                        </span>
                        {checked && (
                          <Check
                            className="h-3.5 w-3.5 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="mt-2 flex justify-end gap-2">
            <DialogClose
              render={<Button variant="outline" disabled={isPending} />}
            >
              Cancelar
            </DialogClose>
            <Button
              type="button"
              onClick={() => onSubmit(selectedIds)}
              disabled={isPending}
            >
              {isPending ? "Guardando…" : "Guardar vínculos"}
            </Button>
          </div>
        </div>
      </DialogPopup>
    </Dialog>
  );
}
