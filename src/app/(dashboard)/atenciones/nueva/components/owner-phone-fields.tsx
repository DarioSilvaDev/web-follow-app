"use client";

import { useFormContext } from "react-hook-form";
import { Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { Callout } from "@/components/ui/callout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OwnerPhoneLookup } from "@/types/care-episode";
import type { CheckInFormValues } from "../check-in-schema";
import {
  formatLookupDate,
  formatOwnerPhone,
  OWNER_PHONE_SOURCE_LABEL,
  type OwnerPhoneChoice,
} from "../owner-phone";
import { FieldError } from "./field-error";

interface OwnerPhoneFieldsProps {
  /** Contexto del lookup: número anterior, origen, fecha y alerta de titular. */
  hint?: OwnerPhoneLookup | null;
  /** Decisión activa del taller sobre el celular. */
  choice: OwnerPhoneChoice;
  onChoiceChange: (choice: OwnerPhoneChoice) => void;
}

interface OwnerPhoneOptionProps {
  active: boolean;
  title: string;
  description: string;
  value?: string;
  onClick: () => void;
}

/** Opción de radio visual: el texto acompaña al estado, no solo el color. */
function OwnerPhoneOption({
  active,
  title,
  description,
  value,
  onClick,
}: OwnerPhoneOptionProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "w-full rounded-control border px-3 py-2.5 text-left transition-colors",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        active
          ? "border-primary/60 bg-primary/5 ring-1 ring-primary/30"
          : "border-border hover:border-primary/40",
      )}
    >
      <span className="block text-sm font-medium text-foreground">{title}</span>
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {description}
      </span>
      {value && (
        <span className="mt-1 block text-sm font-semibold text-foreground">
          {value}
        </span>
      )}
    </button>
  );
}

/**
 * Celular del propietario: elección explícita entre conservar el dato previo,
 * usar el del titular, cargar otro o dejarlo sin canal de reclamo.
 */
export function OwnerPhoneFields({
  hint,
  choice,
  onChoiceChange,
}: OwnerPhoneFieldsProps) {
  const {
    register,
    formState: { errors },
  } = useFormContext<CheckInFormValues>();
  const pairError =
    errors.phoneAreaCode?.message ?? errors.phoneNationalNumber?.message;
  const primary = hint?.primary ?? null;
  const alternative = hint?.alternative ?? null;
  const recordedAt = formatLookupDate(primary?.recordedAt ?? null);

  return (
    <fieldset className="grid gap-3 rounded-control border border-border/60 bg-card p-4">
      <legend className="text-sm font-semibold text-foreground">
        <span className="mb-5 flex items-center gap-1.5">
          <Smartphone
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          Celular del propietario
        </span>
      </legend>

      {primary && (
        <Callout
          variant={hint?.staleForCurrentOwner ? "warning" : "info"}
          role="status"
        >
          <div className="grid gap-2">
            <p className="text-sm font-medium">
              Encontramos un teléfono registrado anteriormente para este
              vehículo.
            </p>
            {hint?.staleForCurrentOwner && (
              <p className="text-sm">
                El vehículo cambió de titular
                {formatLookupDate(hint.currentOwnerSince)
                  ? ` el ${formatLookupDate(hint.currentOwnerSince)}`
                  : ""}
                . Este número puede ser del dueño anterior; confirmalo con el
                cliente.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {recordedAt ? `Registrado el ${recordedAt} · ` : ""}
              {OWNER_PHONE_SOURCE_LABEL[primary.source]}
            </p>
          </div>
        </Callout>
      )}

      <div
        role="radiogroup"
        aria-label="Celular del propietario"
        className="grid gap-2"
      >
        {primary && (
          <OwnerPhoneOption
            active={choice === "keep"}
            title="Sí, sigue vigente"
            description="Mantener el teléfono registrado para este vehículo."
            value={formatOwnerPhone(primary)}
            onClick={() => onChoiceChange("keep")}
          />
        )}
        {alternative && (
          <OwnerPhoneOption
            active={choice === "alternative"}
            title="Usar este otro número"
            description="El titular tiene otro teléfono registrado."
            value={formatOwnerPhone(alternative)}
            onClick={() => onChoiceChange("alternative")}
          />
        )}
        <OwnerPhoneOption
          active={choice === "custom"}
          title="Otro número"
          description="Ingresar un teléfono diferente."
          onClick={() => onChoiceChange("custom")}
        />
        <OwnerPhoneOption
          active={choice === "unavailable"}
          title="No disponible"
          description="El vehículo queda sin vía de reclamos (solo QR en mostrador)."
          onClick={() => onChoiceChange("unavailable")}
        />
      </div>

      {choice === "custom" && (
        <div className="grid gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            SI SELECCIONÁS «OTRO NÚMERO»
          </p>
          <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
            <div className="grid gap-2">
              <Label htmlFor="check-in-phone-area">Código de área</Label>
              <Input
                id="check-in-phone-area"
                inputMode="numeric"
                sanitize="digits"
                placeholder="Ingresá el código de área"
                autoComplete="off"
                maxLength={6}
                aria-invalid={!!pairError}
                {...register("phoneAreaCode")}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="check-in-phone-number">Número</Label>
              <Input
                id="check-in-phone-number"
                inputMode="numeric"
                sanitize="digits"
                placeholder="Ingresá el número"
                autoComplete="off"
                maxLength={12}
                aria-invalid={!!pairError}
                {...register("phoneNationalNumber")}
              />
            </div>
          </div>
          {pairError ? (
            <FieldError>{pairError}</FieldError>
          ) : (
            <p className="text-xs text-muted-foreground">
              Ingresá el código de área y el número. Si no hay canal de
              contacto, elegí «No disponible».
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
