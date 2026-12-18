"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  WorkshopListError,
  WorkshopListSkeleton,
} from "@/components/workshop/workshop-list-states";
import {
  useCreateWorkshopRole,
  useUpdateWorkshopRoleDetails,
} from "@/hooks/workshop/use-workshop-role-mutations";
import { workshopApi } from "@/lib/api";
import { workshopAssignablePermissionKeys } from "@/lib/query-keys";
import {
  resolveCreateWorkshopRoleError,
  resolveUpdateWorkshopRoleError,
  resolveWorkshopRolesError,
} from "@/lib/workshop-role-errors";
import { cn } from "@/lib/utils";
import type {
  WorkshopAssignablePermission,
  WorkshopRole,
} from "@/types/workshop";

const PRIORITY_OPTIONS = [100, 80, 50, 30] as const;

/**
 * Módulos que nunca se asignan a roles de taller. Espejo del backend
 * (`WORKSHOP_NON_ASSIGNABLE_PERMISSION_MODULES`: plataforma `admin` +
 * concesionaria `dealership`).
 */
const WORKSHOP_NON_ASSIGNABLE_MODULES: readonly string[] = [
  "admin",
  "dealership",
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workshopId: string;
  role?: WorkshopRole | null; // null/undefined => create
  onSaved?: (message: string) => void;
}

function assignedCodes(role?: WorkshopRole | null): string[] {
  return [
    ...new Set(
      (role?.permissions ?? [])
        .map((a) => a.permission?.code)
        .filter((c): c is string => Boolean(c)),
    ),
  ].sort();
}

function groupByModule(permissions: WorkshopAssignablePermission[]) {
  const map = new Map<string, WorkshopAssignablePermission[]>();
  for (const p of permissions) {
    if (WORKSHOP_NON_ASSIGNABLE_MODULES.includes(p.module)) continue;
    const group = map.get(p.module) ?? [];
    group.push(p);
    map.set(p.module, group);
  }
  return Array.from(map, ([module, items]) => ({
    module,
    permissions: [...items].sort((a, b) => a.code.localeCompare(b.code)),
  })).sort((a, b) => a.module.localeCompare(b.module));
}

export function WorkshopRoleFormDialog({
  open,
  onOpenChange,
  workshopId,
  role,
  onSaved,
}: Props) {
  const isEdit = Boolean(role);
  const createMutation = useCreateWorkshopRole(workshopId);
  const updateMutation = useUpdateWorkshopRoleDetails(workshopId);
  const mutation = isEdit ? updateMutation : createMutation;

  const [code, setCode] = useState(role?.code ?? "");
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [priority, setPriority] = useState<number>(role?.priority ?? 50);
  const [selectedCodes, setSelectedCodes] = useState<string[]>(() =>
    assignedCodes(role),
  );
  const [search, setSearch] = useState("");

  const permissionsQuery = useQuery({
    queryKey: workshopAssignablePermissionKeys(workshopId).list(),
    queryFn: () => workshopApi.listAssignablePermissions(workshopId),
    enabled: open,
    retry: false,
  });

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);
  const catalog = (permissionsQuery.data ?? []).filter(
    (p) => !WORKSHOP_NON_ASSIGNABLE_MODULES.includes(p.module),
  );
  const term = search.trim().toLowerCase();
  const filtered = term
    ? catalog.filter(
        (p) =>
          p.code.toLowerCase().includes(term) ||
          (p.description ?? "").toLowerCase().includes(term),
      )
    : catalog;
  const groups = groupByModule(filtered);

  const toggle = (permissionCode: string) => {
    setSelectedCodes((prev) =>
      prev.includes(permissionCode)
        ? prev.filter((c) => c !== permissionCode)
        : [...prev, permissionCode],
    );
  };

  const canSubmit =
    name.trim().length > 0 &&
    (isEdit || code.trim().length > 0) &&
    !mutation.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    const permissionCodes = Array.from(new Set(selectedCodes)).sort();

    if (isEdit && role) {
      updateMutation.mutate(
        {
          roleId: role.id,
          input: {
            name: name.trim(),
            description: description.trim() || undefined,
            priority,
            permissionCodes,
          },
        },
        {
          onSuccess: () => {
            onOpenChange(false);
            onSaved?.(`Rol "${name.trim()}" actualizado.`);
          },
        },
      );
      return;
    }

    createMutation.mutate(
      {
        code: code.trim(),
        name: name.trim(),
        description: description.trim() || undefined,
        priority,
        permissionCodes,
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          onSaved?.(`Rol "${name.trim()}" creado.`);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-[min(46rem,calc(100vw-2rem))]">
        <DialogTitle>
          {isEdit ? `Editar rol ${role?.name ?? ""}` : "Crear rol"}
        </DialogTitle>
        <DialogDescription>
          {isEdit
            ? "Actualizá los datos y permisos de este rol personalizado."
            : "Creá un rol personalizado para tu taller y elegí sus permisos."}
        </DialogDescription>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-code">Código</Label>
              {isEdit ? (
                <p
                  id="role-code"
                  className="rounded-md border bg-muted/30 px-3 py-2 font-mono text-sm"
                >
                  {role?.code}
                </p>
              ) : (
                <Input
                  id="role-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ej: supervisor"
                  autoComplete="off"
                  required
                />
              )}
              {isEdit && (
                <p className="text-xs text-muted-foreground">
                  El código no se puede cambiar.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-name">Nombre</Label>
              <Input
                id="role-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Supervisor"
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-priority">Prioridad</Label>
              <select
                id="role-priority"
                className="h-10 rounded-md border bg-background px-3 text-sm"
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
              >
                {PRIORITY_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-description">Descripción (opcional)</Label>
              <Textarea
                id="role-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
              />
            </div>
          </div>

          <div className="relative">
            <Search
              className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar permisos por código o descripción…"
              className="pl-8"
              aria-label="Buscar permisos"
            />
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-dashed p-2">
            <p className="text-xs font-medium">
              {selectedCodes.length}{" "}
              {selectedCodes.length === 1
                ? "permiso seleccionado"
                : "permisos seleccionados"}
            </p>
            {selectedCodes.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedCodes.map((permissionCode) => (
                  <button
                    key={permissionCode}
                    type="button"
                    onClick={() => toggle(permissionCode)}
                    aria-label={`Quitar permiso ${permissionCode}`}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[0.7rem] leading-5"
                  >
                    <span className="truncate">{permissionCode}</span>
                    <X
                      className="h-3 w-3 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ningún permiso seleccionado.
              </p>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto rounded-lg border">
            {permissionsQuery.isLoading && (
              <div className="p-3">
                <WorkshopListSkeleton label="Cargando permisos…" rows={4} />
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
                Ningún permiso coincide con la búsqueda.
              </p>
            )}
            {groups.map((group) => {
              const selectedInGroup = group.permissions.filter((p) =>
                selectedSet.has(p.code),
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
                      const checked = selectedSet.has(permission.code);
                      return (
                        <li key={permission.code}>
                          <label
                            className={cn(
                              "flex cursor-pointer items-start gap-2.5 px-3 py-2.5 hover:bg-muted/40",
                              checked && "bg-primary/5",
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(permission.code)}
                              className="mt-0.5 h-4 w-4 shrink-0 rounded border-input accent-primary"
                            />
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="truncate font-mono text-xs font-medium">
                                {permission.code}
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
          </div>

          {mutation.isError && (
            <Callout variant="destructive" role="alert">
              {isEdit
                ? resolveUpdateWorkshopRoleError(mutation.error)
                : resolveCreateWorkshopRoleError(mutation.error)}
            </Callout>
          )}

          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              {mutation.isPending
                ? "Guardando…"
                : isEdit
                  ? "Guardar cambios"
                  : "Crear rol"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
