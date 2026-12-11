"use client";

import { useWatch } from "react-hook-form";
import { FormSection } from "@/components/forms/form-section";
import type { OwnerPhoneLookup } from "@/types/care-episode";
import {
  SECTION_DESCRIPTIONS,
  toStatus,
  type CheckInFormValues,
} from "../check-in-schema";
import type { OwnerPhoneChoice } from "../owner-phone";
import { OwnerPhoneFields } from "./owner-phone-fields";

interface ContactoSectionProps {
  phoneHint: OwnerPhoneLookup | null;
  phoneChoice: OwnerPhoneChoice;
  onPhoneChoiceChange: (choice: OwnerPhoneChoice) => void;
}

/**
 * Sección "Contacto": estado calculado con suscripciones locales al par
 * área/número y a la decisión del taller.
 */
export function ContactoSection({
  phoneHint,
  phoneChoice,
  onPhoneChoiceChange,
}: ContactoSectionProps) {
  const phoneAreaCode = useWatch<CheckInFormValues, "phoneAreaCode">({
    name: "phoneAreaCode",
  });
  const phoneNationalNumber = useWatch<CheckInFormValues, "phoneNationalNumber">(
    { name: "phoneNationalNumber" },
  );

  const status = toStatus(
    phoneChoice === "keep" ||
      phoneChoice === "alternative" ||
      phoneChoice === "unavailable" ||
      (phoneChoice === "custom" &&
        phoneAreaCode.trim() !== "" &&
        phoneNationalNumber.trim() !== "" &&
        phoneAreaCode.replace(/\D/g, "").length >= 2 &&
        phoneNationalNumber.replace(/\D/g, "").length >= 2),
  );

  return (
    <FormSection
      value="contacto"
      title="Contacto"
      status={status}
      description={SECTION_DESCRIPTIONS.contacto}
    >
      <OwnerPhoneFields
        hint={phoneHint}
        choice={phoneChoice}
        onChoiceChange={onPhoneChoiceChange}
      />
    </FormSection>
  );
}
