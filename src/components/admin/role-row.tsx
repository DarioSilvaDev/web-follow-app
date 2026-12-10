"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TenantRole, TenantRoleEntity } from "@/types/permission";
import { cn } from "@/lib/utils";

export interface RoleRowProps {
  role: TenantRole;
  entityType: TenantRoleEntity;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  /** Cantidad de permisos asignados al rol (task). */
  permissionCount?: number;
  /** Deshabilita acciones mientras se persiste un cambio. */
  isPending?: boolean;
}

export function RoleRow({
  role,
  entityType,
  onEdit,
  onDelete,
  permissionCount = 0,
  isPending = false,
}: RoleRowProps) {
  const isSystem = Boolean(role.isSystem);

  return (
    <article
      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border bg-background transition-colors hover:bg-muted/50 data-[slot=row]:focus-within:bg-muted/50"
      data-slot="row"
    >
      <div className="min-w-0 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground truncate">
            {role.code}
          </span>
          {isSystem && (
            <Badge variant="secondary" className="shrink-0 text-[0.7rem] leading-none" title="Rol del sistema">
              Sistema
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground truncate sm:min-w-[180px] md:min-w-[240px]">
          {role.name}
        </p>
        <InfoCell label="Prioridad" value={String(role.priority ?? "—")} className="w-[140px]" />
        <InfoCell label="Permisos" value={String(permissionCount)} className="w-[110px]" />
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onEdit && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(role.id)}
            disabled={isPending || isSystem}
            aria-label={`Editar rol ${role.name}`}
          >
            Editar
          </Button>
        )}
        {onDelete && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(role.id)}
            disabled={isPending || isSystem}
            aria-label={`Eliminar rol ${role.name}`}
          >
            Eliminar
          </Button>
        )}
      </div>
    </article>
  );
}

function InfoCell({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-0.5 shrink-0", className)}>
      <span className="text-[length:var(--type-meta)] text-muted-foreground">
        {label}
      </span>
      <span className="text-sm font-medium text-foreground truncate">{value}</span>
    </div>
  );
}

/**
 * `RoleDeleteConfirmDialog` — confirmación de eliminación de rol de entidad.
 */
export interface RoleDeleteConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: TenantRole;
  isPending: boolean;
  onConfirm: () => void;
}

export function RoleDeleteConfirmDialog({
  open,
  onOpenChange,
  role,
  isPending,
  onConfirm,
}: RoleDeleteConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogTitle>¿Eliminar rol {role.name}?</DialogTitle>
        <DialogDescription>
          Se quitará este rol de todos los miembros que lo tengan asignado.
          Esta acción no se puede deshacer.
        </DialogDescription>

        <div className="mt-4 flex justify-end gap-2">
          <DialogClose render={<Button variant="outline" disabled={isPending} />}>
            Cancelar
          </DialogClose>
          <Button variant="destructive" disabled={isPending} onClick={onConfirm}>
            {isPending ? "Eliminando…" : "Eliminar"}
          </Button>
        </div>
      </DialogPopup>
    </Dialog>
  );
}

export type { TenantRoleEntity };
