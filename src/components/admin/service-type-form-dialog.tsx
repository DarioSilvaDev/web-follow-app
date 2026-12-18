"use client";

/**
 * Diálogo de alta/edición de un tipo de atención (admin).
 *
 * Presentacional puro: no llama a la API. `isActive` se edita desde acá
 * (checkbox) y también desde la tabla (activar/desactivar rápido).
 *
 * Límites alineados al contrato del backend (Create/UpdateServiceTypeDto):
 * code ≤ 60, name ≤ 120, description libre.
 */
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AdminServiceTypeItem } from "@/types/admin";

export type ServiceTypeFormMode = "create" | "edit";

export interface ServiceTypeFormData {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

export interface ServiceTypeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: ServiceTypeFormMode;
  /** Datos precargados en modo edición. */
  serviceType?: AdminServiceTypeItem | null;
  onSubmit: (data: ServiceTypeFormData) => void;
  isPending?: boolean;
  /** Error de validación o de API mostrado dentro del diálogo. */
  error?: string | null;
}

export function ServiceTypeFormDialog({
  open,
  onOpenChange,
  mode,
  serviceType = null,
  onSubmit,
  isPending = false,
  error = null,
}: ServiceTypeFormDialogProps) {
  const isCreate = mode === "create";
  const item = isCreate ? null : serviceType;

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = (
      form.elements.namedItem("code") as HTMLInputElement
    ).value.trim();
    const name = (
      form.elements.namedItem("name") as HTMLInputElement
    ).value.trim();
    const description = (
      form.elements.namedItem("description") as HTMLTextAreaElement
    ).value.trim();
    const isActive = (
      form.elements.namedItem("isActive") as HTMLInputElement
    ).checked;
    onSubmit({ code, name, description, isActive });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogTitle>
          {isCreate ? "Nuevo tipo de atención" : "Editar tipo de atención"}
        </DialogTitle>
        <DialogDescription>
          {isCreate
            ? "Registrá un tipo de atención del catálogo. El código debe ser único."
            : "Editá los datos del tipo de atención. El código debe seguir siendo único."}
        </DialogDescription>

        {error && (
          <Callout variant="destructive" role="alert" className="mt-3">
            {error}
          </Callout>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-type-code">Código</Label>
            <Input
              id="service-type-code"
              name="code"
              defaultValue={item?.code ?? ""}
              placeholder="ej. service-oficial"
              maxLength={60}
              required
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-type-name">Nombre</Label>
            <Input
              id="service-type-name"
              name="name"
              defaultValue={item?.name ?? ""}
              placeholder="ej. Service oficial"
              maxLength={120}
              required
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="service-type-description">Descripción</Label>
            <Textarea
              id="service-type-description"
              name="description"
              defaultValue={item?.description ?? ""}
              placeholder="Qué atenciones cubre este tipo (opcional)"
              disabled={isPending}
              className="min-h-[100px]"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={item ? item.isActive : true}
              disabled={isPending}
              className="h-4 w-4 rounded border-input accent-primary"
            />
            Tipo activo (disponible para nuevas atenciones)
          </label>

          <div className="mt-5 flex justify-end gap-2">
            <DialogClose
              render={<Button variant="outline" disabled={isPending} />}
            >
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? isCreate
                  ? "Creando…"
                  : "Guardando…"
                : isCreate
                  ? "Crear tipo de atención"
                  : "Guardar tipo de atención"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
