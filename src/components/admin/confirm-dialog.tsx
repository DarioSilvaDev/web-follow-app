"use client";

/**
 * PLACEHOLDER — ux-ui-hcdv: reemplazar por la implementación visual real.
 * Contrato de props: src/components/admin/uxui-contracts.ts (ConfirmDialogProps).
 * Diálogo de confirmación para eliminaciones (borrado de permiso / rol).
 */
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { ConfirmDialogProps } from "./uxui-contracts";

export type { ConfirmDialogProps };

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  variant = "default",
  isPending,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
        <div className="mt-4 flex justify-end gap-2">
          <DialogClose
            render={
              <Button variant="outline" disabled={isPending}>
                {cancelLabel}
              </Button>
            }
          />
          <Button variant={variant} disabled={isPending} onClick={onConfirm}>
            {isPending ? "Procesando…" : confirmLabel}
          </Button>
        </div>
      </DialogPopup>
    </Dialog>
  );
}
