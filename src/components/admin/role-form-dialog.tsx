"use client";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  ROLE_PRIORITY_VALUES,
  type RolePriority,
  type TenantRole,
  type TenantRoleEntity,
} from "@/types/permission";
import type { FormMode } from "./uxui-contracts";
import type { Permission } from "@/types/permission";
import { PermissionSelector } from "./permission-selector";

const DEFAULT_TRIGGER_LABEL: Record<FormMode, string> = {
  create: "Crear rol",
  edit: "Editar rol",
};

export interface RoleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: FormMode;
  /** Tipo de entidad (taller | concesionaria). */
  entityType: TenantRoleEntity;
  /** Datos precargados en modo edición. */
  role?: TenantRole | null;
  /**
   * D-8: rol del sistema de taller. La identidad (código, nombre, descripción,
   * prioridad, isSystem, workshopId) queda de solo lectura y quien consuma
   * `onSubmit` debe enviar únicamente `permissionCodes` en el PATCH.
   */
  identityReadOnly?: boolean;
  /** Datos del formulario listos para enviar a la API (validados por zod). */
  onSubmit: (data: {
    code: string;
    name: string;
    description?: string;
    priority: RolePriority;
    permissionCodes: string[];
  }) => void;
  /** Permisos disponibles del catálogo para el selector (task). */
  permissions?: Permission[];
  /** Catálogo de permisos en carga (task). */
  permissionsLoading?: boolean;
  /** Códigos de permiso asignados al rol en edición (task). */
  selectedPermissionCodes?: string[];
  /** Cambio de selección de permisos (task). */
  onPermissionChange?: (codes: string[]) => void;
  isPending?: boolean;
  /** Error de validación o de API mostrado dentro del diálogo. */
  error?: string | null;
  /** Etiqueta del botón disparador (default según modo). */
  triggerLabel?: string;
}

export function RoleFormDialog({
  open,
  onOpenChange,
  mode,
  entityType,
  role,
  identityReadOnly = false,
  onSubmit,
  permissions = [],
  permissionsLoading = false,
  selectedPermissionCodes = [],
  onPermissionChange,
  isPending = false,
  error = null,
  triggerLabel,
}: RoleFormDialogProps) {
  const isCreate = mode === "create";
  const r = role ?? null;
  const triggerText = triggerLabel ?? DEFAULT_TRIGGER_LABEL[mode];

  const initialCode = isCreate ? "" : (r?.code ?? "");
  const initialName = isCreate ? "" : (r?.name ?? "");
  const initialDescription = isCreate ? "" : (r?.description ?? "");
  const initialPriority: RolePriority =
    isCreate
      ? (ROLE_PRIORITY_VALUES[0] as RolePriority)
      : ((r?.priority ?? ROLE_PRIORITY_VALUES[0]) as RolePriority);

  // En edición el código no se modifica. D-8: en roles del sistema tampoco
  // se modifica el resto de la identidad del rol.
  const codeDisabled = !isCreate;
  const identityDisabled = identityReadOnly || isPending;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = (form.elements.namedItem("code") as HTMLInputElement).value;
    const name = (form.elements.namedItem("name") as HTMLInputElement).value;
    const description = (form.elements.namedItem("description") as HTMLTextAreaElement).value;
    const priority = Number(
      (form.elements.namedItem("priority") as HTMLSelectElement).value,
    ) as RolePriority;
    onSubmit({
      code,
      name,
      description: description || undefined,
      priority,
      permissionCodes: selectedPermissionCodes,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" size="sm" disabled={isPending} />}>
        {triggerText}
      </DialogTrigger>
      <DialogPopup className="max-w-[min(42rem,calc(100vw-2rem))]">
        <DialogTitle>{isCreate ? "Crear rol" : "Editar rol"}</DialogTitle>
        <DialogDescription>
          {identityReadOnly
            ? "Rol del sistema: podés cambiar sus permisos. Su identidad no se puede modificar."
            : isCreate
              ? "Registrá un nuevo rol para esta entidad. Elegí los permisos que tendrá."
              : "Editá los datos del rol. El código no se modifica para conservar las asignaciones existentes."}
        </DialogDescription>

        {error && (
          <Callout variant="destructive" role="alert" className="mt-3">
            {error}
          </Callout>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-code">Código</Label>
            <Input
              id="role-code"
              name="code"
              defaultValue={initialCode}
              placeholder="ej. workshop.manager"
              disabled={codeDisabled || identityDisabled}
            />
            {!isCreate && (
              <p className="text-[length:var(--type-meta)] text-muted-foreground">
                {identityReadOnly
                  ? "Identidad del sistema: código, nombre, descripción y prioridad quedan fijos."
                  : "En edición el código queda fijo."}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-name">Nombre</Label>
            <Input
              id="role-name"
              name="name"
              defaultValue={initialName}
              placeholder="ej. Gerente de taller"
              disabled={identityDisabled}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-description">Descripción</Label>
            <Textarea
              id="role-description"
              name="description"
              defaultValue={initialDescription}
              placeholder="Qué puede hacer este rol en la entidad"
              disabled={identityDisabled}
              className="min-h-[80px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-priority">Prioridad</Label>
            <Select
              id="role-priority"
              name="priority"
              defaultValue={String(initialPriority)}
              disabled={identityDisabled}
            >
              {(ROLE_PRIORITY_VALUES as readonly number[]).map((priority) => (
                <option key={priority} value={String(priority)}>
                  {String(priority)}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2 border-t border-muted/30 pt-3">
            <div className="flex flex-col gap-0.5">
              <Label htmlFor="role-permissions">Permisos</Label>
              <p className="text-[length:var(--type-meta)] text-muted-foreground">
                {identityReadOnly
                  ? "Elegí los permisos del rol del sistema. Los permisos de recuperación del Owner no se pueden quitar."
                  : "Elegí qué puede hacer este rol. Los permisos del módulo admin son exclusivos del superadmin y no se pueden asignar a roles de taller o concesionaria."}
              </p>
            </div>
            <PermissionSelector
              value={selectedPermissionCodes}
              onChange={onPermissionChange ?? (() => {})}
              permissions={permissions}
              isLoading={permissionsLoading}
              disabled={isPending}
              helper=""
            />
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <DialogClose render={<Button variant="outline" disabled={isPending} />}>
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Guardando…" : isCreate ? "Crear rol" : "Guardar rol"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

export type { FormMode, TenantRoleEntity, RolePriority };
