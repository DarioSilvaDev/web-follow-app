"use client";

/**
 * Formulario de alta de sucursal, compartido por:
 * - la pestaña Sucursales de `/workshops/[id]` (`WorkshopBranchesSection`);
 * - el diálogo inline de `/atenciones/nueva` (para no perder la patente
 *   ya buscada al agregar la primera sucursal).
 *
 * La invalidación de `["workshop", workshopId]` vive acá: cualquier consumer
 * que comparta esa key (hook de readines, detalle, check-in) se refresca solo.
 *
 * `onError` es opcional y solo para que la pestaña pueda reflejar un 403 real
 * del backend ocultando sus CTAs (la UI nunca es frontera de seguridad).
 */

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { workshopApi } from "@/lib/api";
import { workshopKeys } from "@/lib/query-keys";
import { resolveCreateBranchError } from "@/lib/workshop-errors";
import type { WorkshopDetail } from "@/types/workshop";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} no puede superar los ${max} caracteres.`)
    .optional()
    .or(z.literal(""));

const branchSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresá el nombre de la sucursal.")
    .max(120, "El nombre no puede superar los 120 caracteres."),
  phone: optionalText(30, "El teléfono"),
  email: z
    .string()
    .trim()
    .email("Ingresá un email válido.")
    .optional()
    .or(z.literal("")),
  street: optionalText(200, "La calle"),
  streetNumber: optionalText(20, "El número"),
  city: optionalText(80, "La ciudad"),
  state: optionalText(80, "La provincia"),
  postalCode: optionalText(20, "El código postal"),
  isHeadquarters: z.boolean(),
});

type BranchValues = z.infer<typeof branchSchema>;

export interface WorkshopBranchFormProps {
  workshop: WorkshopDetail;
  onSuccess: () => void;
  onCancel: () => void;
  /** Estado HTTP del error, para que la pestaña pueda ocultar sus CTAs. */
  onError?: (status?: number) => void;
}

export function WorkshopBranchForm({
  workshop,
  onSuccess,
  onCancel,
  onError,
}: WorkshopBranchFormProps) {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const hasHeadquarters = (workshop.branches ?? []).some(
    (branch) => branch.isHeadquarters,
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<BranchValues>({
    resolver: zodResolver(branchSchema),
    defaultValues: {
      name: "",
      phone: "",
      email: "",
      street: "",
      streetNumber: "",
      city: "",
      state: "",
      postalCode: "",
      // La primera sucursal creada es la sede por defecto: si no hay ninguna,
      // no tiene sentido pedir que lo decida el usuario.
      isHeadquarters: !hasHeadquarters,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      await workshopApi.createBranch(workshop.id, {
        name: values.name.trim(),
        phone: values.phone?.trim() || null,
        email: values.email?.trim() || null,
        street: values.street?.trim() || null,
        streetNumber: values.streetNumber?.trim() || null,
        city: values.city?.trim() || null,
        state: values.state?.trim() || null,
        postalCode: values.postalCode?.trim() || null,
        // Se refuerza acá y no solo en el `disabled`: un input deshabilitado no
        // emite cambios, pero el valor no debe depender de ese detalle de RHF.
        isHeadquarters: values.isHeadquarters && !hasHeadquarters,
      });
      await queryClient.invalidateQueries({
        queryKey: workshopKeys.detail(workshop.id),
      });
      reset();
      onSuccess();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      onError?.(status);
      setSubmitError(resolveCreateBranchError(error));
    }
  });

  return (
    <form
      onSubmit={onSubmit}
      data-tour="workshop-form-sucursal"
      className="flex flex-col gap-4 rounded-lg border p-4"
      noValidate
    >
      <h3 className="text-sm font-medium">Nueva sucursal</h3>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-name">
            Nombre <span className="text-destructive">*</span>
          </Label>
          <Input
            id="branch-name"
            type="text"
            placeholder="Ej. Sede Central"
            aria-invalid={Boolean(errors.name)}
            {...register("name")}
          />
          {errors.name && (
            <p className="text-xs text-destructive" role="alert">
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-phone">Teléfono</Label>
          <Input
            id="branch-phone"
            type="tel"
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            {...register("phone")}
          />
          {errors.phone && (
            <p className="text-xs text-destructive" role="alert">
              {errors.phone.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-email">Email</Label>
          <Input
            id="branch-email"
            type="email"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-destructive" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-city">Ciudad</Label>
          <Input
            id="branch-city"
            type="text"
            aria-invalid={Boolean(errors.city)}
            {...register("city")}
          />
          {errors.city && (
            <p className="text-xs text-destructive" role="alert">
              {errors.city.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-street">Calle</Label>
          <Input
            id="branch-street"
            type="text"
            aria-invalid={Boolean(errors.street)}
            {...register("street")}
          />
          {errors.street && (
            <p className="text-xs text-destructive" role="alert">
              {errors.street.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-street-number">Número</Label>
          <Input
            id="branch-street-number"
            type="text"
            aria-invalid={Boolean(errors.streetNumber)}
            {...register("streetNumber")}
          />
          {errors.streetNumber && (
            <p className="text-xs text-destructive" role="alert">
              {errors.streetNumber.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-state">Provincia</Label>
          <Input
            id="branch-state"
            type="text"
            aria-invalid={Boolean(errors.state)}
            {...register("state")}
          />
          {errors.state && (
            <p className="text-xs text-destructive" role="alert">
              {errors.state.message}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="branch-postal-code">Código postal</Label>
          <Input
            id="branch-postal-code"
            type="text"
            aria-invalid={Boolean(errors.postalCode)}
            {...register("postalCode")}
          />
          {errors.postalCode && (
            <p className="text-xs text-destructive" role="alert">
              {errors.postalCode.message}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2">
        <input
          id="branch-is-headquarters"
          type="checkbox"
          className="mt-0.5 h-4 w-4 rounded border-border"
          // Una sede por taller. El backend todavía NO lo garantiza (BE-003,
          // índice único parcial pendiente), así que esta restricción es
          // mitigación de UX, no enforcement: se refuerza en el payload.
          disabled={hasHeadquarters}
          {...register("isHeadquarters")}
        />
        <Label
          htmlFor="branch-is-headquarters"
          className={hasHeadquarters ? "font-normal opacity-60" : "font-normal"}
        >
          Esta es la sede principal
        </Label>
      </div>
      <p className="text-xs text-muted-foreground">
        {hasHeadquarters
          ? "Ya tenés una sede principal. Por ahora no se puede cambiarla desde acá."
          : "La sede principal se muestra primero en los listados."}
      </p>

      {submitError && (
        <Callout variant="destructive" role="alert">
          {submitError}
        </Callout>
      )}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          disabled={isSubmitting}
          onClick={onCancel}
        >
          Cancelar
        </Button>
        <Button type="submit" className="min-h-11" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {isSubmitting ? "Agregando…" : "Agregar sucursal"}
        </Button>
      </div>
    </form>
  );
}
