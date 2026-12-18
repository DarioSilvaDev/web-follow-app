"use client";

/**
 * Editor de permisos de un rol del taller (Fase 2, contexto MIEMBRO).
 *
 * Alcance: SOLO permisos de roles `isSystem` existentes. La identidad del rol
 * (código, nombre, prioridad, tipo) se muestra como texto estático: el backend
 * la rechaza con 403 en roles del sistema y solo acepta `{ permissionCodes }`.
 *
 * Contratos (api-follow-app, módulo workshops):
 * - GET   /workshops/:id/permissions      → catálogo acotado (`workshop.roles.list`).
 * - PATCH /workshops/:id/roles/:roleId    → `{ permissionCodes }` (`workshop.roles.update`).
 *
 * Reglas del backend reflejadas en la UI:
 * - Owner: no puede perder `OWNER_RECOVERY_PERMISSIONS` (409) → chips bloqueados.
 * - Permisos de plataforma `admin.*`: no asignables (400) → se filtran y se avisa.
 * - Códigos desconocidos → 400 (se muestra copy mapeado, nunca el texto crudo).
 *
 * El error NO cierra el diálogo: solo el éxito lo cierra y avisa a la sección.
 */

import { useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Info, Lock, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  WorkshopListError,
  WorkshopListSkeleton,
} from "@/components/workshop/workshop-list-states";
import { useUpdateWorkshopRole } from "@/hooks/workshop/use-workshop-role-mutations";
import { workshopApi } from "@/lib/api";
import { permissionModuleLabel } from "@/lib/permission-labels";
import { workshopAssignablePermissionKeys } from "@/lib/query-keys";
import { OWNER_RECOVERY_PERMISSION_CODES } from "@/lib/workshop-access";
import {
  resolveUpdateWorkshopRoleError,
  resolveWorkshopRolesError,
} from "@/lib/workshop-role-errors";
import { cn } from "@/lib/utils";
import type {
  WorkshopAssignablePermission,
  WorkshopRole,
} from "@/types/workshop";

const OWNER_RECOVERY_HELP_ID = "owner-recovery-help";

/**
 * Módulos que nunca se asignan a roles de taller. Espejo del backend
 * (`WORKSHOP_NON_ASSIGNABLE_PERMISSION_MODULES` en api-follow-app:
 * plataforma `admin` + concesionaria `dealership`).
 */
const WORKSHOP_NON_ASSIGNABLE_MODULES = ["admin", "dealership"] as const;

export interface WorkshopSystemRolePermissionsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workshopId: string;
  role: WorkshopRole;
  /** Se llama tras guardar OK (antes/después de cerrar) con el nombre del rol. */
  onSaved?: (roleName: string) => void;
}

/** Códigos asignados al rol (dedup + orden estable). */
function assignedCodes(role: WorkshopRole): string[] {
  return [
    ...new Set(
      (role.permissions ?? [])
        .map((assignment) => assignment.permission?.code)
        .filter((code): code is string => Boolean(code)),
    ),
  ].sort();
}

function sameCodes(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((code) => set.has(code));
}

interface PermissionGroup {
  module: string;
  permissions: WorkshopAssignablePermission[];
}

function groupByModule(
  permissions: WorkshopAssignablePermission[],
): PermissionGroup[] {
  const map = new Map<string, WorkshopAssignablePermission[]>();
  for (const permission of permissions) {
    const group = map.get(permission.module) ?? [];
    group.push(permission);
    map.set(permission.module, group);
  }
  return Array.from(map, ([module, items]) => ({
    module,
    permissions: [...items].sort((a, b) => a.code.localeCompare(b.code)),
  })).sort((a, b) =>
    permissionModuleLabel(a.module).localeCompare(
      permissionModuleLabel(b.module),
    ),
  );
}

/**
 * Mensaje de los permisos de recuperación del Owner. El candado explica el
 * porqué en hover/focus (desktop) o al tocarlo (mobile); el texto también está
 * siempre disponible para lectores de pantalla vía `OWNER_RECOVERY_HELP_ID`.
 */
function LockedPermissionHint() {
  const [open, setOpen] = useState(false);
  return (
    <span className="group/lock absolute top-1/2 right-2 -translate-y-1/2">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        onBlur={() => setOpen(false)}
        aria-label="¿Por qué está bloqueado este permiso?"
        aria-expanded={open}
        className="rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute top-1/2 right-full z-20 mr-1 w-52 -translate-y-1/2 rounded-md border bg-popover px-2.5 py-1.5 text-xs leading-snug text-popover-foreground shadow-md transition-opacity",
          open
            ? "opacity-100"
            : "opacity-0 group-hover/lock:opacity-100 group-focus-within/lock:opacity-100",
        )}
      >
        No se pueden quitar: sin ellos nadie podría volver a administrar el
        taller.
      </span>
    </span>
  );
}

export function WorkshopSystemRolePermissionsDialog({
  open,
  onOpenChange,
  workshopId,
  role,
  onSaved,
}: WorkshopSystemRolePermissionsDialogProps) {
  const mutation = useUpdateWorkshopRole(workshopId);

  // El padre monta este diálogo por rol abierto: el estado inicial se deriva
  // una sola vez del rol recibido.
  const [selectedCodes, setSelectedCodes] = useState<string[]>(() =>
    assignedCodes(role),
  );
  const [search, setSearch] = useState("");
  // Acordeón: los módulos arrancan colapsados para evitar un scroll
  // interminable; al buscar se expanden solos.
  const [expandedModules, setExpandedModules] = useState<string[]>([]);
  const panelBaseId = useId();

  const permissionsQuery = useQuery({
    queryKey: workshopAssignablePermissionKeys(workshopId).list(),
    queryFn: () => workshopApi.listAssignablePermissions(workshopId),
    // Lazy: el catálogo solo se pide con el diálogo abierto.
    enabled: open,
    retry: false,
  });

  const isOwner = role.isSystem && role.code === "owner";
  const recoveryCodes = useMemo(
    () => new Set<string>(isOwner ? OWNER_RECOVERY_PERMISSION_CODES : []),
    [isOwner],
  );

  // Los permisos de recuperación del Owner SIEMPRE cuentan como seleccionados:
  // el backend rechaza guardar sin ellos (409).
  const selectedSet = useMemo(() => {
    const set = new Set(selectedCodes);
    for (const code of recoveryCodes) set.add(code);
    return set;
  }, [selectedCodes, recoveryCodes]);
  const selectedList = useMemo(
    () => Array.from(selectedSet).sort(),
    [selectedSet],
  );

  const rawCatalog = permissionsQuery.data ?? [];
  // Defensa: el backend ya excluye `admin` y `dealership`
  // (`WORKSHOP_NON_ASSIGNABLE_PERMISSION_MODULES`), pero si alguna vez los
  // incluyera, no son asignables a un rol de taller.
  const nonAssignableModules: readonly string[] =
    WORKSHOP_NON_ASSIGNABLE_MODULES;
  const hasNonAssignablePermissions = rawCatalog.some((permission) =>
    nonAssignableModules.includes(permission.module),
  );
  const catalog = rawCatalog.filter(
    (permission) => !nonAssignableModules.includes(permission.module),
  );

  const term = search.trim().toLowerCase();
  const filtered = term
    ? catalog.filter(
        (permission) =>
          permission.code.toLowerCase().includes(term) ||
          (permission.description ?? "").toLowerCase().includes(term) ||
          permissionModuleLabel(permission.module).toLowerCase().includes(term),
      )
    : catalog;
  const groups = groupByModule(filtered);

  const initialCodes = assignedCodes(role);
  const hasChanges = !sameCodes(initialCodes, selectedList);

  const toggle = (code: string) => {
    if (recoveryCodes.has(code)) return;
    setSelectedCodes((previous) =>
      previous.includes(code)
        ? previous.filter((item) => item !== code)
        : [...previous, code],
    );
  };

  /** Marca/desmarca todo un módulo; nunca toca los permisos bloqueados. */
  const toggleGroup = (codes: readonly string[], select: boolean) => {
    setSelectedCodes((previous) => {
      const next = new Set(previous);
      for (const code of codes) {
        if (recoveryCodes.has(code)) continue;
        if (select) next.add(code);
        else next.delete(code);
      }
      return Array.from(next);
    });
  };

  const toggleExpanded = (module: string) => {
    setExpandedModules((previous) =>
      previous.includes(module)
        ? previous.filter((item) => item !== module)
        : [...previous, module],
    );
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!hasChanges || mutation.isPending) return;
    mutation.mutate(
      { roleId: role.id, permissionCodes: selectedList },
      {
        onSuccess: () => {
          onOpenChange(false);
          onSaved?.(role.name);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-[min(46rem,calc(100vw-2rem))]">
        <DialogTitle>Editar permisos de {role.name}</DialogTitle>
        <DialogDescription>
          Elegí qué puede hacer este rol del taller. Solo se modifican sus
          permisos.
        </DialogDescription>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Identidad: texto estático, no inputs (el backend la rechaza). */}
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
            <dl
              aria-label="Identidad del rol"
              className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1"
            >
              <dt className="text-muted-foreground">Código</dt>
              <dd>
                <code className="font-mono text-xs">{role.code}</code>
              </dd>
              <dt className="text-muted-foreground">Nombre</dt>
              <dd>{role.name}</dd>
              <dt className="text-muted-foreground">Prioridad</dt>
              <dd>{role.priority}</dd>
              <dt className="text-muted-foreground">Tipo</dt>
              <dd>Rol del sistema</dd>
            </dl>
            <p className="rounded-lg border border-dashed p-2 text-xs font-medium">
              {selectedList.length}{" "}
              {selectedList.length === 1
                ? "permiso asignado"
                : "permisos asignados"}
            </p>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            Estos datos son fijos: identifican al rol. Solo podés cambiar sus
            permisos.
          </p>

          {/* Texto para lectores de pantalla: el mensaje visual vive en el
              tooltip del candado (hover en desktop, tap en mobile). */}
          {isOwner && (
            <p id={OWNER_RECOVERY_HELP_ID} className="sr-only">
              No se pueden quitar: sin ellos nadie podría volver a administrar el
              taller.
            </p>
          )}

          {hasNonAssignablePermissions && (
            <Callout variant="info" icon={Info}>
              Los permisos de plataforma y de concesionaria no se pueden asignar
              a roles del taller.
            </Callout>
          )}

          <div className="relative">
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
            />
          </div>

          {/* Selección actual: contador + chips removibles (salvo bloqueados). */}

          {/* Catálogo agrupado por módulo: acordeón sin scroll interno. */}
          <div className="flex flex-col gap-2">
            {permissionsQuery.isLoading && (
              <div className="rounded-lg border p-3">
                <WorkshopListSkeleton label="Cargando permisos…" rows={4} />
              </div>
            )}
            {permissionsQuery.isError && (
              <div className="rounded-lg border p-3">
                <WorkshopListError
                  message={resolveWorkshopRolesError(permissionsQuery.error)}
                  onRetry={() => permissionsQuery.refetch()}
                />
              </div>
            )}
            {permissionsQuery.isSuccess && groups.length === 0 && (
              <p className="rounded-lg border px-3 py-6 text-center text-sm text-muted-foreground">
                {catalog.length === 0
                  ? "No hay permisos disponibles para asignar."
                  : "Ningún permiso coincide con la búsqueda."}
              </p>
            )}
            {groups.map((group) => {
              const moduleLabel = permissionModuleLabel(group.module);
              const groupCodes = group.permissions.map(
                (permission) => permission.code,
              );
              const selectedInGroup = group.permissions.filter((permission) =>
                selectedSet.has(permission.code),
              ).length;
              const allSelected = selectedInGroup === group.permissions.length;
              const someSelected = selectedInGroup > 0;
              // Al buscar, todos los grupos con coincidencias se expanden.
              const expanded =
                Boolean(term) || expandedModules.includes(group.module);
              const panelId = `${panelBaseId}-${group.module}`;
              return (
                <section
                  key={group.module}
                  aria-label={`Módulo ${moduleLabel}`}
                  className="overflow-hidden rounded-lg border"
                >
                  <header className="flex items-center gap-1.5 bg-muted/50 pr-2.5">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(group.module)}
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      className="flex min-h-10 min-w-0 flex-1 items-center gap-2 py-1.5 pl-2 text-left transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
                    >
                      <ChevronRight
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform",
                          expanded && "rotate-90",
                        )}
                        aria-hidden="true"
                      />
                      <span
                        className="truncate text-sm font-medium"
                        title={group.module}
                      >
                        {moduleLabel}
                      </span>
                      <Badge
                        variant="outline"
                        className="shrink-0 px-1.5 py-0 text-[0.65rem] leading-4"
                      >
                        {selectedInGroup}/{group.permissions.length}
                      </Badge>
                    </button>
                    <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        ref={(element) => {
                          if (element) {
                            element.indeterminate =
                              someSelected && !allSelected;
                          }
                        }}
                        onChange={() => toggleGroup(groupCodes, !allSelected)}
                        aria-label={`Seleccionar todos los permisos de ${moduleLabel}`}
                        className="h-4 w-4 rounded border-input accent-primary"
                      />
                      <span
                        aria-hidden="true"
                        className="text-[0.65rem] sm:text-xs"
                      >
                        Seleccionar todo
                      </span>
                    </label>
                  </header>
                  {expanded && (
                    <ul id={panelId} className="divide-y divide-border/60">
                      {group.permissions.map((permission) => {
                        const locked = recoveryCodes.has(permission.code);
                        const checked = selectedSet.has(permission.code);
                        return (
                          <li key={permission.code} className="relative">
                            <label
                              className={cn(
                                "flex items-start gap-2.5 px-3 py-2.5",
                                locked && "pr-10",
                                locked
                                  ? "cursor-not-allowed bg-muted/20"
                                  : "cursor-pointer transition-colors hover:bg-muted/40",
                                checked && !locked && "bg-primary/5",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={locked}
                                onChange={() => toggle(permission.code)}
                                aria-describedby={
                                  locked ? OWNER_RECOVERY_HELP_ID : undefined
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary disabled:cursor-not-allowed"
                              />
                              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <span className="text-sm font-medium leading-snug text-foreground">
                                  {permission.description ??
                                    permission.resource}
                                </span>
                                <span className="truncate font-mono text-[0.7rem] leading-4 text-muted-foreground">
                                  {permission.code}
                                </span>
                              </span>
                            </label>
                            {locked && <LockedPermissionHint />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>

          {mutation.isError && (
            <Callout variant="destructive" role="alert">
              {resolveUpdateWorkshopRoleError(mutation.error)}
            </Callout>
          )}

          <div className="sticky bottom-0 z-10 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t bg-background px-6 py-3">
            {hasChanges && (
              <span
                role="status"
                className="mr-auto text-xs text-muted-foreground"
              >
                Cambios sin guardar
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
              className="min-h-11 flex-1 sm:flex-none"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!hasChanges || mutation.isPending}
              className="min-h-11 flex-1 sm:flex-none"
            >
              {mutation.isPending ? "Guardando…" : "Guardar permisos"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
