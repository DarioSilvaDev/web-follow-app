"use client";

/**
 * Diálogo de alta/edición de una especialidad del catálogo (admin).
 *
 * Presentacional puro: no llama a la API. El consumidor pasa `onSubmit` con
 * los datos del formulario y `isPending`/`error` del mutation.
 *
 * Límites alineados al contrato del backend (Create/UpdateSpecialtyDto):
 * code ≤ 50, name ≤ 100, description libre.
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
import type { AdminSpecialtyItem } from "@/types/admin";

export type SpecialtyFormMode = "create" | "edit";

export interface SpecialtyFormData {
  code: string;
  name: string;
  description: string;
}

export interface SpecialtyFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: SpecialtyFormMode;
  /** Datos precargados en modo edición. */
  specialty?: AdminSpecialtyItem | null;
  onSubmit: (data: SpecialtyFormData) => void;
  isPending?: boolean;
  /** Error de validación o de API mostrado dentro del diálogo. */
  error?: string | null;
}

export function SpecialtyFormDialog({
  open,
  onOpenChange,
  mode,
  specialty = null,
  onSubmit,
  isPending = false,
  error = null,
}: SpecialtyFormDialogProps) {
  const isCreate = mode === "create";
  const item = isCreate ? null : specialty;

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
    onSubmit({ code, name, description });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup>
        <DialogTitle>
          {isCreate ? "Nueva especialidad" : "Editar especialidad"}
        </DialogTitle>
        <DialogDescription>
          {isCreate
            ? "Registrá una especialidad del catálogo de atención. El código debe ser único."
            : "Editá los datos de la especialidad. El código debe seguir siendo único."}
        </DialogDescription>

        {error && (
          <Callout variant="destructive" role="alert" className="mt-3">
            {error}
          </Callout>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="specialty-code">Código</Label>
            <Input
              id="specialty-code"
              name="code"
              defaultValue={item?.code ?? ""}
              placeholder="ej. mecanica-general"
              maxLength={50}
              required
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="specialty-name">Nombre</Label>
            <Input
              id="specialty-name"
              name="name"
              defaultValue={item?.name ?? ""}
              placeholder="ej. Mecánica general"
              maxLength={100}
              required
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="specialty-description">Descripción</Label>
            <Textarea
              id="specialty-description"
              name="description"
              defaultValue={item?.description ?? ""}
              placeholder="Qué trabajos cubre esta especialidad (opcional)"
              disabled={isPending}
              className="min-h-[100px]"
            />
          </div>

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
                  ? "Crear especialidad"
                  : "Guardar especialidad"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
