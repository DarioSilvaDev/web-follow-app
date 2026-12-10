import type { OwnerPhoneLookup, OwnerPhoneSource, OwnerPhoneSuggestion } from "@/types/care-episode";

/**
 * Decisión del taller sobre el celular del propietario: conservar el
 * registrado, usar el del titular, cargar uno nuevo o dejar el vehículo sin
 * canal de reclamo.
 */
export type OwnerPhoneChoice = "keep" | "alternative" | "custom" | "unavailable";

/** Origen legible del número sugerido (nunca PII adicional). */
export const OWNER_PHONE_SOURCE_LABEL: Record<OwnerPhoneSource, string> = {
  owner_contact: "Último contacto registrado en el mostrador",
  ownership_user: "Datos del titular actual",
};

/** País fijo server-side (D-173): la UI solo muestra el par área/número. */
export function formatOwnerPhone(suggestion: OwnerPhoneSuggestion): string {
  const pair = [suggestion.areaCode, suggestion.nationalNumber]
    .filter(Boolean)
    .join(" ");
  return pair ? `+54 ${pair}` : "Sin número completo";
}

export function formatLookupDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function phonePair(suggestion: OwnerPhoneSuggestion | null): {
  areaCode: string;
  nationalNumber: string;
} {
  return {
    areaCode: suggestion?.areaCode ?? "",
    nationalNumber: suggestion?.nationalNumber ?? "",
  };
}

/** Preselección: el dato registrado salvo que haya señales de dueño anterior. */
export function initialPhoneChoice(
  hint: OwnerPhoneLookup | null,
): OwnerPhoneChoice {
  if (!hint) return "custom";
  if (hint.staleForCurrentOwner) {
    return hint.alternative ? "alternative" : "custom";
  }
  return hint.primary ? "keep" : "custom";
}

export function phonePairForChoice(
  choice: OwnerPhoneChoice,
  hint: OwnerPhoneLookup | null,
): { areaCode: string; nationalNumber: string } {
  if (choice === "keep") return phonePair(hint?.primary ?? null);
  if (choice === "alternative") return phonePair(hint?.alternative ?? null);
  return { areaCode: "", nationalNumber: "" };
}
