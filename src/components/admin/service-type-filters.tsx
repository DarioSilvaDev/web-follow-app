"use client";

/**
 * Barra de filtros COMPARTIDA (mobile + desktop) del catálogo de tipos de
 * atención (admin).
 *
 * - Header sticky debajo del header del shell (mismo offset que mobile:
 *   `--impersonation-offset + 3.5rem`), z-20, blur y borde.
 * - Búsqueda instantánea por nombre, código o especialidad.
 * - Pills: Todos / Activos / Inactivos (con conteos de la lista completa) y
 *   filtro por especialidad.
 * - Bottom Sheet de especialidades derivadas de los propios serviceTypes,
 *   con opción "Todas", búsqueda si la lista es larga y check del activo.
 *
 * Presentacional: todo el estado vive en `useServiceTypeFilters` (una sola
 * fuente para las dos vistas). No hay inputs duplicados: la barra se monta
 * una única vez.
 */
import { useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ServiceTypeFiltersState } from "@/hooks/use-service-type-filters";

export interface ServiceTypeFiltersProps {
  filters: ServiceTypeFiltersState;
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function ServiceTypeFilters({ filters }: ServiceTypeFiltersProps) {
  const {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    specialtyFilter,
    setSpecialtyFilter,
    selectedSpecialty,
    specialties,
    counts,
  } = filters;

  const [specialtySheetOpen, setSpecialtySheetOpen] = useState(false);
  const [specialtySearch, setSpecialtySearch] = useState("");

  const specialtyTerm = specialtySearch.trim().toLowerCase();
  const filteredSpecialties = specialtyTerm
    ? specialties.filter(
        (specialty) =>
          specialty.name.toLowerCase().includes(specialtyTerm) ||
          specialty.code.toLowerCase().includes(specialtyTerm),
      )
    : specialties;

  return (
    <>
      <div className="sticky top-[calc(var(--impersonation-offset,0px)_+_3.5rem)] z-20 -mx-4 border-b border-border bg-background/95 px-4 pb-2 pt-3 backdrop-blur">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre o especialidad..."
            aria-label="Buscar tipos de atención"
            autoComplete="off"
            className="pl-9"
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-2 pb-1">
          <FilterPill
            active={statusFilter === "all"}
            onClick={() => setStatusFilter("all")}
          >
            Todos ({counts.all})
          </FilterPill>
          <FilterPill
            active={statusFilter === "active"}
            onClick={() => setStatusFilter("active")}
          >
            Activos ({counts.active})
          </FilterPill>
          <FilterPill
            active={statusFilter === "inactive"}
            onClick={() => setStatusFilter("inactive")}
          >
            Inactivos ({counts.inactive})
          </FilterPill>
          {selectedSpecialty ? (
            // Pill partida: el cuerpo reabre el selector, la X limpia el filtro.
            // Dos botones hermanos (nunca anidados) dentro de la misma píldora.
            <span className="inline-flex shrink-0 items-center rounded-full border border-primary bg-primary/10 text-xs font-medium text-primary">
              <button
                type="button"
                onClick={() => setSpecialtySheetOpen(true)}
                aria-label={`Cambiar filtro ${selectedSpecialty.name}`}
                className="inline-flex items-center gap-1 rounded-l-full py-1 pl-3 pr-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {selectedSpecialty.name}
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSpecialtyFilter(null)}
                aria-label={`Quitar filtro ${selectedSpecialty.name}`}
                className="inline-flex items-center rounded-r-full py-1 pl-1 pr-2.5 transition-colors hover:text-primary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : (
            <FilterPill
              active={false}
              onClick={() => setSpecialtySheetOpen(true)}
            >
              Especialidad
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </FilterPill>
          )}
        </div>
      </div>

      <BottomSheet
        open={specialtySheetOpen}
        onOpenChange={setSpecialtySheetOpen}
      >
        <BottomSheetContent
          title="Filtrar por especialidad"
          onClose={() => setSpecialtySheetOpen(false)}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            {specialties.length > 8 && (
              <div className="shrink-0 px-4 pb-2">
                <Input
                  type="search"
                  value={specialtySearch}
                  onChange={(event) => setSpecialtySearch(event.target.value)}
                  placeholder="Buscar especialidad..."
                  aria-label="Buscar especialidad"
                  autoComplete="off"
                />
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-[calc(env(safe-area-inset-bottom)_+_1rem)]">
              <button
                type="button"
                onClick={() => {
                  setSpecialtyFilter(null);
                  setSpecialtySheetOpen(false);
                }}
                aria-pressed={specialtyFilter === null}
                className="flex w-full items-center justify-between rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>Todas</span>
                {specialtyFilter === null && (
                  <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                )}
              </button>

              {filteredSpecialties.map((specialty) => (
                <button
                  key={specialty.id}
                  type="button"
                  onClick={() => {
                    setSpecialtyFilter(specialty.id);
                    setSpecialtySheetOpen(false);
                  }}
                  aria-pressed={specialtyFilter === specialty.id}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="min-w-0 truncate">{specialty.name}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {specialty.code}
                    </span>
                    {specialtyFilter === specialty.id && (
                      <Check
                        className="h-4 w-4 text-primary"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                </button>
              ))}

              {specialties.length === 0 && (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  Ningún tipo de atención tiene especialidades vinculadas.
                </p>
              )}
              {specialties.length > 0 && filteredSpecialties.length === 0 && (
                <p className="px-2 py-6 text-center text-sm text-muted-foreground">
                  Ninguna especialidad coincide con la búsqueda.
                </p>
              )}
            </div>
          </div>
        </BottomSheetContent>
      </BottomSheet>
    </>
  );
}
