/**
 * Vehicle domain types — aligned with the F-010 contract (spec §5).
 *
 * CONTRACT TOLERANCE (F-010 §9): the backend is migrating `GET /api/vehicles`
 * (list) to the same shape as `VehicleResponseDto` (brand/model/version
 * denormalized). Until that is uniformed, `brand`/`model`/`version` are
 * OPTIONAL here and the UI renders "—" when missing (D-038).
 */

import type { CareEpisodeVerification } from "./care-episode";
import type { MaybePaginated, Paginated } from "./pagination";

export type VehicleOwnershipType = "owner" | "co_owner" | "company";

/**
 * Minimal ownership shape consumed by the frontend (D-039 / RF-1).
 * The backend exposes the full `VehicleOwnership` row (Prisma) in the list
 * and detail responses; here we only type the fields the UI reads:
 * - `type` is `owner` for active owners (D-039 edit rule).
 * - `endsAt === null` marks an ACTIVE ownership (historical rows are kept).
 * - F-013: GET /:id include el anidado `user` (nombre/apellido) para mostrar
 *   el titular actual (RF-2). El listado NO lo incluye — por eso es opcional.
 */
export interface VehicleOwnership {
  id: string;
  vehicleId: string;
  /**
   * Titular persona. Milestone consignación (D-TL-9 / D-DB-1): nullable
   * cuando el titular es una concesionaria (XOR con `dealershipId`).
   */
  userId?: string | null;
  type: VehicleOwnershipType;
  startsAt: string;
  endsAt?: string | null;
  /** Ownership notes — present in GET /:id/history (F-014), NOT in list. */
  notes?: string | null;
  /** Detailed GET /:id and history only — the list response omits it. */
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email?: string;
  };
  /**
   * Milestone consignación (D-101/D-107): titular organizacional (dealership).
   * Presente en ownerships de tipo `company` activadas por la cadena de
   * consignación (`userId` null — XOR D-DB-1). Sin PII de empleados.
   */
  dealershipId?: string | null;
  dealership?: {
    id: string;
    name: string;
    logoUrl?: string | null;
  } | null;
}

// ---------------------------------------------------------------------------
// F-013: Photo / Document / Mileage types
// ---------------------------------------------------------------------------

/**
 * F-013 / D-048: Vehicle photo.
 * When fetched via `GET :id/photos?signed=true` the response includes `url`
 * and `expiresAt` (signed URL expiry, ISO string).
 */
export interface VehiclePhoto {
  id: string;
  vehicleId: string;
  key: string;
  caption: string | null;
  isPrimary: boolean;
  createdAt: string;
  /** Signed URL (R2 batch `?signed=true`) — present only with signed query. */
  url?: string;
  /** Signed URL expiration timestamp (ISO string). */
  expiresAt?: string;
}

/**
 * F-013 / D-048: Vehicle document.
 * `expiresAt` is the document metadata expiry (null = no expiry).
 * `urlExpiresAt` is the signed URL expiry (separate from the metadata field).
 */
export interface VehicleDocument {
  id: string;
  vehicleId: string;
  key: string;
  name: string;
  documentType: string;
  /** Document metadata expiry (null = no expiry). */
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Signed URL (R2 batch `?signed=true`) — present only with signed query. */
  url?: string;
  /** Signed URL expiration timestamp (ISO string). */
  urlExpiresAt?: string;
}

/**
 * Opción del catálogo de tipos de documento vehicular
 * (`GET /vehicles/documents/types`). Catálogo estático del backend: `value`
 * es el identificador estable enviado en `documentType`; `label` es el texto
 * para la UI. Hoy solo VTV; el backend lo extiende sin cambiar el contrato.
 */
export interface VehicleDocumentTypeOption {
  value: string;
  label: string;
}

/**
 * Mileage source enum — mirrors the Prisma `MileageSource` enum.
 */
export type MileageSource =
  | "owner"
  | "workshop"
  | "inspection"
  | "dealership"
  | "imported"
  | "system";

/**
 * D-11 (Gap 1): autoría normalizada de un registro de kilometraje.
 * El contrato HTTP NO expone las FKs internas de atribución (D-01); expone
 * esta forma normalizada para no filtrar qué tabla (user/workshop/dealership)
 * se usó. En `kind: "user"` viene el nombre; para organizaciones, el nombre
 * de la organización (sin PII de empleados — precedente D-107).
 */
export interface VehicleMileageRecordedBy {
  kind: "user" | "workshop" | "dealership";
  id: string;
  displayName: string;
}

/**
 * F-013: Vehicle mileage record.
 */
export interface VehicleMileage {
  id: string;
  vehicleId: string;
  mileage: number;
  source: MileageSource | string;
  notes?: string | null;
  recordedAt: string;
  createdAt: string;
  /** D-11 (Gap 1): autoría normalizada. Aditivo — puede faltar hasta el deploy. */
  recordedBy?: VehicleMileageRecordedBy | null;
}

// ---------------------------------------------------------------------------
// F-014: Vehicle history / timeline types (GET :id/history)
// ---------------------------------------------------------------------------

/**
 * Transfer status — mirrors the Prisma `TransferStatus` enum.
 * D-054: every status is shown as a visible timeline entry.
 */
export type VehicleTransferStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "cancelled"
  | "completed"
  | "expired";

/**
 * Usuario de contraparte en una transferencia (emisor/receptor) — SIN email
 * (PII). D-077: `alias` se incorpora en Fase 1 como nullable (null en el
 * backend hasta D-XXX; la UI muestra el fallback nombre completo).
 */
export interface VehicleTransferUser {
  id: string;
  firstName: string;
  lastName: string;
  /** D-077: alias de usuario (null en Fase 1; se puebla en Fase 2+). */
  alias?: string | null;
}

/**
 * F-014: Vehicle transfer. Backend GET :id/history includes nested
 * `fromUser`/`toUser` (no email — PII).
 */
export interface VehicleTransfer {
  id: string;
  vehicleId: string;
  fromUser: VehicleTransferUser;
  toUser: VehicleTransferUser;
  status: VehicleTransferStatus;
  requestedAt: string;
  respondedAt: string | null;
  completedAt: string | null;
  expiresAt: string | null;
  notes: string | null;
  createdAt: string;
}

/**
 * Panel de transferencias (Fase 1 / D-078): item de las listas
 * `GET vehicles/transfers/incoming|outgoing`.
 *
 * Contrato objetivo D-078: `fromUser`/`toUser` simétricos sin email, con
 * `vehicle` anidado desnormalizado. Tolerancia de contrato: los campos que la
 * UI no lee son opcionales (el backend en migración puede devolver filas
 * crudas de Prisma con campos extra).
 */
export interface VehicleTransferListItem {
  id: string;
  status: VehicleTransferStatus;
  requestedAt: string;
  expiresAt?: string | null;
  notes?: string | null;
  createdAt?: string;
  respondedAt?: string | null;
  completedAt?: string | null;
  /** Desnormalizado (Fase 1 / RF-1): los campos del listado NO cambian. */
  vehicle: {
    id: string;
    licensePlate: string;
    manufactureYear?: number | null;
    modelYear?: number | null;
    color?: string | null;
  };
  fromUser: VehicleTransferUser;
  toUser: VehicleTransferUser;
}

/**
 * `GET vehicles/transfers/incoming|outgoing` → `{ data, meta }` (contrato
 * paginado). Defaults del backend: page 1, limit 20, máximo 100.
 */
export type VehicleTransfersResponse = Paginated<VehicleTransferListItem>;

/**
 * Fase 1: respuesta de las mutaciones de transferencia (accept/reject/cancel/
 * POST :id/transfer). El backend devuelve la fila cruda de Prisma (sin
 * `vehicle`/`fromUser`/`toUser` anidados) — el frontend NO consume esta
 * respuesta: invalida queries y refetchea.
 */
export interface VehicleTransferRow {
  id: string;
  status: VehicleTransferStatus;
  requestedAt: string;
  [key: string]: unknown;
}

/**
 * Fase 4 — transferencia por email o alias.
 *
 * Contrato congelado: `POST /vehicles/:id/transfer` recibe
 * `{ recipient: { type, value }, notes?, confirmation: true }`.
 * - `type: "email"` → `value` es un email.
 * - `type: "alias"` → `value` es el alias SIN "@" (el backend normaliza
 *   lowercase igualmente; el frontend ya lo envía normalizado).
 * - `confirmation` debe ser exactamente `true`: el backend lo exige
 *   (`@Equals(true)` + re-validación) y el diálogo solo envía el POST desde
 *   el paso de resumen/confirmación.
 */
export type TransferRecipientType = "email" | "alias";

export interface TransferRecipient {
  type: TransferRecipientType;
  value: string;
}

/**
 * Fase 4 (ajuste UX) — preview del destinatario ANTES de confirmar.
 *
 * `POST /vehicles/:id/transfer/preview` es read-only: no crea la solicitud ni
 * envía email. Nunca devuelve el email del destinatario (anti-enumeración /
 * PII): solo nombre/apellido y el alias público (nullable).
 */
export interface TransferRecipientPreview {
  id: string;
  firstName: string;
  lastName: string;
  /** Alias público del destinatario — null si no tiene. */
  alias: string | null;
}

/** Vehículo desnormalizado del preview (resumen completo antes de confirmar). */
export interface TransferPreviewVehicle {
  id: string;
  /** Nombre de display resuelto por el backend (marca + modelo). */
  name: string;
  licensePlate: string;
  manufactureYear: number | null;
  modelYear: number | null;
  color: string | null;
}

/** Respuesta de `POST /vehicles/:id/transfer/preview`. */
export interface TransferPreview {
  recipient: TransferRecipientPreview;
  vehicle: TransferPreviewVehicle;
}

// ---------------------------------------------------------------------------
// Fase 3 — QR de transferencia presencial / concesionaria (D-079..D-088, D-090)
// ---------------------------------------------------------------------------

export type TransferQrSource = "presencial" | "concesionaria";

/**
 * Milestone consignación (resolución PM §3.1): propósito del QR.
 * `"transfer"` = flujo clásico persona→persona (purpose NULL en BD);
 * `take` = QR de TOMA (vendedor → concesionaria, D-104);
 * `sale` = QR de VENTA (concesionaria → comprador);
 * `return` = QR inverso de DEVOLUCIÓN (concesionaria → vendedor, D-105).
 */
export type TransferQrPurpose = "take" | "sale" | "return" | "transfer";

/** POST vehicles/:id/qr → QR generado (url deep link + TTL). */
export interface GeneratedTransferQr {
  id: string;
  token: string;
  url: string;
  source: TransferQrSource;
  expiresAt: string;
  secondsRemaining: number;
  /** Milestone consignación: propósito (ausente/transfer = flujo clásico). */
  purpose?: TransferQrPurpose;
}

/** GET vehicles/transfer/qr/:token → preview (vehicle + emisor, sin PII). */
export interface TransferQrPreview {
  vehicle: {
    id: string;
    name: string;
    licensePlate: string;
  };
  fromUser: {
    id: string;
    firstName: string;
    lastName: string;
    alias: string | null;
  };
  source: TransferQrSource;
  expiresAt: string;
  secondsRemaining: number;
  /**
   * Milestone consignación (resolución PM §3.3): propósito del QR. Ausente →
   * flujo clásico persona→persona (`"transfer"`).
   */
  purpose?: TransferQrPurpose;
  /**
   * Titular organizacional de origen (consignación: venta/devolución). Sin
   * PII. `null` cuando el origen es persona.
   */
  fromDealership?: { id: string; name: string; logoUrl?: string | null } | null;
}

/** POST vehicles/transfer/qr/:token/accept → resultado one-shot. */
export interface TransferQrAcceptResult {
  transferId: string;
  status: "completed";
}

/** DELETE vehicles/:id/qr → revoke (idempotente). */
export interface TransferQrRevokeResult {
  revoked: boolean;
  id?: string;
}

/**
 * Iteración 2-3 (D-069/D-070): CareEpisode en el timeline del vehículo.
 *
 * Shape ESTRICTO del 4º array de `GET /api/vehicles/:id/history` — no
 * reutilizar el modelo `CareEpisode` de crear (RF-2): este es más estrecho
 * y el `title` es `string | null` (el schema es nullable; el fallback de UI
 * vive en D-071).
 *
 * Fuente del nombre del taller (PDP-3 / PROD-005): `workshopName ??
 * workshop?.name` — **snapshot primero**, la relación viva solo como fallback.
 * Para episodios `source: "owner"` no hay relación y prima el texto libre del
 * usuario; para `source: "workshop"` prima el nombre congelado en la atención.
 * Mismo orden que `get-care-episode.handler.ts` y que
 * `servicios/[servicioId]/page.tsx`. Antes este documento y
 * `vehicle-history.ts` invertían el orden y contradecían PROD-005.
 */
export interface VehicleCareEpisode {
  id: string;
  /** NO normalizar (schema nullable) — fallback en UI (D-071). */
  title: string | null;
  /** DateTime? ISO — timestamp canónico del merge (D-070) vía serviceDate ?? checkedInAt ?? createdAt. */
  serviceDate: string | null;
  status: "open" | "delivered" | "cancelled";
  /** D-063: fijo e inmutable en la creación. */
  source: "owner" | "workshop";
  /**
   * D-064 + D-209/D-071: solo los episodios del propietario se verifican.
   * `null` = "verificación no aplica" (episodios `source='workshop'`);
   * `source='owner'` conserva `unverified | verified | rejected`.
   */
  verification: CareEpisodeVerification | null;
  mileageIn: number | null;
  /** Km al cerrar (salida) — solo lectura aditiva del historial (D-070). */
  mileageOut: number | null;
  customerNotes: string | null;
  checkedInAt: string | null;
  createdAt: string;
  workshop: { id: string; name: string } | null;
  /** Snapshot de texto libre (XOR con workshopId, D-066). */
  workshopName: string | null;
}

/**
 * F-014: GET /api/vehicles/:id/history response — 4 sources, each sorted
 * desc by its own timestamp (transfers.createdAt, mileages.recordedAt,
 * ownerships.startsAt, careEpisodes por D-070). The frontend merges them
 * (D-052). La iteración 2-3 agrega `careEpisodes` (aditivo, D-069).
 *
 * Contrato paginado: cada fuente es su propia página (`{ data, meta }`) y la
 * misma `?page&limit` aplica a las cuatro. Por eso el timeline mergeado de una
 * página NO es globalmente cronológico entre páginas: es la página N de cada
 * fuente ordenada desc.
 */
export interface VehicleHistoryResponse {
  transfers: Paginated<VehicleTransfer>;
  mileages: Paginated<VehicleMileage>;
  ownerships: Paginated<VehicleOwnership>;
  /** Iteración 2-3: episodios owner + workshop (ya ordenados por D-070). */
  careEpisodes: Paginated<VehicleCareEpisode>;
}

/**
 * Forma cruda tolerante del historial (transición de deploy): el backend
 * viejo devolvía arrays planos. Solo la usa `src/lib/api.ts` para normalizar.
 */
export interface VehicleHistoryRawResponse {
  transfers: MaybePaginated<VehicleTransfer>;
  mileages: MaybePaginated<VehicleMileage>;
  ownerships: MaybePaginated<VehicleOwnership>;
  careEpisodes: MaybePaginated<VehicleCareEpisode>;
}

// ---------------------------------------------------------------------------
// Vehicle response (base — used by list and detail)
// ---------------------------------------------------------------------------

/**
 * D-12 (Gap 1): permisos calculados por el backend para ESTE vehículo y el
 * usuario/contexto del request. El frontend los usa para habilitar acciones
 * en lugar de derivarlos de `ownerships` (que no puede conocer las reglas de
 * autorización de una concesionaria). El backend sigue siendo la frontera de
 * enforcement: esto solo controla UX/visibilidad.
 */
export interface VehicleCapabilities {
  /** Puede editar (PATCH) el vehículo. */
  canEdit: boolean;
  /** Puede registrar kilometraje. */
  canRecordMileage: boolean;
  /** Puede corregir el VIN (endpoint auditado, D-03). */
  canCorrectVin: boolean;
}

export interface Vehicle {
  id: string;
  licensePlate: string;
  vin?: string | null;
  engineNumber?: string | null;
  /** @legacy El MVP no usa versiones: solo se conserva por respuestas viejas. */
  versionId?: string | null;
  brandId?: string | null;
  modelId?: string | null;
  brand?: string | null;
  model?: string | null;
  /** @legacy El MVP no usa versiones: solo se conserva por respuestas viejas. */
  version?: string | null;
  manufactureYear?: number | null;
  modelYear?: number | null;
  color?: string | null;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  /** F-013: Photos (raw from GET /:id, or with url when signed=true). */
  photos?: VehiclePhoto[];
  /** F-013: Documents (raw from GET /:id, or with url when signed=true). */
  documents?: VehicleDocument[];
  /** F-013: Latest mileage records (from GET /:id, last 5). */
  mileages?: VehicleMileage[];
  /** D-11 (Gap 1): total de registros de kilometraje (no solo los últimos 5). */
  mileageCount?: number;
  /** Active ownerships (list) / all ownerships (detail). See VehicleOwnership. */
  ownerships?: VehicleOwnership[];
  /** D-12 (Gap 1): capacidades calculadas por backend (GET /:id). */
  capabilities?: VehicleCapabilities;
}

export interface VehicleListMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface VehicleListResponse {
  data: Vehicle[];
  meta: VehicleListMeta;
}

export interface VehicleBrand {
  id: string;
  name: string;
}

export interface VehicleModel {
  id: string;
  brandId: string;
  name: string;
}

export interface VehicleVersion {
  id: string;
  modelId: string;
  name: string;
}

export interface RegisterVehicleInput {
  licensePlate: string;
  vin?: string;
  engineNumber?: string;
  /**
   * Catálogo (MVP sin versiones): `brandId` + `modelId` viajan JUNTOS; el
   * backend rechaza el par incompleto. `versionId` ya NO se acepta.
   */
  brandId?: string;
  modelId?: string;
  manufactureYear?: number;
  modelYear?: number;
  color?: string;
  notes?: string;
  /**
   * D-07 (Gap 1): kilometraje al dar de alta el vehículo.
   * - DEALERSHIP: OBLIGATORIO (alta de 0 km por concesionaria).
   * - PERSONAL (D-206): OPCIONAL — "kilometraje actual" que declara el
   *   propietario. El backend lo persiste como la primera lectura con
   *   `source=owner` en la misma transacción que el alta.
   */
  initialMileage?: number;
}

/**
 * F-011: PATCH /api/vehicles/:id accepts the same fields as register, partial
 * (UpdateVehicleDto = PartialType(RegisterVehicleDto), D-040).
 *
 * D-043 (RF-8): en EDICIÓN los campos opcionales de texto/número pueden
 * enviarse como `null` para VACIARLOS (el backend @IsOptional() acepta null y
 * Prisma persiste NULL). El alta (register) NUNCA envía null — usa
 * `RegisterVehicleInput` (opcionales vacíos → undefined/omitidos).
 *
 * `brandId`/`modelId` viajan JUNTOS y NUNCA null (omitir = no tocar la rama
 * del catálogo, RF-2); `versionId` ya NO se acepta. `licensePlate` es
 * obligatoria (nunca null).
 *
 * D-03 (Gap 1) — BREAKING: `vin` YA NO es editable por PATCH. El backend lo
 * declara con `@IsEmpty()` y rechaza con 400. La corrección de VIN es un
 * comando auditado aparte (`POST /vehicles/:id/vin-correction`), por eso el
 * campo se elimina de esta superficie.
 */
export interface UpdateVehicleInput {
  licensePlate?: string;
  engineNumber?: string | null;
  brandId?: string;
  modelId?: string;
  manufactureYear?: number | null;
  modelYear?: number | null;
  color?: string | null;
  notes?: string | null;
}

/** D-03 (Gap 1): body de `POST /vehicles/:id/vin-correction`. */
export interface CorrectVinInput {
  vin: string;
  /** Motivo de la corrección — requerido para la auditoría (VehicleAuditLog). */
  reason: string;
}