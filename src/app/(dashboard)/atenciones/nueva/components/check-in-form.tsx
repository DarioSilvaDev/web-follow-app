"use client";

import type { RefObject } from "react";
import {
  FormProvider,
  type FieldErrors,
  type UseFormReturn,
} from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { FormSectionAccordion } from "@/components/forms/form-section";
import { BRANCH_REQUIRED_BANNER_ID } from "@/components/workshop/branch-required-callout";
import type { OwnerPhoneLookup } from "@/types/care-episode";
import type { WorkshopBranch } from "@/types/workshop";
import type { CheckInFormValues } from "../check-in-schema";
import { vehicleSummary, type LookupState } from "../check-in-types";
import type { OwnerPhoneChoice } from "../owner-phone";
import { ContactoSection } from "./contacto-section";
import { DatosSection } from "./datos-section";
import { ObservacionesSection } from "./observaciones-section";
import { TipoSection } from "./tipo-section";

/** Lookup ya resuelto (la página solo monta el form en estos estados). */
type CheckInLookup = Extract<
  LookupState,
  { status: "found" | "not-found" }
>;

interface CheckInFormProps {
  form: UseFormReturn<CheckInFormValues>;
  lookup: CheckInLookup;
  workshopId: string;
  branches: WorkshopBranch[];
  branchesLoading: boolean;
  isBranchBlocked: boolean;
  branchSelectRef: RefObject<HTMLSelectElement | null>;
  phoneHint: OwnerPhoneLookup | null;
  phoneChoice: OwnerPhoneChoice;
  onPhoneChoiceChange: (choice: OwnerPhoneChoice) => void;
  openSection: string[];
  onOpenSectionChange: (value: string[]) => void;
  submitError: string | null;
  onSubmit: (values: CheckInFormValues) => Promise<void>;
  onInvalid: (errors: FieldErrors<CheckInFormValues>) => void;
}

/**
 * Formulario de check-in completo.
 *
 * `FormProvider` + `useWatch` local en cada sección: ninguna sección obliga a
 * re-renderizar el árbol entero por tecla (antes la página suscribía 13
 * `watch()` globales).
 */
export function CheckInForm({
  form,
  lookup,
  workshopId,
  branches,
  branchesLoading,
  isBranchBlocked,
  branchSelectRef,
  phoneHint,
  phoneChoice,
  onPhoneChoiceChange,
  openSection,
  onOpenSectionChange,
  submitError,
  onSubmit,
  onInvalid,
}: CheckInFormProps) {
  const {
    handleSubmit,
    formState: { isSubmitting },
  } = form;

  return (
    <FormProvider {...form}>
      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        noValidate
        className="grid gap-4 pb-2"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold">Registrar check-in</h2>
              <Badge variant="secondary" className="text-xs">
                Nuevo ingreso
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {lookup.status === "found"
                ? `${lookup.plate} — ${vehicleSummary(lookup.vehicle) || "Sin datos de catálogo"}`
                : `${lookup.plate} — vehículo nuevo`}
            </p>
          </div>
        </div>

        <FormSectionAccordion
          value={openSection}
          onValueChange={onOpenSectionChange}
        >
          <DatosSection
            workshopId={workshopId}
            plate={lookup.plate}
            isCreateBranch={lookup.status === "not-found"}
            branches={branches}
            branchesLoading={branchesLoading}
            isBranchBlocked={isBranchBlocked}
            branchSelectRef={branchSelectRef}
          />
          <TipoSection workshopId={workshopId} disabled={isSubmitting} />
          <ObservacionesSection />
          <ContactoSection
            phoneHint={phoneHint}
            phoneChoice={phoneChoice}
            onPhoneChoiceChange={onPhoneChoiceChange}
          />
        </FormSectionAccordion>

        {submitError && (
          <Callout variant="destructive" role="alert">
            {submitError}
          </Callout>
        )}

        <Button
          type="submit"
          className="w-full"
          disabled={isSubmitting || isBranchBlocked}
          aria-describedby={
            isBranchBlocked ? BRANCH_REQUIRED_BANNER_ID : undefined
          }
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Registrando...
            </>
          ) : (
            "Registrar atención"
          )}
        </Button>
      </form>
    </FormProvider>
  );
}
