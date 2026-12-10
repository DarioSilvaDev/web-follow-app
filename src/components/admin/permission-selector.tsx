"use client";

import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Permission } from "@/types/permission";
import { cn } from "@/lib/utils";

const ALL_MODULES = "all";

export interface PermissionSelectorProps {
  /** Códigos de permiso seleccionados (contrato). */
  value: string[];
  onChange: (codes: string[]) => void;
  /** Filtro inicial por módulo (contrato). */
  module?: string;
  disabled?: boolean;
  /** Permisos disponibles del catálogo, agrupados por módulo (task). */
  permissions?: Permission[];
  /** Catálogo en carga: muestra esqueletos en lugar del estado vacío. */
  isLoading?: boolean;
  /** Etiqueta de ayuda (task). */
  helper?: string;
}

interface PermissionGroup {
  module: string;
  permissions: Permission[];
}

const byModule = (a: PermissionGroup, b: PermissionGroup) => {
  // El módulo `admin` va al final: es informativo para el superadmin y no se
  // puede asignar a roles de taller/concesionaria.
  if (a.module === "admin") return 1;
  if (b.module === "admin") return -1;
  return a.module.localeCompare(b.module);
};

function groupByModule(permissions: Permission[]): PermissionGroup[] {
  const map = new Map<string, Permission[]>();
  for (const permission of permissions) {
    const group = map.get(permission.module) ?? [];
    group.push(permission);
    map.set(permission.module, group);
  }
  return Array.from(map, ([module, items]) => ({
    module,
    permissions: items.sort((a, b) => a.code.localeCompare(b.code)),
  })).sort(byModule);
}

export function PermissionSelector({
  value,
  onChange,
  module: moduleFilter,
  disabled = false,
  permissions = [],
  isLoading = false,
  helper,
}: PermissionSelectorProps) {
  const [search, setSearch] = useState("");
  const [activeModule, setActiveModule] = useState<string>(
    moduleFilter ?? ALL_MODULES,
  );

  const selectedSet = useMemo(() => new Set(value), [value]);
  const modules = useMemo(
    () => groupByModule(permissions).map((group) => group.module),
    [permissions],
  );

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    const visible = permissions.filter((permission) => {
      if (activeModule !== ALL_MODULES && permission.module !== activeModule) {
        return false;
      }
      if (!term) return true;
      return (
        permission.code.toLowerCase().includes(term) ||
        (permission.description ?? "").toLowerCase().includes(term)
      );
    });
    return groupByModule(visible);
  }, [permissions, activeModule, search]);

  const visibleCount = useMemo(
    () => groups.reduce((total, group) => total + group.permissions.length, 0),
    [groups],
  );

  const selectedPermissions = useMemo(
    () => permissions.filter((permission) => selectedSet.has(permission.code)),
    [permissions, selectedSet],
  );

  const toggle = (code: string) => {
    const next = new Set(value);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    onChange(Array.from(next));
  };

  const toggleGroup = (group: PermissionGroup) => {
    const next = new Set(value);
    const assignable = group.permissions.filter(
      (permission) => permission.module !== "admin",
    );
    const everySelected = assignable.every((permission) =>
      next.has(permission.code),
    );
    for (const permission of assignable) {
      if (everySelected) next.delete(permission.code);
      else next.add(permission.code);
    }
    onChange(Array.from(next));
  };

  const clearSelection = () => onChange([]);

  return (
    <div className="flex flex-col gap-3">
      {helper && (
        <p className="text-[length:var(--type-meta)] text-muted-foreground">
          {helper}
        </p>
      )}

      {/* Barra de herramientas: contador, búsqueda y filtro por módulo */}
      <div className="flex flex-col gap-2.5 rounded-xl border bg-muted/20 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-foreground">
            {selectedPermissions.length}{" "}
            {selectedPermissions.length === 1 ? "permiso seleccionado" : "permisos seleccionados"}
            <span className="font-normal text-muted-foreground">
              {" "}
              de {permissions.length}
            </span>
          </p>
          {selectedPermissions.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={clearSelection}
              disabled={disabled}
            >
              Limpiar selección
            </Button>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por código o descripción…"
              className="pl-8"
              autoComplete="off"
              aria-label="Buscar permisos"
              disabled={disabled}
            />
          </div>
          <div className="sm:w-48 sm:shrink-0">
            <Select
              value={activeModule}
              onChange={(event) => setActiveModule(event.target.value)}
              aria-label="Filtrar permisos por módulo"
              disabled={disabled}
            >
              <option value={ALL_MODULES}>Todos los módulos</option>
              {modules.map((module) => (
                <option key={module} value={module}>
                  {module}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Permisos ya elegidos (revisión rápida, con quita individual) */}
      {selectedPermissions.length > 0 && (
        <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-dashed bg-background/40 p-2">
          {selectedPermissions.map((permission) => (
            <button
              key={permission.code}
              type="button"
              onClick={() => toggle(permission.code)}
              disabled={disabled}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[0.7rem] leading-5 text-foreground transition-colors hover:bg-primary/20 disabled:pointer-events-none disabled:opacity-50"
              aria-label={`Quitar permiso ${permission.code}`}
            >
              <Check className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">{permission.code}</span>
              <X className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {/* Catálogo agrupado por módulo */}
      <div className="max-h-96 overflow-y-auto rounded-xl border bg-background">
        {isLoading ? (
          <div className="space-y-2 p-3" aria-label="Cargando permisos">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-9 animate-pulse rounded-lg bg-muted/50"
              />
            ))}
          </div>
        ) : (
          <>
            {groups.map((group) => {
              const groupSelected = group.permissions.filter((permission) =>
                selectedSet.has(permission.code),
              ).length;
              const assignable = group.permissions.filter(
                (permission) => permission.module !== "admin",
              );
              const everyAssignableSelected =
                assignable.length > 0 &&
                assignable.every((permission) =>
                  selectedSet.has(permission.code),
                );

              return (
                <section
                  key={group.module}
                  className="border-b border-border last:border-b-0"
                  aria-label={`Módulo ${group.module}`}
                >
                  <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-muted/70 px-3 py-2 backdrop-blur">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-mono text-xs font-semibold tracking-wide text-foreground">
                        {group.module}
                      </span>
                      <Badge
                        variant={groupSelected > 0 ? "default" : "outline"}
                        className="shrink-0 px-1.5 py-0 text-[0.65rem] leading-4"
                      >
                        {groupSelected}/{group.permissions.length}
                      </Badge>
                    </div>
                    {assignable.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => toggleGroup(group)}
                        disabled={disabled}
                      >
                        {everyAssignableSelected
                          ? "Quitar todos"
                          : "Seleccionar todos"}
                      </Button>
                    )}
                  </header>

                  <ul className="divide-y divide-border/60">
                    {group.permissions.map((permission) => {
                      const checked = selectedSet.has(permission.code);
                      // El backend rechaza permisos de `admin` en roles de
                      // tenant: se muestran (catálogo completo) pero no se
                      // pueden agregar.
                      const adminLocked =
                        permission.module === "admin" && !checked;
                      const rowDisabled = disabled || adminLocked;

                      return (
                        <li key={permission.code}>
                          <label
                            className={cn(
                              "flex cursor-pointer items-start gap-2.5 px-3 py-2.5 transition-colors hover:bg-muted/40",
                              checked && "bg-primary/5",
                              rowDisabled &&
                                "cursor-not-allowed bg-muted/20 hover:bg-muted/20",
                            )}
                            title={
                              adminLocked
                                ? "Los permisos del módulo admin son exclusivos del superadmin."
                                : undefined
                            }
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(permission.code)}
                              disabled={rowDisabled}
                              className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary disabled:cursor-not-allowed"
                            />
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    "truncate font-mono text-xs font-medium",
                                    checked
                                      ? "text-foreground"
                                      : "text-foreground/90",
                                  )}
                                >
                                  {permission.code}
                                </span>
                                {permission.module === "admin" && (
                                  <Badge
                                    variant="warning"
                                    className="shrink-0 px-1.5 py-0 text-[0.65rem] leading-4"
                                  >
                                    Solo superadmin
                                  </Badge>
                                )}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {permission.description ?? permission.resource}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}

            {visibleCount === 0 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {permissions.length === 0
                  ? "No hay permisos disponibles para asignar."
                  : "Ningún permiso coincide con la búsqueda o el filtro."}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export type { PermissionGroup };
