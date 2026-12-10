"use client";

import { useEffect, type RefObject } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Gauge } from "lucide-react";
import {
  FormSection,
  type SectionStatus,
} from "@/components/forms/form-section";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { BRANCH_REQUIRED_BANNER_ID } from "@/components/workshop/branch-required-callout";
import type { WorkshopBranch } from "@/types/workshop";
import {
  SECTION_DESCRIPTIONS,
  toStatus,
  type CheckInFormValues,
} from "../check-in-schema";
import { FieldError } from "./field-error";
import { VehicleDataFields } from "./vehicle-data-fields";

interface DatosSectionProps {
  workshopId: string;
  plate: string;
  isCreateBranch: boolean;
  branches: WorkshopBranch[];
  branchesLoading: boolean;
  isBranchBlocked: boolean;
  branchSelectRef: RefObject<HTMLSelectElement | null>;
}

/**
 * Sección "Datos de ingreso": sucursal, datos del vehículo (rama crear) y
 * odómetro. El estado de la sección se calcula acá con `useWatch`, así que
 * tipear en sus campos no re-renderiza la página completa.
 */
export function DatosSection({
  workshopId,
  plate,
  isCreateBranch,
  branches,
  branchesLoading,
  isBranchBlocked,
  branchSelectRef,
}: DatosSectionProps) {
  const {
    register,
    setValue,
    formState: { errors },
  } = useFormContext<CheckInFormValues>();

  const branchId = useWatch<CheckInFormValues, "branchId">({
    name: "branchId",
  });
  const mileageIn = useWatch<CheckInFormValues, "mileageIn">({
    name: "mileageIn",
  });
  const mileageInUnreadable = useWatch<CheckInFormValues, "mileageInUnreadable">(
    { name: "mileageInUnreadable" },
  );
  const mileageInUnreadableReason = useWatch<
    CheckInFormValues,
    "mileageInUnreadableReason"
  >({ name: "mileageInUnreadableReason" });

  // Al cambiar de taller, la branch seleccionada deja de ser válida.
  useEffect(() => {
    setValue("branchId", "");
  }, [workshopId, setValue]);

  // Spec §5: "branch (pre-seleccionada)" — el backend devuelve la sede primero.
  useEffect(() => {
    if (branchId === "" && branches.length > 0) {
      setValue("branchId", branches[0].id);
    }
  }, [branchId, branches, setValue]);

  const mileageOk = mileageInUnreadable
    ? mileageInUnreadableReason.trim().length >= 3
    : (() => {
        const raw = mileageIn.trim();
        return raw !== "" && /^\d+$/.test(raw);
      })();

  const status: SectionStatus = toStatus(branchId.trim() !== "" && mileageOk);

  return (
    <FormSection
      value="datos"
      title="Datos de ingreso"
      status={status}
      description={SECTION_DESCRIPTIONS.datos}
    >
      <div className="grid gap-2">
        <Label htmlFor="branchId">Sucursal</Label>
        <Select
          id="branchId"
          ref={branchSelectRef}
          className="bg-card"
          value={branchId}
          onChange={(event) =>
            setValue("branchId", event.target.value, {
              shouldValidate: true,
            })
          }
          disabled={branchesLoading || isBranchBlocked}
          aria-invalid={!!errors.branchId || isBranchBlocked}
          aria-describedby={
            isBranchBlocked ? BRANCH_REQUIRED_BANNER_ID : undefined
          }
        >
          <option value="">
            {branchesLoading
              ? "Cargando sucursales..."
              : isBranchBlocked
                ? "Sin sucursales activas"
                : "Seleccionar sucursal"}
          </option>
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
              {branch.isHeadquarters ? " (Sede)" : ""}
            </option>
          ))}
        </Select>
        {errors.branchId && <FieldError>{errors.branchId.message}</FieldError>}
      </div>

      {isCreateBranch && <VehicleDataFields plate={plate} />}

      {/* Odómetro obligatorio: valor XOR excepción "no legible" */}
      <fieldset className="grid gap-3 rounded-control border border-border/60 bg-card p-3">
        <legend className="text-sm font-semibold text-foreground">
          <span className="mb-5 flex items-center gap-1.5">
            <Gauge
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
            Odómetro de ingreso
          </span>
        </legend>
        <div className="grid gap-2">
          <Label htmlFor="mileageIn">Kilometraje</Label>
          <Input
            id="mileageIn"
            inputMode="numeric"
            sanitize="digits"
            placeholder="Ej. 45000"
            maxLength={10}
            autoComplete="off"
            disabled={mileageInUnreadable}
            aria-invalid={!!errors.mileageIn}
            {...register("mileageIn")}
          />
          {errors.mileageIn && (
            <FieldError>{errors.mileageIn.message}</FieldError>
          )}
        </div>

        <div className="flex items-start gap-2">
          <input
            id="check-in-mileage-unreadable"
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-border"
            {...register("mileageInUnreadable")}
          />
          <Label
            htmlFor="check-in-mileage-unreadable"
            className="font-normal"
          >
            No se puede leer el odómetro
          </Label>
        </div>

        {mileageInUnreadable && (
          <div className="grid gap-2">
            <Label htmlFor="mileageInUnreadableReason">
              Motivo (mínimo 3 caracteres)
            </Label>
            <Textarea
              id="mileageInUnreadableReason"
              placeholder="Ej. El tablero está roto"
              rows={2}
              maxLength={200}
              aria-invalid={!!errors.mileageInUnreadableReason}
              {...register("mileageInUnreadableReason")}
            />
            {errors.mileageInUnreadableReason && (
              <FieldError>
                {errors.mileageInUnreadableReason.message}
              </FieldError>
            )}
          </div>
        )}
      </fieldset>
    </FormSection>
  );
}
