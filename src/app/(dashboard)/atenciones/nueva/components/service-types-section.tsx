"use client";

import Link from "next/link";
import { Check, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_SERVICE_TYPES } from "../check-in-schema";
import { FieldError } from "./field-error";
import type { ServiceType } from "@/types/care-episode";

interface ServiceTypesSectionProps {
  workshopId: string;
  serviceTypes?: ServiceType[];
  isLoading: boolean;
  isError: boolean;
  onboardingRequired: boolean;
  onRetry: () => void;
  selectedIds: string[];
  otherSelected: boolean;
  customServiceLabel: string;
  onToggle: (id: string) => void;
  onToggleOther: () => void;
  onCustomLabelChange: (value: string) => void;
  selectionError: string | null;
  serviceTypesError?: string;
  customLabelError?: string;
  disabled: boolean;
}

/**
 * Clases de una píldora de tipo de atención.
 *
 * El panel abierto es celeste: las píldoras son blancas para contrastar.
 * Estado activo: borde `primary` + anillo sutil + el tilde dentro de un
 * círculo `primary` relleno. Estado inactivo: borde neutro. El texto
 * acompaña al color (nunca solo color).
 */
function serviceTypePillClass(active: boolean) {
  return cn(
    "inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-full border px-4 py-2",
    "text-sm font-medium transition-colors duration-normal",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:cursor-not-allowed disabled:opacity-60",
    active
      ? "border-primary/50 bg-card text-foreground shadow-sm ring-1 ring-primary/30"
      : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
  );
}

/** "N de 3 seleccionados": píldora con el número en bold y color primario. */
function SelectedCountPill({ count }: { count: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
      <span className="font-semibold tabular-nums text-primary">{count}</span>
      <span>de {MAX_SERVICE_TYPES} seleccionados</span>
    </span>
  );
}

/** Tipos de atención: píldoras del catálogo + "Otro" (obligatorio al menos 1, máx 3). */
export function ServiceTypesSection({
  workshopId,
  serviceTypes,
  isLoading,
  isError,
  onboardingRequired,
  onRetry,
  selectedIds,
  otherSelected,
  customServiceLabel,
  onToggle,
  onToggleOther,
  onCustomLabelChange,
  selectionError,
  serviceTypesError,
  customLabelError,
  disabled,
}: ServiceTypesSectionProps) {
  const selectedCount = selectedIds.length + (otherSelected ? 1 : 0);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Elegí al menos un tipo (hasta {MAX_SERVICE_TYPES}).
        </p>
        <SelectedCountPill count={selectedCount} />
      </div>

      <div className="grid gap-2">
        <p className="text-sm font-semibold text-foreground">
          Tipos de atención
        </p>

        {isLoading && (
          <p className="text-sm text-muted-foreground" role="status">
            Cargando tipos de atención...
          </p>
        )}

        {isError && (
          <div className="grid gap-2" role="alert">
            <p className="text-sm text-muted-foreground">
              No pudimos cargar los tipos de atención. Podés registrar la
              atención sin tipos.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="justify-self-start"
            >
              Reintentar
            </Button>
          </div>
        )}

        {onboardingRequired && (
          <Callout variant="warning" icon={Info}>
            Tu taller todavía no cargó especialidades, por eso ves todos los
            tipos. Cargalas en{" "}
            <Link
              href={`/workshops/${workshopId}`}
              className="font-medium underline underline-offset-2"
            >
              Mi taller
            </Link>{" "}
            para filtrar.
          </Callout>
        )}

        {!isLoading && !isError && (
          <div
            className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            role="group"
            aria-label="Tipos de atención"
          >
            {serviceTypes?.map((serviceType) => {
              const active = selectedIds.includes(serviceType.id);
              return (
                <button
                  key={serviceType.id}
                  type="button"
                  aria-pressed={active}
                  disabled={disabled}
                  onClick={() => onToggle(serviceType.id)}
                  className={serviceTypePillClass(active)}
                >
                  {active && (
                    <span
                      className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                      aria-hidden="true"
                    >
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                  )}
                  <span className="min-w-0 break-words">
                    {serviceType.name}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={otherSelected}
              disabled={disabled}
              onClick={onToggleOther}
              className={serviceTypePillClass(otherSelected)}
            >
              {otherSelected && (
                <span
                  className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                  aria-hidden="true"
                >
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
              <span className="min-w-0 break-words">Otro</span>
            </button>
          </div>
        )}
      </div>

      {otherSelected && (
        <div className="grid gap-2">
          <Label htmlFor="check-in-custom-service">Otro tipo de atención</Label>
          <Input
            id="check-in-custom-service"
            className="bg-card"
            placeholder="Escribí el tipo de atención"
            autoComplete="off"
            maxLength={120}
            value={customServiceLabel}
            onChange={(event) => onCustomLabelChange(event.target.value)}
            aria-invalid={!!customLabelError}
          />
          {customLabelError && <FieldError>{customLabelError}</FieldError>}
        </div>
      )}

      {(selectionError || serviceTypesError) && (
        <FieldError>{selectionError ?? serviceTypesError}</FieldError>
      )}
    </div>
  );
}
