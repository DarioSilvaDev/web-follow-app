import type {
  CareEpisodeLookupVehicle,
  CheckInResult,
} from "@/types/care-episode";

/** Estado de la búsqueda por patente (máquina de estados del lookup). */
export type LookupState =
  | { status: "idle" }
  | { status: "searching" }
  | { status: "found"; plate: string; vehicle: CareEpisodeLookupVehicle }
  | { status: "not-found"; plate: string }
  | { status: "error"; message: string; detail?: string };

/** Resultado exitoso del check-in (pantalla de éxito de dos pasos). */
export interface SuccessState {
  result: CheckInResult;
  /** La atención se registró con la excepción "odómetro no legible". */
  requiresBeforePhoto: boolean;
}

/** Resumen legible del vehículo encontrado (catálogo + años, sin PII). */
export function vehicleSummary(vehicle: CareEpisodeLookupVehicle): string {
  // MVP sin versiones: marca + modelo (la `version` legacy no se muestra).
  const catalog = [vehicle.brand, vehicle.model].filter(Boolean).join(" ");
  const years = [vehicle.manufactureYear, vehicle.modelYear]
    .filter((year) => year != null)
    .join(" / ");
  return [catalog, years].filter(Boolean).join(" — ");
}
