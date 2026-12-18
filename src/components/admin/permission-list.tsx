"use client";

import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { SectionHeader } from "@/components/ui/section-header";
import { PermissionRow } from "./permission-row";
import type { Permission } from "@/types/permission";

export type PermissionModuleFilter = string;

const ALL_MODULES = "all";

export interface PermissionListProps {
  /** Permisos (ya filtrados por el consumidor o todos). */
  permissions: Permission[];
  /** Listado en carga. */
  isLoading?: boolean;
  /** Edición/eliminación por id (contrato). */
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  /** Módulos disponibles para el filtro (task). */
  modules?: string[];
  /** Módulo seleccionado en el filtro ("all" = ninguno). */
  selectedModule?: PermissionModuleFilter;
  onModuleChange?: (module: PermissionModuleFilter) => void;
  /** Búsqueda instantánea por `permission.code`. */
  searchTerm?: string;
  onSearchChange?: (term: string) => void;
  searchPlaceholder?: string;
  /** Alta de permiso (task). */
  onCreate?: () => void;
  /** Banners inline. */
  error?: string | null;
  success?: string | null;
  createLabel?: string;
  moduleLabel?: string;
}

function moduleLabelValue(module: string | null): string {
  if (!module || module === ALL_MODULES) return "Todos los módulos";
  return module;
}

export function PermissionList({
  permissions = [],
  isLoading = false,
  onEdit,
  onDelete,
  modules = [],
  selectedModule = ALL_MODULES,
  onModuleChange,
  searchTerm = "",
  onSearchChange,
  searchPlaceholder = "Buscar por código...",
  onCreate,
  error = null,
  success = null,
  createLabel = "Crear permiso",
  moduleLabel = "Módulo",
}: PermissionListProps) {
  const term = searchTerm.trim().toLowerCase();
  const filtered = permissions.filter((p) => {
    const matchesModule =
      selectedModule === ALL_MODULES || !onModuleChange
        ? true
        : p.module === selectedModule;
    const matchesSearch = !term || p.code.toLowerCase().includes(term);
    return matchesModule && matchesSearch;
  });

  if (isLoading) {
    return (
      <div className="flex h-[300px] items-center justify-center text-muted-foreground">
        Cargando permisos…
      </div>
    );
  }

  // Agrupado por módulo, orden de primera aparición.
  const byModule = new Map<string, Permission[]>();
  for (const p of filtered) {
    const group = byModule.get(p.module) ?? [];
    group.push(p);
    byModule.set(p.module, group);
  }

  const displayLabel = moduleLabelValue(
    selectedModule === ALL_MODULES ? null : selectedModule,
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div className="flex flex-col gap-1.5 w-full sm:w-auto">
          <Label
            htmlFor="permission-module-filter"
            className="text-muted-foreground"
          >
            {moduleLabel}
          </Label>
          <div className="flex items-center gap-2">
            <Select
              id="permission-module-filter"
              value={selectedModule}
              onChange={(event) =>
                onModuleChange?.(
                  event.target.value as PermissionModuleFilter,
                )
              }
              className="w-full sm:w-[220px]"
              disabled={!onModuleChange}
            >
              <option value={ALL_MODULES}>Todos los módulos</option>
              {modules.map((module) => (
                <option key={module} value={module}>
                  {module}
                </option>
              ))}
            </Select>
            {onModuleChange && selectedModule !== ALL_MODULES && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onModuleChange(ALL_MODULES)}
                aria-label="Limpiar filtro de módulo"
                className="shrink-0 gap-1"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar
              </Button>
            )}
          </div>
        </div>

        {onSearchChange && (
          <div className="flex w-full flex-col gap-1.5 sm:max-w-xs">
            <Label
              htmlFor="permission-code-search"
              className="text-muted-foreground"
            >
              Buscar
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="permission-code-search"
                type="search"
                value={searchTerm}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder={searchPlaceholder}
                autoComplete="off"
                className="pl-9"
              />
            </div>
          </div>
        )}

        {onCreate && (
          <Button onClick={onCreate} className="shrink-0">
            {createLabel}
          </Button>
        )}
      </div>

      {error && (
        <Callout variant="destructive" role="alert" className="mt-0">
          {error}
        </Callout>
      )}

      {success && (
        <Callout variant="success" role="status" className="mt-0">
          {success}
        </Callout>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title={
            term
              ? "No hay permisos que coincidan"
              : "No hay permisos registrados"
          }
          description={
            term
              ? `Ningún permiso coincide con “${searchTerm.trim()}”.`
              : selectedModule === ALL_MODULES
                ? "Aún no hay permisos de plataforma creados."
                : `No hay permisos en el módulo “${displayLabel}”.`
          }
          action={
            term && onSearchChange ? (
              <Button variant="outline" onClick={() => onSearchChange("")}>
                Limpiar búsqueda
              </Button>
            ) : onCreate ? (
              <Button onClick={onCreate}>{createLabel}</Button>
            ) : null
          }
        />
      ) : (
        <div className="divide-y divide-muted/30 rounded-lg border">
          {Array.from(byModule.entries()).map(([module, group]) => (
            <section key={module} className="p-4">
              <SectionHeader
                title={module}
                count={group.length}
                description="Permisos de plataforma"
              />
              <div className="mt-2 space-y-1">
                {group.map((permission) => (
                  <PermissionRow
                    key={permission.id}
                    permission={permission}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    isPending={false}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
