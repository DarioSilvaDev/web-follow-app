"use client";

import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { FormSection } from "@/components/forms/form-section";
import { careEpisodeApi } from "@/lib/api";
import { careEpisodeKeys } from "@/lib/query-keys";
import { CHECK_IN_MESSAGES } from "@/lib/check-in-errors";
import {
  MAX_SERVICE_TYPES,
  toStatus,
  type CheckInFormValues,
} from "../check-in-schema";
import { ServiceTypesSection } from "./service-types-section";

interface TipoSectionProps {
  workshopId: string;
  disabled: boolean;
}

/**
 * Sección "Tipo de servicio": catálogo del taller + "Otro" con tope de 3.
 * La query de tipos y las suscripciones viven acá (no en la página): solo
 * esta sección re-renderiza al marcar/desmarcar píldoras.
 */
export function TipoSection({ workshopId, disabled }: TipoSectionProps) {
  const {
    setValue,
    getValues,
    formState: { errors },
  } = useFormContext<CheckInFormValues>();

  const selectedIds = useWatch<CheckInFormValues, "serviceTypeIds">({
    name: "serviceTypeIds",
  });
  const otherSelected = useWatch<CheckInFormValues, "otherServiceSelected">({
    name: "otherServiceSelected",
  });
  const customServiceLabel = useWatch<CheckInFormValues, "customServiceLabel">({
    name: "customServiceLabel",
  });

  const [selectionError, setSelectionError] = useState<string | null>(null);

  const serviceTypesQuery = useQuery({
    queryKey: careEpisodeKeys.serviceTypes(workshopId),
    queryFn: () => careEpisodeApi.listServiceTypes(),
  });

  const toggleServiceType = (id: string) => {
    const current = getValues("serviceTypeIds");
    if (current.includes(id)) {
      setSelectionError(null);
      setValue(
        "serviceTypeIds",
        current.filter((value) => value !== id),
        { shouldValidate: true },
      );
      return;
    }
    const total = current.length + (getValues("otherServiceSelected") ? 1 : 0);
    if (total >= MAX_SERVICE_TYPES) {
      setSelectionError(CHECK_IN_MESSAGES.serviceTypesMax);
      return;
    }
    setSelectionError(null);
    setValue("serviceTypeIds", [...current, id], { shouldValidate: true });
  };

  const toggleOtherService = () => {
    const selected = getValues("otherServiceSelected");
    if (!selected) {
      const total = getValues("serviceTypeIds").length + 1;
      if (total > MAX_SERVICE_TYPES) {
        setSelectionError(CHECK_IN_MESSAGES.serviceTypesMax);
        return;
      }
      setSelectionError(null);
      setValue("otherServiceSelected", true, { shouldValidate: true });
      return;
    }
    setSelectionError(null);
    setValue("otherServiceSelected", false, { shouldValidate: true });
    setValue("customServiceLabel", "");
  };

  const total = selectedIds.length + (otherSelected ? 1 : 0);
  const status = toStatus(
    total >= 1 &&
      total <= MAX_SERVICE_TYPES &&
      (!otherSelected || customServiceLabel.trim().length >= 3),
  );

  return (
    <FormSection value="tipo" title="Tipo de servicio" status={status}>
      <ServiceTypesSection
        workshopId={workshopId}
        serviceTypes={serviceTypesQuery.data?.data}
        isLoading={serviceTypesQuery.isLoading}
        isError={serviceTypesQuery.isError}
        onboardingRequired={serviceTypesQuery.data?.onboardingRequired ?? false}
        onRetry={() => void serviceTypesQuery.refetch()}
        selectedIds={selectedIds}
        otherSelected={otherSelected}
        customServiceLabel={customServiceLabel}
        onToggle={toggleServiceType}
        onToggleOther={toggleOtherService}
        onCustomLabelChange={(value) =>
          setValue("customServiceLabel", value, {
            shouldValidate: true,
          })
        }
        selectionError={selectionError}
        serviceTypesError={errors.serviceTypeIds?.message}
        customLabelError={errors.customServiceLabel?.message}
        disabled={disabled}
      />
    </FormSection>
  );
}
