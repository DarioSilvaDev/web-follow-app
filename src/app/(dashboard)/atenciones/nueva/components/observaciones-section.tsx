"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { FormSection } from "@/components/forms/form-section";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  SECTION_DESCRIPTIONS,
  toStatus,
  type CheckInFormValues,
} from "../check-in-schema";
import { FieldError } from "./field-error";

/**
 * Sección "Observaciones": motivo/queja del cliente + notas del cliente y
 * del taller. El estado solo depende del motivo (obligatorio).
 */
export function ObservacionesSection() {
  const {
    register,
    formState: { errors },
  } = useFormContext<CheckInFormValues>();
  const customerComplaint = useWatch<CheckInFormValues, "customerComplaint">({
    name: "customerComplaint",
  });

  return (
    <FormSection
      value="observaciones"
      title="Observaciones"
      status={toStatus(customerComplaint.trim().length > 0)}
      description={SECTION_DESCRIPTIONS.observaciones}
    >
      <div className="grid gap-2">
        <Label htmlFor="customerComplaint">Motivo / queja del cliente</Label>
        <Textarea
          id="customerComplaint"
          className="bg-card"
          placeholder="Ej. Ruido en el motor al acelerar..."
          rows={3}
          maxLength={500}
          aria-invalid={!!errors.customerComplaint}
          {...register("customerComplaint")}
        />
        {errors.customerComplaint ? (
          <FieldError>{errors.customerComplaint.message}</FieldError>
        ) : (
          <p className="text-xs text-muted-foreground">
            Máximo 500 caracteres.
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="customerNotes">Notas del cliente (opcional)</Label>
        <Textarea
          id="customerNotes"
          className="bg-card"
          placeholder="Observaciones adicionales del cliente..."
          rows={3}
          maxLength={1000}
          aria-invalid={!!errors.customerNotes}
          {...register("customerNotes")}
        />
        {errors.customerNotes ? (
          <FieldError>{errors.customerNotes.message}</FieldError>
        ) : (
          <p className="text-xs text-muted-foreground">
            Máximo 1000 caracteres.
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="internalNotes">Notas internas (opcional)</Label>
        <p className="text-xs text-muted-foreground">
          Solo las ve tu taller. Máximo 1000 caracteres.
        </p>
        <Textarea
          id="internalNotes"
          className="bg-card"
          placeholder="Ej.: Tel. alternativo: 11 2233 4455, entrega a las 18 hs."
          rows={3}
          maxLength={1000}
          aria-invalid={!!errors.internalNotes}
          {...register("internalNotes")}
        />
        {errors.internalNotes && (
          <FieldError>{errors.internalNotes.message}</FieldError>
        )}
      </div>
    </FormSection>
  );
}
