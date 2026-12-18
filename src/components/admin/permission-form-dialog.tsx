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
import type { Permission } from "@/types/permission";
import type { FormMode } from "./uxui-contracts";

const DEFAULT_TRIGGER_LABEL: Record<FormMode, string> = {
  create: "Crear permiso",
  edit: "Editar permiso",
};

export interface PermissionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: FormMode;
  /** Datos precargados en modo edición. */
  permission?: Permission | null;
  /** Datos del formulario listos para enviar (contrato). */
  onSubmit: (data: {
    module: string;
    resource: string;
    action: string;
    description: string;
  }) => void;
  /** Opciones del select de módulo (task). */
  modules?: string[];
  isPending?: boolean;
  /** Error de validación o de API mostrado dentro del diálogo. */
  error?: string | null;
  /** Etiqueta del botón disparador (default según modo). */
  triggerLabel?: string;
  /**
   * Renderiza el botón disparador interno. Default true.
   * false cuando la apertura la controla el consumidor (FAB) para no
   * duplicar CTAs.
   */
  showTrigger?: boolean;
}

export function PermissionFormDialog({
  open,
  onOpenChange,
  mode,
  permission,
  onSubmit,
  modules = [],
  isPending = false,
  error = null,
  triggerLabel,
  showTrigger = true,
}: PermissionFormDialogProps) {
  const isCreate = mode === "create";
  const perm = permission ?? null;
  const triggerText = triggerLabel ?? DEFAULT_TRIGGER_LABEL[mode];

  const initialModule = isCreate ? "" : (perm?.module ?? "");
  const initialResource = isCreate ? "" : (perm?.resource ?? "");
  const initialAction = isCreate ? "" : (perm?.action ?? "");
  const initialDescription = isCreate ? "" : (perm?.description ?? "");

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const moduleValue = (
      form.elements.namedItem("module") as HTMLSelectElement
    ).value;
    const resource = (form.elements.namedItem("resource") as HTMLInputElement).value;
    const action = (form.elements.namedItem("action") as HTMLInputElement).value;
    const description = (form.elements.namedItem("description") as HTMLTextAreaElement).value;
    onSubmit({ module: moduleValue, resource, action, description });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {showTrigger && (
        <DialogTrigger
          render={<Button variant="outline" size="sm" disabled={isPending} />}
        >
          {triggerText}
        </DialogTrigger>
      )}
      <DialogPopup>
        <DialogTitle>
          {isCreate ? "Crear permiso" : "Editar permiso"}
        </DialogTitle>
        <DialogDescription>
          {isCreate
            ? "Registrá un nuevo permiso de plataforma. El código se arma automáticamente como módulo.recurso.acción."
            : "Editá el permiso. El código se recalcula automáticamente al guardar los cambios."}
        </DialogDescription>

        {error && (
          <Callout variant="destructive" role="alert" className="mt-3">
            {error}
          </Callout>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="permission-module">Módulo</Label>
            <Select
              id="permission-module"
              name="module"
              defaultValue={initialModule}
              disabled={isPending}
              className="w-full"
            >
              <option value="">Elegí un módulo…</option>
              {modules.map((module) => (
                <option key={module} value={module}>
                  {module}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="permission-resource">Recurso</Label>
            <Input
              id="permission-resource"
              name="resource"
              defaultValue={initialResource}
              placeholder="ej. members"
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="permission-action">Acción</Label>
            <Input
              id="permission-action"
              name="action"
              defaultValue={initialAction}
              placeholder="ej. read"
              disabled={isPending}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="permission-description">Descripción</Label>
            <Textarea
              id="permission-description"
              name="description"
              defaultValue={initialDescription}
              placeholder="Qué permite hacer este permiso"
              disabled={isPending}
              className="min-h-[100px]"
            />
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <DialogClose render={<Button variant="outline" disabled={isPending} />}>
              Cancelar
            </DialogClose>
            <Button
              type="submit"
              disabled={isPending}
            >
              {isPending
                ? isCreate
                  ? "Creando…"
                  : "Guardando…"
                : isCreate
                ? "Crear permiso"
                : "Guardar permiso"}
            </Button>
          </div>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

export type { FormMode };
