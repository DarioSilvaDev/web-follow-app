"use client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { Permission } from "@/types/permission";
import { cn } from "@/lib/utils";

export interface PermissionRowProps {
  permission: Permission;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  /** Deshabilita acciones mientras se persiste un cambio. */
  isPending?: boolean;
}

export function PermissionRow({
  permission,
  onEdit,
  onDelete,
  isPending = false,
}: PermissionRowProps) {
  return (
    <article
      className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border bg-background transition-colors hover:bg-muted/50 data-[slot=row]:focus-within:bg-muted/50"
      data-slot="row"
    >
      <div className="min-w-0 flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground truncate">
            {permission.code}
          </span>
          <Badge variant="outline" className="shrink-0 text-[0.7rem] leading-none">
            {permission.module}
          </Badge>
        </div>
        <p className="text-[0.875rem] text-muted-foreground truncate sm:min-w-[200px] md:min-w-[260px]">
          {permission.description ?? "Sin descripción"}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {onEdit && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onEdit(permission.id)}
            disabled={isPending}
            aria-label={`Editar permiso ${permission.code}`}
          >
            Editar
          </Button>
        )}
        {onDelete && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(permission.id)}
            disabled={isPending}
            aria-label={`Eliminar permiso ${permission.code}`}
          >
            Eliminar
          </Button>
        )}
      </div>
    </article>
  );
}

/**
 * `PermissionDeleteConfirmDialog` — confirmación de eliminación de permiso.
 */
export interface PermissionDeleteConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  permission: Permission;
  isPending: boolean;
  onConfirm: () => void;
}

export function PermissionDeleteConfirmDialog({
  open,
  onOpenChange,
  permission,
  isPending,
  onConfirm,
}: PermissionDeleteConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogTitle>¿Eliminar permiso {permission.code}?</DialogTitle>
        <DialogDescription>
          Se quitará este permiso de todos los roles que lo tengan asignado.
          Esta acción no se puede deshacer.
        </DialogDescription>

        <div className="mt-4 flex justify-end gap-2">
          <DialogClose render={<Button variant="outline" disabled={isPending} />}>
            Cancelar
          </DialogClose>
          <Button
            variant="destructive"
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? "Eliminando…" : "Eliminar"}
          </Button>
        </div>
      </DialogPopup>
    </Dialog>
  );
}
