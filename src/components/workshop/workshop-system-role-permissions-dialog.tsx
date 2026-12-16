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

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, Lock, Search, X } from "lucide-react";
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
  })).sort((a, b) => a.module.localeCompare(b.module));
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
          (permission.description ?? "").toLowerCase().includes(term),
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
          <dl
            aria-label="Identidad del rol"
            className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg border bg-muted/30 p-3 text-sm"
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
          <p className="-mt-2 text-xs text-muted-foreground">
            Estos datos son fijos: identifican al rol. Solo podés cambiar sus
            permisos.
          </p>

          {isOwner && (
            <Callout variant="warning" icon={Lock}>
              <p className="font-medium">Permisos de recuperación del Dueño</p>
              <p
                id={OWNER_RECOVERY_HELP_ID}
                className="mt-1 font-normal"
              >
                No se pueden quitar: sin ellos nadie podría volver a administrar
                el taller.
              </p>
              <ul
                aria-label="Permisos de recuperación bloqueados"
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {OWNER_RECOVERY_PERMISSION_CODES.map((code) => (
                  <li key={code}>
                    <span
                      aria-describedby={OWNER_RECOVERY_HELP_ID}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted px-2 py-0.5 font-mono text-[0.7rem] leading-5 text-muted-foreground"
                    >
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                      {code}
                    </span>
                  </li>
                ))}
              </ul>
            </Callout>
          )}

          {hasNonAssignablePermissions && (
            <Callout variant="info" icon={Info}>
              Los permisos de plataforma y de concesionaria no se pueden
              asignar a roles del taller.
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
          <div className="flex flex-col gap-2 rounded-lg border border-dashed p-2">
            <p className="text-xs font-medium">
              {selectedList.length}{" "}
              {selectedList.length === 1
                ? "permiso seleccionado"
                : "permisos seleccionados"}
            </p>
            {selectedList.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedList.map((code) =>
                  recoveryCodes.has(code) ? (
                    <span
                      key={code}
                      aria-describedby={OWNER_RECOVERY_HELP_ID}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border bg-muted px-2 py-0.5 font-mono text-[0.7rem] leading-5 text-muted-foreground"
                    >
                      <Lock
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{code}</span>
                    </span>
                  ) : (
                    <button
                      key={code}
                      type="button"
                      onClick={() => toggle(code)}
                      aria-label={`Quitar permiso ${code}`}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[0.7rem] leading-5 text-foreground transition-colors hover:bg-primary/20"
                    >
                      <span className="truncate">{code}</span>
                      <X
                        className="h-3 w-3 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </button>
                  ),
                )}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ningún permiso seleccionado.
              </p>
            )}
          </div>

          {/* Catálogo agrupado por módulo */}
          <div className="max-h-80 overflow-y-auto rounded-lg border">
            {permissionsQuery.isLoading && (
              <div className="p-3">
                <WorkshopListSkeleton
                  label="Cargando permisos…"
                  rows={4}
                />
              </div>
            )}
            {permissionsQuery.isError && (
              <div className="p-3">
                <WorkshopListError
                  message={resolveWorkshopRolesError(permissionsQuery.error)}
                  onRetry={() => permissionsQuery.refetch()}
                />
              </div>
            )}
            {permissionsQuery.isSuccess && groups.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {catalog.length === 0
                  ? "No hay permisos disponibles para asignar."
                  : "Ningún permiso coincide con la búsqueda."}
              </p>
            )}
            {groups.map((group) => {
              const selectedInGroup = group.permissions.filter((permission) =>
                selectedSet.has(permission.code),
              ).length;
              return (
                <section
                  key={group.module}
                  aria-label={`Módulo ${group.module}`}
                  className="border-b last:border-b-0"
                >
                  <header className="flex items-center justify-between gap-2 border-b bg-muted/50 px-3 py-2">
                    <span className="font-mono text-xs font-semibold tracking-wide">
                      {group.module}
                    </span>
                    <Badge
                      variant="outline"
                      className="px-1.5 py-0 text-[0.65rem] leading-4"
                    >
                      {selectedInGroup}/{group.permissions.length}
                    </Badge>
                  </header>
                  <ul className="divide-y divide-border/60">
                    {group.permissions.map((permission) => {
                      const locked = recoveryCodes.has(permission.code);
                      const checked = selectedSet.has(permission.code);
                      return (
                        <li key={permission.code}>
                          <label
                            className={cn(
                              "flex items-start gap-2.5 px-3 py-2.5",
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
                              <span className="truncate font-mono text-xs font-medium">
                                {permission.code}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {permission.description ?? permission.resource}
                              </span>
                            </span>
                            {locked && (
                              <Lock
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                aria-hidden="true"
                              />
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>

          {mutation.isError && (
            <Callout variant="destructive" role="alert">
              {resolveUpdateWorkshopRoleError(mutation.error)}
            </Callout>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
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
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={!hasChanges || mutation.isPending}>
              {mutation.isPending ? "Guardando…" : "Guardar permisos"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
