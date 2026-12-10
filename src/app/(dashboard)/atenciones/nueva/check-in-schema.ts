import { z } from "zod";
import { CHECK_IN_MESSAGES, type CheckInErrorField } from "@/lib/check-in-errors";
import { isValidVin, normalizeVin } from "@/lib/vin";
import type { SectionStatus } from "@/components/forms/form-section";

/**
 * Contrato del formulario de check-in (B-2) extraído de la página para que
 * las secciones y la página compartan tipos y defaults sin un archivo de
 * 2000 líneas.
 */

/** Opción "Otra marca" / "Otro modelo" de los selects de catálogo. */
export const OTHER_OPTION = "__other__";
export const MAX_SERVICE_TYPES = 3;

/** Secciones del formulario (navegación entre tabs; no implican progreso). */
export type SectionId = "datos" | "tipo" | "observaciones" | "contacto";

/** Descripción corta de cada sección (texto de apoyo dentro del panel). */
export const SECTION_DESCRIPTIONS: Record<SectionId, string> = {
  datos: "Sucursal, odómetro y datos del vehículo",
  tipo: "Tipos de atención (hasta 3)",
  observaciones: "Motivo del cliente y notas del taller",
  contacto: "Celular del propietario o «No disponible»",
};

/** Secciones abiertas/cerradas y estado visual: ver `FormSection`. */
export const toStatus = (complete: boolean): SectionStatus =>
  complete ? "complete" : "incomplete";

const checkInSchema = z
  .object({
    branchId: z.string().min(1, "Seleccioná una sucursal"),
    mileageIn: z.string(),
    mileageInUnreadable: z.boolean(),
    mileageInUnreadableReason: z.string(),
    customerComplaint: z
      .string()
      .max(500, "El motivo no puede superar los 500 caracteres"),
    customerNotes: z
      .string()
      .max(1000, "Las notas no pueden superar los 1000 caracteres"),
    internalNotes: z
      .string()
      .max(1000, "Las notas internas no pueden superar los 1000 caracteres"),
    brandSelection: z.string(),
    brandName: z
      .string()
      .max(100, "La marca no puede superar los 100 caracteres"),
    modelSelection: z.string(),
    modelName: z
      .string()
      .max(100, "El modelo no puede superar los 100 caracteres"),
    vin: z.string(),
    phoneAreaCode: z.string().max(6, "El código de área es demasiado largo"),
    phoneNationalNumber: z.string().max(12, "El número es demasiado largo"),
    phoneUnavailable: z.boolean(),
    serviceTypeIds: z.array(z.string()),
    otherServiceSelected: z.boolean(),
    customServiceLabel: z
      .string()
      .max(120, "El tipo de atención no puede superar los 120 caracteres"),
  })
  .superRefine((values, ctx) => {
    // ── Odómetro: valor numérico XOR excepción "no legible" + motivo ──
    if (values.mileageInUnreadable) {
      if (values.mileageInUnreadableReason.trim().length < 3) {
        ctx.addIssue({
          code: "custom",
          path: ["mileageInUnreadableReason"],
          message: CHECK_IN_MESSAGES.mileageReason,
        });
      }
    } else {
      const raw = values.mileageIn.trim();
      if (raw === "") {
        ctx.addIssue({
          code: "custom",
          path: ["mileageIn"],
          message: "Cargá el kilometraje o marcá que no se puede leer",
        });
      } else if (!/^\d+$/.test(raw)) {
        ctx.addIssue({
          code: "custom",
          path: ["mileageIn"],
          message: "El kilometraje debe ser un número entero",
        });
      }
    }

    // ── VIN opcional, formato espejo del backend (D-04 / D-145) ──
    const vin = normalizeVin(values.vin);
    if (vin !== "" && !isValidVin(vin)) {
      ctx.addIssue({
        code: "custom",
        path: ["vin"],
        message: CHECK_IN_MESSAGES.vinInvalid,
      });
    }

    // ── Catálogo XOR texto libre (por campo) ──
    if (
      values.brandSelection === OTHER_OPTION &&
      values.brandName.trim() === ""
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["brandName"],
        message: "Escribí la marca",
      });
    }
    if (
      values.modelSelection === OTHER_OPTION &&
      values.modelName.trim() === ""
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["modelName"],
        message: "Escribí el modelo",
      });
    }

    // ── Complaint (motivo/queja) obligatorio ──
    if (values.customerComplaint.trim() === "") {
      ctx.addIssue({
        code: "custom",
        path: ["customerComplaint"],
        message: "Describí el motivo o queja del cliente",
      });
    }

    // ── Celular (opcional solo si se marca "No disponible") ──
    if (!values.phoneUnavailable) {
      const area = values.phoneAreaCode.trim();
      const number = values.phoneNationalNumber.trim();
      if (area === "" || number === "") {
        ctx.addIssue({
          code: "custom",
          path: ["phoneNationalNumber"],
          message:
            "Ingresá el código de área y el número, o marcá «No disponible»",
        });
      } else {
        const areaDigits = area.replace(/\D/g, "");
        const numberDigits = number.replace(/\D/g, "");
        if (areaDigits.length < 2 || numberDigits.length < 2) {
          ctx.addIssue({
            code: "custom",
            path: ["phoneNationalNumber"],
            message: CHECK_IN_MESSAGES.ownerPhone,
          });
        }
      }
    }

    // ── Tipos de atención: al menos 1, máximo 3 (catálogo + "Otro") ──
    const total =
      values.serviceTypeIds.length + (values.otherServiceSelected ? 1 : 0);
    if (total < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["serviceTypeIds"],
        message: "Elegí al menos un tipo de atención",
      });
    }
    if (total > MAX_SERVICE_TYPES) {
      ctx.addIssue({
        code: "custom",
        path: ["serviceTypeIds"],
        message: CHECK_IN_MESSAGES.serviceTypesMax,
      });
    }
    if (
      values.otherServiceSelected &&
      values.customServiceLabel.trim().length < 3
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["customServiceLabel"],
        message: "Escribí el tipo de atención",
      });
    }
  });

export { checkInSchema };
export type CheckInFormValues = z.infer<typeof checkInSchema>;

export const DEFAULT_FORM_VALUES: CheckInFormValues = {
  branchId: "",
  mileageIn: "",
  mileageInUnreadable: false,
  mileageInUnreadableReason: "",
  customerComplaint: "",
  customerNotes: "",
  internalNotes: "",
  brandSelection: "",
  brandName: "",
  modelSelection: "",
  modelName: "",
  vin: "",
  phoneAreaCode: "",
  phoneNationalNumber: "",
  phoneUnavailable: false,
  serviceTypeIds: [],
  otherServiceSelected: false,
  customServiceLabel: "",
};

/** Sección a la que pertenece cada campo (para enfocar la primera inválida). */
export const SECTION_FOR_FIELD: Partial<Record<keyof CheckInFormValues, SectionId>> =
  {
    branchId: "datos",
    mileageIn: "datos",
    mileageInUnreadableReason: "datos",
    brandSelection: "datos",
    brandName: "datos",
    modelSelection: "datos",
    modelName: "datos",
    vin: "datos",
    serviceTypeIds: "tipo",
    customServiceLabel: "tipo",
    customerComplaint: "observaciones",
    customerNotes: "observaciones",
    internalNotes: "observaciones",
    phoneAreaCode: "contacto",
    phoneNationalNumber: "contacto",
  };

/** Mapea el campo del error del backend al path del formulario RHF. */
export const ERROR_FIELD_TO_FORM_PATH: Partial<
  Record<CheckInErrorField, keyof CheckInFormValues>
> = {
  branchId: "branchId",
  mileageIn: "mileageIn",
  vin: "vin",
  brand: "brandSelection",
  model: "modelSelection",
  serviceTypes: "serviceTypeIds",
  ownerPhone: "phoneNationalNumber",
};
