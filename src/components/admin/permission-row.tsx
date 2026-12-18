"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Permission } from "@/types/permission";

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
      className="flex items-start justify-between gap-3 px-3 py-2.5 rounded-lg border bg-background transition-colors hover:bg-muted/50 data-[slot=row]:focus-within:bg-muted/50"
      data-slot="row"
    >
      {/* El área de datos es la acción principal: tocar la fila abre la edición
          (mismo patrón que Tipos de atención). El borrado queda como ícono
          hermano, nunca anidado. */}
      <button
        type="button"
        onClick={() => onEdit?.(permission.id)}
        disabled={!onEdit || isPending}
        className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="break-all text-sm font-medium text-foreground">
            {permission.code}
          </span>
          <Badge
            variant="outline"
            className="shrink-0 text-[0.7rem] leading-none"
          >
            {permission.module}
          </Badge>
        </span>
        <span className="mt-1 block break-words text-[0.875rem] text-muted-foreground">
          {permission.description ?? "Sin descripción"}
        </span>
      </button>

      {onDelete && (
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onDelete(permission.id)}
          disabled={isPending}
          aria-label={`Eliminar permiso ${permission.code}`}
          className="shrink-0 text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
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
          <DialogClose
            render={<Button variant="outline" disabled={isPending} />}
          >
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
