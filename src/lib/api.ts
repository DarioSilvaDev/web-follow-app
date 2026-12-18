import ky, { HTTPError, isHTTPError } from "ky";
import { API_BASE_URL, apiBasePathname } from "@/lib/api-url";
import { clearActiveContext, getActiveContext } from "@/lib/active-context";
import { emitForbidden } from "@/lib/session-events";
import { toPage } from "@/lib/pagination";
import type { PageQuery } from "@/types/pagination";
import type { SessionUser } from "@/types/auth";
import type {
  CareEpisode,
  CareEpisodeAttachment,
  CareEpisodeAttachmentPhase,
  CareEpisodeDetail,
  CareEpisodeListResponse,
  CareEpisodeLookupVehicle,
  CareEpisodeVerificationItem,
  CheckInInput,
  CheckInResponse,
  CloseCareEpisodeInput,
  CloseCareEpisodeResponse,
  CreateCareEpisodeInput,
  CreateOwnerCareEpisodeInput,
  CreateOwnerCareEpisodeResult,
  RejectCareEpisodeResult,
  RemovedAttachmentReason,
  ServiceTypesResponse,
} from "@/types/care-episode";
import type {
  CreateDealershipInput,
  UpdateDealershipInput,
  Dealership,
  DealershipExhibitionResponse,
  DealershipExhibitionVehicle,
  DealershipInvitation,
  DealershipListResponse,
  DealershipMember,
  DealershipRoleItem,
} from "@/types/dealership";
import type {
  AdminDealershipDetail,
  AdminDealershipListResponse,
  AdminEntityRoleItem,
  AdminMemberItem,
  AdminAddMemberResult,
  AdminServiceTypeBase,
  AdminServiceTypeItem,
  AdminSpecialtyItem,
  AdminSystemRoleItem,
  AdminUserDetail,
  AdminUserListResponse,
  AdminWorkshopDetail,
  AdminWorkshopListResponse,
  AssignSystemRoleInput,
  CreateAdminDealershipInput,
  CreateAdminDealershipResult,
  CreateAdminServiceTypeInput,
  CreateAdminSpecialtyInput,
  CreateAdminWorkshopInput,
  CreateAdminWorkshopResult,
  ImpersonateUserResult,
  InvitePlatformUserInput,
  InvitePlatformUserResult,
  ListAdminUsersInput,
  ResendInvitationResult,
  ResendWorkshopInvitationResult,
  RevokeSystemRoleInput,
  SetAdminServiceTypeSpecialtiesInput,
  UpdateAdminDealershipInput,
  UpdateAdminDealershipStatusInput,
  UpdateAdminServiceTypeInput,
  UpdateAdminSpecialtyInput,
  UpdateAdminUserStatusInput,
  UpdateAdminWorkshopStatusInput,
} from "@/types/admin";
import type {
  CreatePermissionInput,
  CreateTenantRoleInput,
  Permission,
  TenantRole,
  UpdatePermissionInput,
  UpdateTenantRoleInput,
} from "@/types/permission";
import type {
  InvitationClaimInput,
  InvitationClaimPreview,
  InvitationClaimResult,
  UserWizardClaimInput,
  UserWizardClaimPreview,
  UserWizardClaimResult,
  WorkshopClaimPayload,
  WorkshopClaimPreview,
  WorkshopClaimResult,
} from "@/types/invitation";
import type {
  CreateBranchInput,
  CreateWorkshopRoleInput,
  InviteWorkshopMemberInput,
  UpdateBranchInput,
  UpdateWorkshopInput,
  UpdateWorkshopMemberRoleInput,
  UpdateWorkshopRoleDetailsInput,
  WorkshopAssignablePermission,
  WorkshopBranch,
  WorkshopDetail,
  WorkshopInvitation,
  WorkshopInvitationCreated,
  WorkshopListResponse,
  WorkshopCatalogResponse,
  WorkshopMember,
  WorkshopRole,
  WorkshopSearchResult,
  WorkshopSpecialty,
} from "@/types/workshop";
import type {
  CorrectVinInput,
  RegisterVehicleInput,
  UpdateVehicleInput,
  Vehicle,
  VehicleBrand,
  VehicleDocument,
  VehicleDocumentTypeOption,
  VehicleHistoryRawResponse,
  VehicleHistoryResponse,
  VehicleListResponse,
  VehicleMileage,
  VehicleModel,
  VehiclePhoto,
  VehicleTransferListItem,
  VehicleTransferRow,
  VehicleTransfersResponse,
  TransferQrAcceptResult,
  TransferQrPreview,
  TransferQrRevokeResult,
  TransferPreview,
  TransferRecipient,
  GeneratedTransferQr,
  VehicleVersion,
} from "@/types/vehicle";
import type {
  CommitClaimResult,
  PublicClaimBootstrap,
  ClaimChallenge,
  VerifyClaimResult,
  WorkshopClaimCreateData,
  WorkshopClaimDetail,
  WorkshopClaimListResponse,
  WorkshopClaimRevokeResult,
  WorkshopClaimReviewResult,
} from "@/types/vehicle-claim";

export { HTTPError, isHTTPError };

// ---------------------------------------------------------------------------
// Active context headers (F-020 / RF-3, D-020 A1; consignación D-TL-12)
//
// El contexto activo se inyecta por request vía headers:
// - WORKSHOP activo → `X-Context-Type: WORKSHOP` + `X-Context-Id: {workshopId}`
//   en todas las llamadas EXCEPTO `auth/*`.
// - DEALERSHIP activo → `X-Context-Type: DEALERSHIP` +
//   `X-Context-Id: {dealershipId}` (idem, miembro en representación).
// - PERSONAL (null) → sin headers (comportamiento actual intacto, D-035).
// ---------------------------------------------------------------------------

/**
 * Relativiza la URL absoluta que arma ky (prefix + path) → "auth/login",
 * "vehicles", "care-episodes/lookup", etc.
 */
function apiRelativePath(requestUrl: string): string {
  try {
    const url = new URL(requestUrl);
    return url.pathname.replace(
      apiBasePathname().replace(/\/$/, "") + "/",
      "",
    );
  } catch {
    const marker = "/api/";
    const idx = requestUrl.indexOf(marker);
    return idx >= 0 ? requestUrl.slice(idx + marker.length) : requestUrl;
  }
}

/**
 * `auth/*` NUNCA lleva headers de contexto (RF-3). Un contexto stale en
 * /auth/me rompería el bootstrap de sesión con 403 INVALID_CONTEXT
 * (ContextResolver, D-020). Prefijo amplio a propósito: login/refresh/logout/
 * me/verify/forgot-password/reset-password/register son bootstrap o ciclo de
 * cuenta, y ninguna debe arrastrar contexto.
 */
function isAuthApiPath(path: string): boolean {
  return path.startsWith("auth/");
}

/**
 * Prefijos SIN contexto activo (además de `auth/*`):
 * - `dealerships/wizard/*` y `workshops/wizard/*` — endpoints PÚBLICOS del
 *   wizard de invitación (onboarding de concesionaria Y de taller, D-106). Un
 *   contexto DEALERSHIP/WORKSHOP stale NO debe inyectarse en una operación
 *   pública de claim/validación.
 * - `admin/*` — workspace admin de plataforma (workspace PLATFORM); el
 *   contexto operativo del usuario no aplica a estas operaciones.
 * - `vehicle-claims/public/*` — API PÚBLICA de reclamo (F-1, ruta
 *   `/reclamo/[token]`): el visitante no tiene contexto activo y un WORKSHOP
 *   stale no debe inyectarse en la verificación pública (idéntico al prefijo
 *   público de los wizards).
 *
 * Extiende la exclusión existente de `auth/*` (RF-3).
 */
function isContextFreePath(path: string): boolean {
  return (
    isAuthApiPath(path) ||
    path.startsWith("dealerships/wizard/") ||
    path.startsWith("workshops/wizard/") ||
    path.startsWith("users/wizard/") ||
    path.startsWith("admin/") ||
    path.startsWith("vehicle-claims/public/")
  );
}

/**
 * 403 global (RBAC): se notifica y se revalida la sesión.
 * Se excluyen `auth/*` (un 403 de `/auth/me` generaría un loop de refresh)
 * y las APIs públicas de wizards/reclamo (no tienen sesión que revalidar).
 * `admin/*` SÍ se notifica: el workspace admin también tiene permisos.
 */
function shouldNotifyForbidden(path: string): boolean {
  return (
    !isAuthApiPath(path) &&
    !path.startsWith("dealerships/wizard/") &&
    !path.startsWith("workshops/wizard/") &&
    !path.startsWith("users/wizard/") &&
    !path.startsWith("vehicle-claims/public/")
  );
}

/** Inyecta los headers de contexto si hay taller/concesionaria seleccionado y NO es auth/* ni público. */
function injectActiveContextHeaders({ request }: { request: Request }): void {
  const context = getActiveContext();
  if (!context) {
    return;
  }
  if (isContextFreePath(apiRelativePath(request.url))) {
    return;
  }
  request.headers.set("X-Context-Type", context.type);
  const contextId =
    context.type === "WORKSHOP" ? context.workshopId : context.dealershipId;
  request.headers.set("X-Context-Id", contextId);
}

// ---------------------------------------------------------------------------
// Base API client — credentials: include for HttpOnly cookie auth (D-001)
// ---------------------------------------------------------------------------

let isRefreshing = false;
let refreshPromise: Promise<void> | null = null;

/**
 * Timeout para endpoints de upload (multipart). El global (10s) está pensado
 * para requests JSON chicas; un upload incluye la transferencia del archivo
 * + re-encode sharp + PutObject a R2/B2, y en conexiones lentas o storage
 * degradado puede superar 10s → ky abortaría con TimeoutError (sin status
 * HTTP, indistinguible de un fallo de red en UI). 30s cubre el caso real con
 * margen sin dejar requests colgadas indefinidamente.
 */
const UPLOAD_TIMEOUT_MS = 30_000;

export const api = ky.create({
  prefix: API_BASE_URL,
  timeout: 10_000,
  credentials: "include",
  retry: { limit: 1, statusCodes: [401] },
  hooks: {
    beforeRequest: [
      // F-020 / RF-3: contexto activo por headers (no aplica a auth/*).
      // Consignación (D-TL-12): DEALERSHIP también inyecta headers.
      (hookArg) => {
        injectActiveContextHeaders(hookArg);
      },
    ],
    afterResponse: [
      // RBAC: cualquier 403 dispara aviso + revalidación de permisos.
      // El hook recibe un CLON de la response: leer solo `status` es seguro.
      ({ request, response }) => {
        if (response.status !== 403) return;
        const path = apiRelativePath(request.url);
        if (shouldNotifyForbidden(path)) emitForbidden(path);
      },
    ],
    beforeRetry: [
      async ({ error, retryCount }) => {
        // Solo los 401 se resuelven acá. Otros errores reintentables (red)
        // conservan el corte previo.
        if (!isHTTPError(error) || error.response.status !== 401) {
          return ky.stop;
        }

        // Segundo 401 (retry ya consumido): se RELANZA el error original.
        // `ky.stop` resolvería la promesa con `undefined` y el caller
        // recibiría un TypeError al parsear la respuesta.
        if (retryCount !== 1) {
          throw error;
        }

        // Contrato backend (D-025): AUTH_REQUIRED = no hay artefacto de
        // sesión alguno; SESSION_INVALID = el usuario ya no existe. Ninguno
        // se recupera con POST /auth/refresh → cortar acá.
        // Se RELANZA el 401 original (no `ky.stop`): en ky 2 `stop` resuelve
        // la promesa con undefined en vez de rechazar, y los callers esperan
        // el HTTPError. ACCESS_TOKEN_EXPIRED (o un code desconocido) sigue al
        // refresh: puede haber refresh cookie válida.
        const errorCode = normalizeErrorBody(error).code;
        if (
          errorCode === "AUTH_REQUIRED" ||
          errorCode === "SESSION_INVALID"
        ) {
          throw error;
        }

        // Skip refresh for public auth endpoints
        const relativePath = apiRelativePath(error.request.url);
        const publicEndpoints = [
          "auth/login",
          "auth/refresh",
          "auth/logout",
          "auth/forgot-password",
          "auth/reset-password",
          "auth/reset-password/validate",
          "auth/register",
          "auth/verify-email",
        ];
        if (publicEndpoints.some((ep) => relativePath.startsWith(ep))) {
          // No refrescar. Se RELANZA el 401 (no `ky.stop`: resolvería
          // undefined y rompería el contrato del caller, p. ej.
          // validateResetToken 401 → { valid: false }).
          throw error;
        }
        // Wizard público de invitación (onboarding de concesionaria y de
        // taller, D-106): el GET de validación es PÚBLICO y NUNCA debe
        // disparar el refresh 401 (contrato: token inválido/vencido/usado →
        // 404/400/409, jamás 401). El claim POST (auth opcional por cookie)
        // sí puede devolver 401 AUTH_REQUIRED y en ese caso el refresh sí
        // corresponde.
        const isInvitationPreviewGet =
          error.request.method === "GET" &&
          (relativePath.startsWith("dealerships/wizard/invitations") ||
            relativePath.startsWith("workshops/wizard/invitations") ||
            relativePath.startsWith("users/wizard/invitations"));
        if (isInvitationPreviewGet) {
          throw error;
        }
        // Reclamo de vehículo — API pública (F-1): los GET (bootstrap y
        // challenge) son PÚBLICOS y jamás devuelven 401 (invalid/expired →
        // 404/410). No deben disparar el refresh 401. El POST commit SÍ
        // puede devolver 401 AUTH_REQUIRED (requiere sesión) o
        // TICKET_EXPIRED; en ese caso el refresh corresponde.
        const isPublicClaimGet =
          error.request.method === "GET" &&
          relativePath.startsWith("vehicle-claims/public/");
        if (isPublicClaimGet) {
          throw error;
        }

        // Coordinate concurrent refreshes — only one refresh at a time
        if (isRefreshing && refreshPromise) {
          try {
            await refreshPromise;
          } catch {
            // El refresh compartido falló: todos los waiters propagan el
            // 401 original (mismo contrato que el owner).
            throw error;
          }
          return; // Continue retry with updated cookies
        }

        isRefreshing = true;
        refreshPromise = api
          .post("auth/refresh")
          .then((response) => {
            // Defensa: si un hook corta el flujo con `ky.stop`, ky resuelve
            // con `undefined` en vez de rechazar. Un refresh sin respuesta
            // NUNCA es éxito: se rechaza con el 401 original.
            if (!response) {
              throw error;
            }
          })
          .catch((refreshError: unknown) => {
            // Refresh failed → propagate error to stop retry
            throw refreshError;
          })
          .finally(() => {
            isRefreshing = false;
            refreshPromise = null;
          });

        try {
          await refreshPromise;
        } catch {
          // Refresh failed → sesión perdida. Se limpia el contexto activo
          // (memoria + sessionStorage, D-021) para que el próximo login no
          // herede un WORKSHOP/DEALERSHIP stale (ContextResolver → 403).
          // `clearSession` del AuthProvider cubre el logout explícito; este es
          // el otro camino en que la sesión deja de existir sin pasar por él.
          clearActiveContext();
          // Throw original 401 so ky stops and caller gets error.
          throw error;
        }
        // Refresh succeeded → continue with retry (new cookies in browser jar)
      },
    ],
  },
});

// ---------------------------------------------------------------------------
// Shared error mapping — HTTPError → { status, message, code }
// Used so the UI can read API errors without importing ky internals.
// ---------------------------------------------------------------------------

/**
 * ky 2.x consume el body HTTP al poblar `error.data`; por eso `error.response
 * .json()` / `.text()` lanzan "Body has already been read". Este helper lee
 * `error.data` y lo normaliza al shape de UI `{ message?, code? }`:
 * - string (body text/plain) → `{ message }`.
 * - objeto → `message` string, o array de mensajes (validación NestJS) unido
 *   con espacio; `code` solo si es string.
 * - `undefined` / vacío / no parseable → `{}`.
 */
function normalizeErrorBody(error: HTTPError): {
  message?: string;
  code?: string;
  errors?: Record<string, unknown>;
} {
  const data: unknown = error.data;

  if (typeof data === "string") {
    const message = data.trim();
    return message ? { message } : {};
  }

  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    const normalized: {
      message?: string;
      code?: string;
      errors?: Record<string, unknown>;
    } = {};

    if (typeof record.message === "string") {
      normalized.message = record.message;
    } else if (Array.isArray(record.message)) {
      const message = record.message
        .filter((item): item is string => typeof item === "string")
        .join(" ");
      if (message) {
        normalized.message = message;
      }
    }

    if (typeof record.code === "string") {
      normalized.code = record.code;
    }

    if (record.errors && typeof record.errors === "object") {
      normalized.errors = record.errors as Record<string, unknown>;
    }

    return normalized;
  }

  return {};
}

async function toApiError(error: unknown): Promise<never> {
  if (isHTTPError(error)) {
    throw {
      status: error.response.status,
      ...normalizeErrorBody(error),
    };
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Auth API methods
// ---------------------------------------------------------------------------

export interface LoginResponse {
  /**
   * Login body `{ user }` per contract — but the frontend does NOT rely on it.
   * Session data is always loaded via GET /auth/me (spec: RF-2).
   */
  user: unknown;
}

export const authApi = {
  login: (email: string, password: string) =>
    api
      .post("auth/login", { json: { email, password } })
      .json<LoginResponse>()
      .catch(toApiError),

  logout: () =>
    api
      .post("auth/logout")
      .json<{ message: string }>()
      .catch(toApiError)
      // F-020 / RF-3: el logout SIEMPRE resetea el contexto a null (PERSONAL),
      // incluso si la API falla — un workshopId/dealershipId stale rompería el
      // próximo login (ContextResolver, D-020 / D-TL-12).
      .finally(() => clearActiveContext()),

  /**
   * POST /auth/stop-impersonate — termina la impersonación activa: el
   * backend re-firma un token de ADMIN fresco (cookie access_token httpOnly)
   * y devuelve `{ success: true }`.
   * 403 si la sesión actual no es una impersonación; 404 si la sesión de
   * impersonación ya no existe (p. ej. expiró y fue eliminada).
   */
  stopImpersonate: () =>
    api
      .post("auth/stop-impersonate")
      .json<{ success: boolean }>()
      .catch(toApiError),

  me: () => api.get("auth/me").json<SessionUser>().catch(toApiError),

  register: (data: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    /** Celular obligatorio (D-173): par área/número, país fijo +54. */
    phone: { areaCode: string; nationalNumber: string };
  }) =>
    api
      .post("auth/register", { json: data })
      .json<{ message: string }>()
      .catch(toApiError),

  verifyEmail: (token: string) =>
    api
      .get("auth/verify-email", { searchParams: { token } })
      .text()
      .catch(toApiError),

  forgotPassword: (email: string) =>
    api
      .post("auth/forgot-password", { json: { email } })
      .json<{ message: string }>()
      .catch(toApiError),

  resetPassword: (token: string, password: string) =>
    api
      .post("auth/reset-password", { json: { token, password } })
      .json<{ message: string }>()
      .catch(toApiError),

  /**
   * GET /auth/reset-password/validate?token=<token> — valida el token de
   * restablecimiento SIN consumirlo (idempotente; puede llamarse al montar).
   *
   * Contrato:
   * - 200 → `{ valid: true }`
   * - 400 → formato inválido (envelope VALIDATION_ERROR) → `{ valid: false }`
   * - 401 → inexistente/usado/expirado (SESSION_EXPIRED) → `{ valid: false }`
   *   (NUNCA dispara refresh/logout: la ruta está en `publicEndpoints`.)
   * - 429 / 5xx / error de red → se propaga como error tipado `{ status, … }`
   *   (vía `toApiError`) para que la UI decida (p.ej. mostrar el form con
   *   aviso en vez de un falso "enlace inválido").
   */
  validateResetToken: async (
    token: string,
  ): Promise<{ valid: boolean }> => {
    try {
      return await api
        .get("auth/reset-password/validate", { searchParams: { token } })
        .json<{ valid: boolean }>();
    } catch (error) {
      if (isHTTPError(error)) {
        const status = error.response.status;
        if (status === 400 || status === 401) {
          return { valid: false };
        }
      }
      return toApiError(error);
    }
  },

  changePassword: (currentPassword: string, newPassword: string) =>
    api
      .post("auth/change-password", { json: { currentPassword, newPassword } })
      .json<{ message: string }>()
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// User API methods (Fase 2 — Alias, D-077/D-091)
// ---------------------------------------------------------------------------

export interface MyAlias {
  alias: string | null;
  lastAliasChangedAt: string | null;
  nextChangeAllowedAt: string | null;
}

/** Respuesta 200 de PATCH /users/me (self-service). */
export interface MyProfile {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  phoneAreaCode: string;
  phoneNationalNumber: string;
}

export const usersApi = {
  /** GET /users/me/alias → alias actual + cooldown info. */
  getMyAlias: () => api.get("users/me/alias").json<MyAlias>().catch(toApiError),

  /**
   * PATCH /users/me/alias → establece, cambia o elimina (null) el alias.
   * 409s: cooldown 15d / transferencia pendiente / alias en uso.
   */
  updateMyAlias: (alias: string | null) =>
    api
      .patch("users/me/alias", { json: { alias } })
      .json<MyAlias>()
      .catch(toApiError),

  /**
   * PATCH /users/me → self-service: nombre, apellido y celular.
   * `phone`: ausente = no toca; null (o ambos vacíos) = quita; par área+número
   * (≥2 dígitos tras strip de no-dígitos, país fijo +54) = E.164.
   * 400: "Ingresá un celular válido (código de área y número)".
   */
  updateMyProfile: (input: {
    firstName?: string;
    lastName?: string;
    phone?: { areaCode?: string; nationalNumber?: string } | null;
  }) => api.patch("users/me", { json: input }).json<MyProfile>().catch(toApiError),

  /**
   * PATCH /users/me/tour-complete → marca un tour específico como visto.
   * Body: { tourId: 'onboarding' | 'branch' | 'profile' | 'specialty' | 'careEpisode' }.
   * El flag correspondiente persiste en BD.
   */
  completeTour: (tourId: string) =>
    api
      .patch("users/me/tour-complete", { json: { tourId } })
      .json<{
        hasSeenOnboarding: boolean;
        hasSeenBranchTour: boolean;
        hasSeenProfileTour: boolean;
        hasSeenSpecialtyTour: boolean;
        hasSeenCareEpisodeTour: boolean;
      }>()
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// Vehicle API methods
//
// Contexto: los headers `X-Context-Type`/`X-Context-Id` SÍ se inyectan en
// las llamadas a vehicles cuando hay contexto activo (`injectActiveContextHeaders`
// no excluye `vehicles/*`; solo excluye auth/wizard/admin). En PERSONAL no
// se envía ningún header y el backend defaultea a PERSONAL (D-035). Con
// DEALERSHIP activo el alta de 0 km queda a nombre de la concesionaria
// (D-07).
// ---------------------------------------------------------------------------

export interface VehicleApiError {
  status?: number;
  message?: string;
  code?: string;
}

export const vehicleApi = {
  listVehicles: ({
    page = 1,
    limit = 20,
    q,
  }: { page?: number; limit?: number; q?: string } = {}) =>
    api
      .get("vehicles", {
        searchParams: { page, limit, ...(q ? { q } : {}) },
      })
      .json<VehicleListResponse>()
      .catch(toApiError),

  registerVehicle: (input: RegisterVehicleInput) =>
    api.post("vehicles", { json: input }).json<Vehicle>().catch(toApiError),

  /**
   * F-011: GET /api/vehicles/:id → VehicleResponseDto (denormalized).
   * Used to prefill the edit form (RF-5).
   */
  getVehicle: (id: string) =>
    api.get(`vehicles/${id}`).json<Vehicle>().catch(toApiError),

  /**
   * F-011: PATCH /api/vehicles/:id → VehicleResponseDto.
   * Partial body (D-040); responds 403 (non-owner) / 404 / 409 (duplicates).
   */
  updateVehicle: (id: string, input: UpdateVehicleInput) =>
    api
      .patch(`vehicles/${id}`, { json: input })
      .json<Vehicle>()
      .catch(toApiError),

  /**
   * D-03 (Gap 1): POST /api/vehicles/:id/vin-correction → audited VIN fix.
   *
   * The backend command (Bloque B) is NOT deployed yet; the UI keeps this
   * action behind `VIN_CORRECTION_ENABLED` (see `@/lib/feature-flags`).
   * Contract: `{ vin, reason }` (reason is required for the audit log).
   */
  correctVin: (id: string, input: CorrectVinInput) =>
    api
      .post(`vehicles/${id}/vin-correction`, { json: input })
      .json<Vehicle>()
      .catch(toApiError),

  listBrands: () =>
    api.get("vehicle-brands").json<VehicleBrand[]>().catch(toApiError),

  listModels: (brandId: string) =>
    api
      .get("vehicle-models", { searchParams: { brandId } })
      .json<VehicleModel[]>()
      .catch(toApiError),

  listVersions: (modelId: string) =>
    api
      .get("vehicle-versions", { searchParams: { modelId } })
      .json<VehicleVersion[]>()
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // F-013 — Photos (D-048: reads via assertVehicleAccess, writes via assertVehicleOwned)
  // -----------------------------------------------------------------------

  /** GET vehicles/:id/photos?signed=true → photos with signed R2 URLs. */
  listPhotos: (vehicleId: string) =>
    api
      .get(`vehicles/${vehicleId}/photos`, {
        searchParams: { signed: "true" },
      })
      .json<VehiclePhoto[]>()
      .catch(toApiError),

  /**
   * GET vehicles/:id/photos/:photoId?signed=true → signed URL individual.
   * Usado para refetch bajo demanda cuando la URL batch expiró (el visor
   * no debe mostrar media con la URL vencida).
   */
  getPhotoSignedUrl: (vehicleId: string, photoId: string) =>
    api
      .get(`vehicles/${vehicleId}/photos/${photoId}`, {
        searchParams: { signed: "true" },
      })
      .json<{ url: string; expiresAt: string }>()
      .catch(toApiError),

  /** POST vehicles/:id/photos (multipart, field: file). Returns the new photo. */
  uploadPhoto: (
    vehicleId: string,
    file: File,
    onProgress?: (percent: number) => void,
  ) => {
    const formData = new FormData();
    formData.append("file", file);
    return api
      .post(`vehicles/${vehicleId}/photos`, {
        body: formData,
        timeout: UPLOAD_TIMEOUT_MS,
        onUploadProgress: onProgress
          ? (event) => onProgress(Math.round(event.percent * 100))
          : undefined,
      })
      .json<VehiclePhoto>()
      .catch(toApiError);
  },

  /** PATCH vehicles/:id/photos/:photoId/primary → set photo as primary. */
  setPrimaryPhoto: (vehicleId: string, photoId: string) =>
    api
      .patch(`vehicles/${vehicleId}/photos/${photoId}/primary`)
      .json<VehiclePhoto>()
      .catch(toApiError),

  /** DELETE vehicles/:id/photos/:photoId → delete photo + R2 object. */
  deletePhoto: (vehicleId: string, photoId: string) =>
    api
      .delete(`vehicles/${vehicleId}/photos/${photoId}`)
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // F-013 — Documents (D-048: reads via assertVehicleAccess, writes via assertVehicleOwned)
  // -----------------------------------------------------------------------

  /** GET vehicles/:id/documents?signed=true → documents with signed R2 URLs. */
  listDocuments: (vehicleId: string) =>
    api
      .get(`vehicles/${vehicleId}/documents`, {
        searchParams: { signed: "true" },
      })
      .json<VehicleDocument[]>()
      .catch(toApiError),

  /**
   * GET vehicles/:id/documents/:docId?signed=true → signed URL individual
   * ({ url, expiresAt }). Refetch bajo demanda cuando la URL batch expiró.
   */
  getDocumentSignedUrl: (vehicleId: string, docId: string) =>
    api
      .get(`vehicles/${vehicleId}/documents/${docId}`, {
        searchParams: { signed: "true" },
      })
      .json<{ url: string; expiresAt: string }>()
      .catch(toApiError),

  /**
   * GET vehicles/documents/types → catálogo estático de tipos de documento
   * vehicular (`{ value, label }[]`, hoy solo VTV). Contrato aditivo del
   * backend; se consume con staleTime largo (CATALOG_STALE_TIME).
   */
  getDocumentTypes: () =>
    api
      .get("vehicles/documents/types")
      .json<VehicleDocumentTypeOption[]>()
      .catch(toApiError),

  /**
   * POST vehicles/:id/documents (multipart, field: file + name + documentType + expiresAt?).
   * Returns the new document.
   */
  uploadDocument: (
    vehicleId: string,
    file: File,
    dto: { name: string; documentType: string; expiresAt?: string },
  ) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", dto.name);
    formData.append("documentType", dto.documentType);
    if (dto.expiresAt) formData.append("expiresAt", dto.expiresAt);
    return api
      .post(`vehicles/${vehicleId}/documents`, {
        body: formData,
        timeout: UPLOAD_TIMEOUT_MS,
      })
      .json<VehicleDocument>()
      .catch(toApiError);
  },

  /** PATCH vehicles/:id/documents/:docId → update document metadata (no file replacement). */
  updateDocument: (
    vehicleId: string,
    docId: string,
    dto: {
      name?: string;
      documentType?: string;
      expiresAt?: string | null;
    },
  ) =>
    api
      .patch(`vehicles/${vehicleId}/documents/${docId}`, { json: dto })
      .json<VehicleDocument>()
      .catch(toApiError),

  /** DELETE vehicles/:id/documents/:docId → delete document + R2 object. */
  deleteDocument: (vehicleId: string, docId: string) =>
    api
      .delete(`vehicles/${vehicleId}/documents/${docId}`)
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // F-013 — Mileage (D-048: write via assertVehicleOwned)
  // -----------------------------------------------------------------------

  /**
   * POST vehicles/:id/mileage → record mileage (monotonic read-back).
   *
   * D-11 (Gap 1): the payload is `{ mileage, notes? }`. The backend derives
   * `source`/`recordedBy` from the active context (dealer vs owner) — sending
   * `source` from the client is no longer part of the contract.
   */
  recordMileage: (
    vehicleId: string,
    dto: { mileage: number; notes?: string },
  ) =>
    api
      .post(`vehicles/${vehicleId}/mileage`, { json: dto })
      .json<VehicleMileage>()
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // F-014 — Vehicle history / timeline (GET :id/history, read-only)
  // -----------------------------------------------------------------------

  /**
   * GET vehicles/:id/history?page&limit → 4 fuentes paginadas
   * (`{ transfers, mileages, ownerships, careEpisodes }`, cada una
   * `{ data, meta }`). La misma página aplica a las cuatro (F-014 / D-052).
   */
  getVehicleHistory: (
    vehicleId: string,
    { page = 1, limit = 20 }: PageQuery = {},
  ) =>
    api
      .get(`vehicles/${vehicleId}/history`, {
        searchParams: { page, limit },
      })
      .json<VehicleHistoryRawResponse>()
      .then(
        (raw): VehicleHistoryResponse => ({
          transfers: toPage(raw.transfers),
          mileages: toPage(raw.mileages),
          ownerships: toPage(raw.ownerships),
          careEpisodes: toPage(raw.careEpisodes),
        }),
      )
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Fase 1 — Panel de transferencias (D-078)
  //
  // Contrato objetivo: fromUser/toUser SIMÉTRICOS sin email (PII), con
  // `vehicle` desnormalizado. Si el backend aún expone la forma legacy
  // (solo un lado con email), el tipado tolerante + transferUserLabel hacen
  // que la UI no muestre PII ni dependa del lado presente.
  // -----------------------------------------------------------------------

  /** GET vehicles/transfers/incoming?page&limit → transferencias dirigidas al usuario actual. */
  listIncomingTransfers: ({ page = 1, limit = 20 }: PageQuery = {}) =>
    api
      .get("vehicles/transfers/incoming", { searchParams: { page, limit } })
      .json<VehicleTransfersResponse | VehicleTransferListItem[]>()
      .then((res) => toPage(res))
      .catch(toApiError),

  /** GET vehicles/transfers/outgoing?page&limit → transferencias iniciadas por el usuario actual. */
  listOutgoingTransfers: ({ page = 1, limit = 20 }: PageQuery = {}) =>
    api
      .get("vehicles/transfers/outgoing", { searchParams: { page, limit } })
      .json<VehicleTransfersResponse | VehicleTransferListItem[]>()
      .then((res) => toPage(res))
      .catch(toApiError),

  /**
   * POST vehicles/:id/transfer → crea transferencia pendiente (D-078 RF-1).
   * Fase 4: el destinatario se identifica por email o alias.
   *
   * `confirmation: true` es obligatorio en el DTO del backend (`@Equals(true)`
   * + re-validación en el handler, mismo contrato que la aceptación por QR):
   * solo se envía tras el paso de resumen del diálogo. El tipo literal impide
   * que un caller lo omita o envíe `false` en compile-time.
   */
  transferVehicle: (
    vehicleId: string,
    dto: { recipient: TransferRecipient; notes?: string; confirmation: true },
  ) =>
    api
      .post(`vehicles/${vehicleId}/transfer`, { json: dto })
      .json<VehicleTransferRow>()
      .catch(toApiError),

  /**
   * POST vehicles/:id/transfer/preview → resumen read-only antes de confirmar:
   * destinatario (nombre/apellido/alias, SIN email) y vehículo desnormalizado.
   * No crea la solicitud ni envía email. Mismos errores que el alta (400
   * genérico anti-enumeración / self, 403 no titular, 404 vehículo) + throttle.
   */
  previewTransferRecipient: (
    vehicleId: string,
    dto: { recipient: TransferRecipient },
  ) =>
    api
      .post(`vehicles/${vehicleId}/transfer/preview`, { json: dto })
      .json<TransferPreview>()
      .catch(toApiError),

  /** PATCH vehicles/transfers/:id/accept → acepta y completa la transferencia. */
  acceptTransfer: (transferId: string) =>
    api
      .patch(`vehicles/transfers/${transferId}/accept`)
      .json<VehicleTransferRow>()
      .catch(toApiError),

  /** PATCH vehicles/transfers/:id/reject → rechaza la transferencia. */
  rejectTransfer: (transferId: string) =>
    api
      .patch(`vehicles/transfers/${transferId}/reject`)
      .json<VehicleTransferRow>()
      .catch(toApiError),

  /** PATCH vehicles/transfers/:id/cancel → cancela (solo el emisor). */
  cancelTransfer: (transferId: string) =>
    api
      .patch(`vehicles/transfers/${transferId}/cancel`)
      .json<VehicleTransferRow>()
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Fase 3 — QR de transferencia presencial/concesionaria (D-079..D-088)
  // -----------------------------------------------------------------------

  /** POST vehicles/:id/qr → genera QR de transferencia (owner-only). */
  generateTransferQr: (
    vehicleId: string,
    dto: { source: "presencial" | "concesionaria" },
  ) =>
    api
      .post(`vehicles/${vehicleId}/qr`, { json: dto })
      .json<GeneratedTransferQr>()
      .catch(toApiError),

  // -------------------------------------------------------------------------
  // Milestone consignación (D-104/D-105, spec §8). Same QR machinery; the
  // purpose (take/sale/return) is resolved server-side and echoed back.
  // -------------------------------------------------------------------------

  /**
   * POST vehicles/:id/consignment/take-qr → QR de TOMA (purpose: take, D-104).
   * Lo genera el vendedor (owner) y lo escanea un miembro de la concesionaria
   * (contexto DEALERSHIP). `schedule`:
   * - `immediate` → presencial 1h (RB-11);
   * - `pickup`    → retiro diferido 48h (la agencia escanea al llegar el auto).
   */
  generateConsignmentTakeQr: (
    vehicleId: string,
    dto: { schedule: "immediate" | "pickup" },
  ) =>
    api
      .post(`vehicles/${vehicleId}/consignment/take-qr`, { json: dto })
      .json<GeneratedTransferQr>()
      .catch(toApiError),

  /**
   * POST vehicles/:id/consignment/return-qr → QR inverso de DEVOLUCIÓN
   * (purpose: return, D-105). Lo genera la concesionaria (titular intermedio,
   * contexto DEALERSHIP); el vendedor original lo escanea y acepta.
   */
  generateConsignmentReturnQr: (vehicleId: string) =>
    api
      .post(`vehicles/${vehicleId}/consignment/return-qr`)
      .json<GeneratedTransferQr>()
      .catch(toApiError),

  /** GET vehicles/transfer/qr/:token → preview antes de aceptar. */
  previewTransferQr: (token: string) =>
    api
      .get(`vehicles/transfer/qr/${token}`)
      .json<TransferQrPreview>()
      .catch(toApiError),

  /** POST vehicles/transfer/qr/:token/accept → acepta (one-shot, body { confirmation: true }). */
  acceptTransferQr: (token: string) =>
    api
      .post(`vehicles/transfer/qr/${token}/accept`, {
        json: { confirmation: true },
      })
      .json<TransferQrAcceptResult>()
      .catch(toApiError),

  /** DELETE vehicles/:id/qr → revoca el QR pendiente (owner-only, idempotente). */
  revokeTransferQr: (vehicleId: string) =>
    api
      .delete(`vehicles/${vehicleId}/qr`)
      .json<TransferQrRevokeResult>()
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// CareEpisode API methods (F-020)
//
// WORKSHOP-only: requieren contexto activo de taller (headers inyectados por
// `injectActiveContextHeaders`). En PERSONAL el backend responde 403
// (D-024 A2). El lookup NO va en vehicles — vive en `care-episodes` (foot-gun
// `:id` evitado por diseño, F-012).
// ---------------------------------------------------------------------------

export const careEpisodeApi = {
  /** F-020 RF-2: busca vehículo por patente EXACTA (normalizada trim+uppercase, D-037/D-042). El celular del propietario viene como sugerencia con origen/fecha para precargar el check-in. */
  lookupVehicleByPlate: (plate: string) =>
    api
      .get("care-episodes/lookup", { searchParams: { plate } })
      .json<CareEpisodeLookupVehicle>()
      .catch(toApiError),

  /**
   * @deprecated F-020 RF-1 (endpoint viejo, recibe `vehicleId`).
   * El flujo vigente es `checkIn()` (B-2): recibe la patente y resuelve el
   * vehículo. Se conserva porque el endpoint sigue existiendo en backend.
   */
  createCareEpisode: (input: CreateCareEpisodeInput) =>
    api
      .post("care-episodes", { json: input })
      .json<CareEpisode>()
      .catch(toApiError),

  /**
   * B-2: POST /care-episodes/check-in → check-in unificado de taller.
   *
   * Recibe la PATENTE (no `vehicleId`): el backend reutiliza el vehículo si
   * existe o lo crea SIN titular, y devuelve `vehicleCreated` (fuente de
   * verdad del mensaje de éxito). Contexto WORKSHOP + permiso
   * `care-episode.create` (los headers los inyecta el cliente).
   */
  checkIn: (input: CheckInInput) =>
    api
      .post("care-episodes/check-in", { json: input })
      .json<CheckInResponse>()
      .catch(toApiError),

  /**
   * B-2: GET /care-episodes/service-types → catálogo del check-in filtrado por
   * las especialidades del taller. Sin especialidades devuelve todo el
   * catálogo + `onboardingRequired: true` (la UI avisa, no bloquea).
   */
  listServiceTypes: () =>
    api
      .get("care-episodes/service-types")
      .json<ServiceTypesResponse>()
      .catch(toApiError),

  // -------------------------------------------------------------------------
  // Iteración 2-2 — propietario + verificación por taller (spec 2-2 §6-§7)
  //
  // El inyector de contexto existente (auth/* excluido) NO cambia: la ruta
  // `/owner` opera en PERSONAL (sin headers → el backend exige ctx PERSONAL,
  // RF-1) y `verifications`/`:id/verify` operan en WORKSHOP (headers del
  // contexto activo, RF-4/RF-5). La ruta estática `verifications` convive con
  // `:id/verify` sin colisión (foot-gun F-012 documentado en la spec).
  // -------------------------------------------------------------------------

  /** Iteración 2-2 RF-1: POST /care-episodes/owner → 201 episodio source=OWNER (contexto PERSONAL). */
  createOwnerCareEpisode: (input: CreateOwnerCareEpisodeInput) =>
    api
      .post("care-episodes/owner", { json: input })
      .json<CareEpisode>()
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Iteración 2-4 — Evidencia del episodio (S1/S4/S5/S6)
  //
  // GET /care-episodes/:id  → detalle con proyección por actor (S1). La ruta
  // NO es workshop-only: PERSONAL con acceso al vehículo también la lee (el
  // 403 de acceso se traduce a 404 por ausencia de revelación).
  // POST /:id/attachments → evidencia del taller (S4), UN archivo por request
  // (FileInterceptor single 'files' — el lote se resuelve en el cliente
  // enviando secuencialmente, espejo de vehicleApi.uploadPhoto).
  // DELETE /:id/attachments/:attachmentId → void auditado (S5), body opcional
  // { removedReason } (obligatorio en los paths de auditoría del backend).
  // -----------------------------------------------------------------------

  /** S1: GET /care-episodes/:id (+?signed=true) → CareEpisodeDetailResponseDto. */
  getCareEpisodeDetail: (id: string, options: { signed?: boolean } = {}) =>
    api
      .get(`care-episodes/${encodeURIComponent(id)}`, {
        searchParams: options.signed ? { signed: "true" } : {},
      })
      .json<CareEpisodeDetail>()
      .catch(toApiError),

  /**
   * S4: POST /care-episodes/:id/attachments — adjunta UNA imagen de evidencia
   * (contexto WORKSHOP + permiso `care-episode.attach`). Multipart con campo
   * `files` (single), `phase` requerido y `caption` opcional.
   *
   * NO acepta callback de progreso A PROPÓSITO (regresión
   * ERR_ALPN_NEGOTIATION_FAILED): en ky, `onUploadProgress` reemplaza el body
   * por un ReadableStream con `duplex: 'half'`, y Chromium solo permite
   * streaming request bodies sobre HTTP/2 o HTTP/3 — sobre HTTP/1.1 la request
   * falla con `net::ERR_ALPN_NEGOTIATION_FAILED`. Mantener el body buffered
   * (el FormData tal cual). No reintroducir un parámetro de progreso.
   */
  uploadAttachment: (
    id: string,
    dto: {
      file: File;
      phase: Exclude<CareEpisodeAttachmentPhase, null>;
      caption?: string;
    },
  ) => {
    const formData = new FormData();
    formData.append("files", dto.file);
    formData.append("phase", dto.phase);
    if (dto.caption?.trim()) {
      formData.append("caption", dto.caption.trim());
    }
    return api
      .post(`care-episodes/${encodeURIComponent(id)}/attachments`, {
        body: formData,
        timeout: UPLOAD_TIMEOUT_MS,
      })
      .json<CareEpisodeAttachment>()
      .catch(toApiError);
  },

  /** S5: DELETE /care-episodes/:id/attachments/:attachmentId → 204 (void auditado). */
  deleteAttachment: (
    id: string,
    attachmentId: string,
    options: { removedReason?: RemovedAttachmentReason } = {},
  ) =>
    api
      .delete(
        `care-episodes/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`,
        {
          ...(options.removedReason
            ? { json: { removedReason: options.removedReason } }
            : {}),
        },
      )
      .then(() => undefined as void)
      .catch(toApiError),

  /**
   * S6: POST /care-episodes/owner con multipart — crea el servicio del
   * propietario + evidencia opcional (máx. 5, captions index-matched,
   * phase=null → grupo General). El path JSON histórico (`createOwnerCareEpisode`)
   * queda intacto; esta ruta se usa cuando el form eligió archivos.
   *
   * NO acepta callback de progreso A PROPÓSITO (regresión
   * ERR_ALPN_NEGOTIATION_FAILED): ver la nota de `uploadAttachment` —
   * `onUploadProgress` fuerza un body streamed que rompe sobre HTTP/1.1.
   * No reintroducir un parámetro de progreso.
   */
  createOwnerCareEpisodeWithFiles: (
    input: CreateOwnerCareEpisodeInput,
    files: File[],
    captions?: string[],
  ) => {
    const formData = new FormData();
    formData.append("vehicleId", input.vehicleId);
    formData.append("title", input.title);
    formData.append("serviceDate", input.serviceDate);
    if (input.workshopId) formData.append("workshopId", input.workshopId);
    if (input.workshopName) formData.append("workshopName", input.workshopName);
    if (input.mileageIn !== undefined) {
      formData.append("mileageIn", String(input.mileageIn));
    }
    if (input.notes) formData.append("notes", input.notes);
    for (const file of files) {
      formData.append("files", file);
    }
    const safeCaptions = captions ?? [];
    for (const caption of safeCaptions) {
      formData.append("captions", caption);
    }
    return api
      .post("care-episodes/owner", {
        body: formData,
        timeout: UPLOAD_TIMEOUT_MS,
      })
      .json<CreateOwnerCareEpisodeResult>()
      .catch(toApiError);
  },

  /** Iteración 2-2 RF-4: GET /care-episodes/verifications → cola del taller (contexto WORKSHOP). */
  getCareEpisodeVerifications: () =>
    api
      .get("care-episodes/verifications")
      .json<CareEpisodeVerificationItem[]>()
      .catch(toApiError),

  /**
   * F-023 RF-1: GET /care-episodes → listado paginado del taller del contexto
   * WORKSHOP (sin PII). Filtro único por patente `q` (D-F023-1a).
   * D-213: `signed: true` agrega de forma opt-in `vehicle.primaryPhoto`.
   */
  listCareEpisodes: ({
    page = 1,
    limit = 20,
    q,
    signed,
  }: {
    page?: number;
    limit?: number;
    q?: string;
    signed?: boolean;
  } = {}) =>
    api
      .get("care-episodes", {
        searchParams: {
          page,
          limit,
          ...(q ? { q } : {}),
          ...(signed ? { signed: "true" } : {}),
        },
      })
      .json<CareEpisodeListResponse>()
      .catch(toApiError),

  /** Iteración 2-2 RF-5: POST /care-episodes/:id/verify → 200 (contexto WORKSHOP; idempotente). */
  verifyCareEpisode: (id: string) =>
    api
      .post(`care-episodes/${id}/verify`)
      .json<CareEpisode>()
      .catch(toApiError),

  /**
   * Rechazo de verificación (diseño aprobado): POST /care-episodes/:id/reject
   * → 200 `{ id, verification: 'rejected', rejectedByMemberId, rejectedAt,
   * rejectionReason }`. Body `{ reason?: string }` opcional (≤500). Contexto
   * WORKSHOP. Errores: 403 (sin permiso / source=workshop), 404 (ajeno/
   * inexistente), 409 (ya verified u otro estado terminal).
   */
  rejectCareEpisode: (id: string, reason?: string) =>
    api
      .post(`care-episodes/${id}/reject`, { json: { reason } })
      .json<RejectCareEpisodeResult>()
      .catch(toApiError),

  /**
   * B-3: POST /care-episodes/:id/close → transición `open → delivered`
   * (contexto WORKSHOP + permiso `care-episode.close`; headers los inyecta
   * `injectActiveContextHeaders`). El body es EXACTAMENTE `CloseCareEpisodeInput`
   * — no se agregan campos (los tipos de atención son aditivos y el MVP no
   * envía `serviceTypeIds`: el check-in ya cargó ≥1).
   *
   * Errores: 403 (sin permiso/contexto), 404 (episodio ajeno), 409 (ya
   * cerrada), 400 (XOR del odómetro, `closeNotes`, foto `after` faltante,
   * egreso < ingreso). `mileageOut < máximo histórico` NO es error: viene en
   * `response.data.mileageOutlier`.
   */
  closeCareEpisode: (id: string, input: CloseCareEpisodeInput) =>
    api
      .post(`care-episodes/${id}/close`, { json: input })
      .json<CloseCareEpisodeResponse>()
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// Workshop API methods (F-020 — branches del taller para el check-in;
// DECISION-REGISTER PROD-001 — auto-servicio "Mi taller"; listado propio
// espejo de /dealerships/mine para /workshops)
//
// GET /workshops/:id (backend existente) exige membresía activa y devuelve las
// branches activas (sede primero). Sin ContextGuard: tolera los headers de
// contexto y valida por `userId` en el handler.
//
// Los writes (`PATCH /:id`, `POST /:id/branches`) ya existían en backend con
// permisos seedeados al rol `owner` (`workshop.update`, `workshop.branch.create`)
// y hasta ahora no se consumían: el dueño del taller no tenía forma de mantener
// sus datos ni de crear la primera sucursal.
//
// `POST /:id/branches/:branchId/hours` (`workshop.hours.set`) NO se expone acá a
// propósito: existe un setter pero no un getter de horarios, y escribir sin
// poder leer preclude sobrescribir a ciegas. Se agrega junto con el resto del
// CRUD de sucursales, cuando exista el endpoint de lectura (`BE-002`).
// ---------------------------------------------------------------------------

export const workshopApi = {
  /**
   * GET /workshops → talleres del usuario con membresía activa (envelope
   * `{ data, meta }`, espejo de `GET /dealerships/mine`). El backend responde
   * 403 sin membresía activa (super_admin ve todos) — la UI refleja el estado,
   * nunca es frontera de seguridad.
   */
  listMine: () =>
    api.get("workshops").json<WorkshopListResponse>().catch(toApiError),

  /** GET /workshops/:id → WorkshopResponseDto (branches activas, sede primero). */
  getWorkshop: (id: string) =>
    api.get(`workshops/${id}`).json<WorkshopDetail>().catch(toApiError),

  /**
   * PATCH /workshops/:id → `UpdateWorkshopDto`.
   *
   * El handler devuelve la entidad `Workshop` **sin `branches` embebidas**: para
   * obtener la lista de sucursales hay que volver a llamar a `getWorkshop`.
   * Los campos opcionales aceptan `null` para limpiar el valor.
   */
  updateWorkshop: (id: string, input: UpdateWorkshopInput) =>
    api
      .patch(`workshops/${id}`, { json: input })
      .json<WorkshopDetail>()
      .catch(toApiError),

  /**
   * POST /workshops/:id/branches → `CreateBranchDto`. Crea una sucursal.
   * Devuelve la entidad `WorkshopBranch` creada.
   *
   * Es el camino que hoy falta por completo: sin él, un taller recién onboardeado
   * no puede registrar su primera atención (`/atenciones/nueva` exige al menos
   * una sucursal activa para habilitar el submit).
   */
  createBranch: (workshopId: string, input: CreateBranchInput) =>
    api
      .post(`workshops/${workshopId}/branches`, { json: input })
      .json<WorkshopBranch>()
      .catch(toApiError),

  /**
   * PATCH /workshops/:id/branches/:branchId → `UpdateBranchDto`.
   * Edita los datos de una sucursal existente (`workshop.branch.update`:
   * owner del taller o super_admin). Devuelve la entidad actualizada.
   */
  updateBranch: (
    workshopId: string,
    branchId: string,
    input: UpdateBranchInput,
  ) =>
    api
      .patch(`workshops/${workshopId}/branches/${branchId}`, { json: input })
      .json<WorkshopBranch>()
      .catch(toApiError),

  // -------------------------------------------------------------------------
  // Lecturas del contexto MIEMBRO (Fase 0/1 del detalle de taller).
  //
  // Los tres endpoints YA existen en backend y exigen, además de membresía
  // activa, un permiso del rol del taller:
  // - GET /workshops/:id/members     → `member.list`
  // - GET /workshops/:id/invitations → `member.invitation.list`
  // - GET /workshops/:id/roles       → `workshop.roles.list`
  //
  // ContextGuard valida que el taller del path coincida con el contexto activo
  // (los headers `X-Context-*` los inyecta `injectActiveContextHeaders` en la
  // capa base: no se duplican acá).
  //
  // SIN mutaciones en esta fase (invitar/editar rol/quitar miembro quedan
  // fuera de alcance).
  // -------------------------------------------------------------------------

  /** GET /workshops/:id/members → miembros no inactivos (`member.list`). */
  listMembers: (workshopId: string) =>
    api
      .get(`workshops/${workshopId}/members`)
      .json<WorkshopMember[]>()
      .catch(toApiError),

  /**
   * GET /workshops/:id/invitations → invitaciones del taller
   * (`member.invitation.list`). El listado NO incluye `token` (se entrega una
   * sola vez al crear): la UI no lo muestra ni lo inventa.
   */
  listInvitations: (workshopId: string) =>
    api
      .get(`workshops/${workshopId}/invitations`)
      .json<WorkshopInvitation[]>()
      .catch(toApiError),

  /**
   * GET /workshops/:id/roles → roles del taller con permisos incluidos
   * (`workshop.roles.list`). Es la única fuente real de `priority` accesible
   * a un miembro (GET /auth/me no la expone).
   */
  listRoles: (workshopId: string) =>
    api
      .get(`workshops/${workshopId}/roles`)
      .json<WorkshopRole[]>()
      .catch(toApiError),

  /**
   * GET /workshops/:id/permissions → catálogo ACOTADO de permisos asignables a
   * roles del taller (`workshop.roles.list`). El backend excluye los módulos de
   * plataforma (`admin`), ordena por module/code y valida el contexto WORKSHOP.
   */
  listAssignablePermissions: (workshopId: string) =>
    api
      .get(`workshops/${workshopId}/permissions`)
      .json<WorkshopAssignablePermission[]>()
      .catch(toApiError),

  /**
   * PATCH /workshops/:id/roles/:roleId → actualiza un rol del taller
   * (`workshop.roles.update`). Para roles `isSystem` el backend SOLO acepta
   * `permissionCodes`; la identidad (code/name/description/priority/isSystem)
   * se rechaza con 403. Para roles custom acepta name/description/priority/
   * permissionCodes. Ver `workshop-role-errors.ts` para 400/409.
   */
  updateWorkshopRole: (
    workshopId: string,
    roleId: string,
    input: { permissionCodes: string[] },
  ) =>
    api
      .patch(`workshops/${workshopId}/roles/${roleId}`, { json: input })
      .json<WorkshopRole>()
      .catch(toApiError),

  /** PATCH /workshops/:id/roles/:roleId para roles custom (Fase 3). */
  updateWorkshopRoleDetails: (
    workshopId: string,
    roleId: string,
    input: UpdateWorkshopRoleDetailsInput,
  ) =>
    api
      .patch(`workshops/${workshopId}/roles/${roleId}`, { json: input })
      .json<WorkshopRole>()
      .catch(toApiError),

  /** POST /workshops/:id/roles (`workshop.roles.create`). */
  createWorkshopRole: (workshopId: string, input: CreateWorkshopRoleInput) =>
    api
      .post(`workshops/${workshopId}/roles`, { json: input })
      .json<WorkshopRole>()
      .catch(toApiError),

  /** DELETE /workshops/:id/roles/:roleId (`workshop.roles.delete`). */
  deleteWorkshopRole: (workshopId: string, roleId: string) =>
    api
      .delete(`workshops/${workshopId}/roles/${roleId}`)
      .then(() => undefined)
      .catch(toApiError),

  /**
   * POST /workshops/:id/invitations (`member.invite`).
   * La respuesta incluye `token` una sola vez: la UI debe mostrarlo/copiarlo.
   */
  inviteWorkshopMember: (
    workshopId: string,
    input: InviteWorkshopMemberInput,
  ) =>
    api
      .post(`workshops/${workshopId}/invitations`, { json: input })
      .json<WorkshopInvitationCreated>()
      .catch(toApiError),

  /** PATCH /workshops/:id/members/:memberId/role (`member.role.update`). */
  updateWorkshopMemberRole: (
    workshopId: string,
    memberId: string,
    input: UpdateWorkshopMemberRoleInput,
  ) =>
    api
      .patch(`workshops/${workshopId}/members/${memberId}/role`, { json: input })
      .then(() => undefined)
      .catch(toApiError),

  /** DELETE /workshops/:id/members/:memberId (`member.remove`). */
  removeWorkshopMember: (workshopId: string, memberId: string) =>
    api
      .delete(`workshops/${workshopId}/members/${memberId}`)
      .then(() => undefined)
      .catch(toApiError),

  // -------------------------------------------------------------------------
  // Especialidades del taller (auto-servicio "Mi taller", pestaña
  // Especialidades). Cuatro endpoints YA existentes en backend:
  // - GET    /workshops/:id/specialties        → WorkshopGuard (cualquier
  //   miembro activo lee; sin permiso puntual).
  // - POST   /workshops/:id/specialties        {specialtyId} → alta;
  // - DELETE /workshops/:id/specialties/:id    → baja; ambos con
  //   `workshop.specialties.manage` (seedeado al rol `owner` del taller).
  // - GET    /specialties (PublicWorkshopController, `@Controller()` SIN
  //   prefijo `workshops` — verificado en backend) → catálogo público para
  //   el selector de alta. JwtAuthGuard: requiere sesión, no membresía.
  //
  // La API es por especialidad individual (POST/DELETE), no un upsert
  // batch: el multiselect de la UI sincroniza altas/bajas una a una.
  // -------------------------------------------------------------------------

  /** GET /workshops/:id/specialties → especialidades cargadas (WorkshopGuard). */
  listSpecialties: (workshopId: string) =>
    api
      .get(`workshops/${workshopId}/specialties`)
      .json<WorkshopSpecialty[]>()
      .catch(toApiError),

  /** GET /specialties → catálogo público de especialidades disponibles. */
  listSpecialtyCatalog: () =>
    api.get("specialties").json<WorkshopSpecialty[]>().catch(toApiError),

  /** POST /workshops/:id/specialties → alta (`workshop.specialties.manage`). */
  addSpecialty: (workshopId: string, specialtyId: string) =>
    api
      .post(`workshops/${workshopId}/specialties`, { json: { specialtyId } })
      .json<WorkshopSpecialty>()
      .catch(toApiError),

  /**
   * DELETE /workshops/:id/specialties/:specialtyId → baja
   * (`workshop.specialties.manage`). El handler no devuelve body: se
   * descarta la respuesta para no parsear un 200 vacío (mismo patrón que
   * `dealershipApi.removeMember`).
   */
  removeSpecialty: (workshopId: string, specialtyId: string) =>
    api
      .delete(`workshops/${workshopId}/specialties/${specialtyId}`)
      .then(() => undefined as void)
      .catch(toApiError),

  /**
   * Iteración 2-2 RF-3: búsqueda pública acotada de talleres para el
   * propietario (autenticado, SIN membresía). El debounce (≥2 chars) se
   * resuelve en la UI, no acá. Sin match → `[]`; `q` de 1 char → 400;
   * throttle 30/60s → 429.
   */
  /**
   * Iteración "Taller responsable" 3 — RF-8: catálogo público acotado y
   * PAGINADO de talleres activos (autenticado, SIN membresía), espejo de
   * `/workshops/search` pero con envelope `{ data, meta }` page-based para
   * carga incremental en el bottom sheet. PII mínima `{id, name, logoUrl?, city}`.
   * Sin `q` → catálogo completo (orden alfabético); `q` de 1 char → 400;
   * throttle 30/60s → 429. El debounce y la paginación se resuelven en la UI.
   */
  listCatalog: ({
    q,
    page = 1,
    limit = 10,
  }: { q?: string; page?: number; limit?: number } = {}) =>
    api
      .get("workshops/catalog", {
        searchParams: { page, limit, ...(q ? { q } : {}) },
      })
      .json<WorkshopCatalogResponse>()
      .catch(toApiError),

  searchWorkshops: (q: string) =>
    api
      .get("workshops/search", { searchParams: { q } })
      .json<WorkshopSearchResult[]>()
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// Dealership API methods (milestone consignación — D-102, spec §8)
//
// Módulo `dealerships` espejo de workshops. Los endpoints exigen membresía
// activa (o permisos por rol — RB-10) y el backend es la frontera de
// enforcement; la UI solo oculta/renderiza según contexto (AGENTS.md §22).
// ---------------------------------------------------------------------------

export const dealershipApi = {
  /** POST /dealerships → alta rápida (D-103): crea member dueño del user autenticado. */
  create: (input: CreateDealershipInput) =>
    api
      .post("dealerships", { json: input })
      .json<Dealership>()
      .catch(toApiError),

  /** GET /dealerships/mine → concesionarias del usuario (miembro). Envelope paginado `{ data, meta }`. */
  listMine: () =>
    api
      .get("dealerships/mine")
      .json<DealershipListResponse>()
      .catch(toApiError),

  /** GET /dealerships/:id → detalle (admin/miembro). */
  get: (id: string) =>
    api.get(`dealerships/${id}`).json<Dealership>().catch(toApiError),

  /** PATCH /dealerships/:id → editar perfil (admin). */
  update: (id: string, input: UpdateDealershipInput) =>
    api
      .patch(`dealerships/${id}`, { json: input })
      .json<Dealership>()
      .catch(toApiError),

  /** GET /dealerships/:id/vehicles?page&limit → vehículos en exhibición (panel). */
  listVehicles: (id: string, { page = 1, limit = 20 }: PageQuery = {}) =>
    api
      .get(`dealerships/${id}/vehicles`, { searchParams: { page, limit } })
      .json<DealershipExhibitionResponse | DealershipExhibitionVehicle[]>()
      .then((res) => toPage(res))
      .catch(toApiError),

  /** GET /dealerships/:id/members → miembros (espejo workshops). */
  listMembers: (id: string) =>
    api
      .get(`dealerships/${id}/members`)
      .json<DealershipMember[]>()
      .catch(toApiError),

  /** GET /dealerships/:id/roles → roles de la concesionaria (RB-10). */
  listRoles: (id: string) =>
    api
      .get(`dealerships/${id}/roles`)
      .json<DealershipRoleItem[]>()
      .catch(toApiError),

  /** POST /dealerships/:id/members → invitación por email + rol (patrón workshops, D-034). */
  inviteMember: (id: string, input: { email: string; roleId: string }) =>
    api
      .post(`dealerships/${id}/members`, { json: input })
      .json<DealershipInvitation>()
      .catch(toApiError),

  /** PATCH /dealerships/:id/members/:memberId/role → cambio de rol (admin). */
  updateMemberRole: (dealershipId: string, memberId: string, roleId: string) =>
    api
      .patch(`dealerships/${dealershipId}/members/${memberId}/role`, {
        json: { roleId },
      })
      .json<DealershipMember>()
      .catch(toApiError),

  /** DELETE /dealerships/:id/members/:memberId → quitar miembro (admin). */
  removeMember: (dealershipId: string, memberId: string) =>
    api
      .delete(`dealerships/${dealershipId}/members/${memberId}`)
      .then(() => undefined as void)
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// Invitation API (onboarding administrado — wizard público de concesionaria y
// de taller, D-106)
//
// Contrato backend congelado (espejo dealership/workshop):
// - GET  /dealerships/wizard/invitations/:token  (PÚBLICO)
// - POST /dealerships/wizard/claim               (PÚBLICO, auth opcional por
//   cookie; el body lleva TODO — cuenta + datos de la concesionaria — cuando
//   requiresRegister=true; NO se llama /auth/register desde el wizard).
// - GET  /workshops/wizard/invitations/:token   (PÚBLICO)
// - POST /workshops/wizard/claim                (PÚBLICO, auth opcional por
//   cookie; el name del taller NO es editable — el backend lo fija).
//
// El GET de validación está en la skip-list del refresh 401 (solo GET) y el
// prefijo `*/wizard/` no inyecta headers de contexto (público).
// ---------------------------------------------------------------------------

export const invitationApi = {
  /** GET /dealerships/wizard/invitations/:token → preview del claim. */
  getClaimPreview: (token: string) =>
    api
      .get(`dealerships/wizard/invitations/${encodeURIComponent(token)}`)
      .json<InvitationClaimPreview>()
      .catch(toApiError),

  /** POST /dealerships/wizard/claim → crea/activa la cuenta + activa la concesionaria. */
  claim: (input: InvitationClaimInput) =>
    api
      .post("dealerships/wizard/claim", { json: input })
      .json<InvitationClaimResult>()
      .catch(toApiError),

  /** GET /workshops/wizard/invitations/:token → preview del claim del taller. */
  getWorkshopClaimPreview: (token: string) =>
    api
      .get(`workshops/wizard/invitations/${encodeURIComponent(token)}`)
      .json<WorkshopClaimPreview>()
      .catch(toApiError),

  /** POST /workshops/wizard/claim → crea/activa la cuenta + activa el taller. */
  claimWorkshop: (input: WorkshopClaimPayload) =>
    api
      .post("workshops/wizard/claim", { json: input })
      .json<WorkshopClaimResult>()
      .catch(toApiError),

  /** GET /users/wizard/invitations/:token → preview del claim de usuario de plataforma (PÚBLICO). */
  getUserWizardPreview: (token: string) =>
    api
      .get(`users/wizard/invitations/${encodeURIComponent(token)}`)
      .json<UserWizardClaimPreview>()
      .catch(toApiError),

  /**
   * POST /users/wizard/claim → crea/activa la cuenta de plataforma.
   * IMPORTANTE: el body NUNCA lleva email (lo fija la invitación).
   */
  claimUser: (input: UserWizardClaimInput) =>
    api
      .post("users/wizard/claim", { json: input })
      .json<UserWizardClaimResult>()
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// Vehicle Claims API (F-1 página pública /reclamo/[token] + F-2 panel taller)
//
// Contrato backend congelado (api-follow-app src/modules/vehicle-claims):
// - GET  /vehicle-claims/public/:token                (PÚBLICO) → {status,canVerify}
// - GET  /vehicle-claims/public/:token/challenge      (PÚBLICO) → {factor,options}
// - POST /vehicle-claims/public/:token/verify         (PÚBLICO) → verified|manual_review
// - POST /vehicle-claims/public/:token/commit         (auth opcional) → claimed|manual_review
// - POST /vehicle-claims                              (taller) → create/reuse
// - GET  /vehicle-claims?page&limit&status            (taller) → data[] + meta.counts
// - GET  /vehicle-claims/:id                          (taller) → detail (+claimant)
// - POST /vehicle-claims/:id/approve|reject|revoke    (taller)
//
// TODAS las respuestas vienen envueltas en `{data}` (el listado agrega
// `meta`); los métodos desenvuelven el envoltorio para que el consumidor
// reciba el payload directo. El prefijo `vehicle-claims/public/` es
// context-free y sus GETs no disparan el refresh 401 (ver arriba).
// ---------------------------------------------------------------------------

export const vehicleClaimApi = {
  /** GET /vehicle-claims/public/:token → bootstrap del wizard (F-1). */
  getPublicClaim: (token: string) =>
    api
      .get(`vehicle-claims/public/${encodeURIComponent(token)}`)
      .json<{ data: PublicClaimBootstrap }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** GET /vehicle-claims/public/:token/challenge?licensePlate= → factor + opciones. */
  getClaimChallenge: (token: string, licensePlate: string) =>
    api
      .get(`vehicle-claims/public/${encodeURIComponent(token)}/challenge`, {
        searchParams: { licensePlate },
      })
      .json<{ data: ClaimChallenge }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** POST /vehicle-claims/public/:token/verify → ticket (20 min) o manual_review. */
  verifyClaim: (
    token: string,
    input: { licensePlate: string; vinLast4?: string; mileageRangeId?: string },
  ) =>
    api
      .post(`vehicle-claims/public/${encodeURIComponent(token)}/verify`, {
        json: input,
      })
      .json<{ data: VerifyClaimResult }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** POST /vehicle-claims/public/:token/commit → claimed o manual_review. */
  commitClaim: (token: string, ticket: string) =>
    api
      .post(`vehicle-claims/public/${encodeURIComponent(token)}/commit`, {
        json: { ticket },
      })
      .json<{ data: CommitClaimResult }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** POST /vehicle-claims → alta manual desde el panel (F-2). */
  createClaim: (input: {
    vehicleId: string;
    careEpisodeId?: string;
    ownerPhone?: string;
  }) =>
    api
      .post("vehicle-claims", { json: input })
      .json<{ data: WorkshopClaimCreateData }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** GET /vehicle-claims?page&limit&status → lista paginada (sin unwrap: trae `meta`). */
  listClaims: (
    params: { page?: number; limit?: number; status?: string } = {},
  ) =>
    api
      .get("vehicle-claims", {
        searchParams: {
          page: params.page ?? 1,
          limit: params.limit ?? 100,
          ...(params.status ? { status: params.status } : {}),
        },
      })
      .json<WorkshopClaimListResponse>()
      .catch(toApiError),

  /** GET /vehicle-claims/:id → detalle (+ claimant sólo con permiso review). */
  getClaim: (id: string) =>
    api
      .get(`vehicle-claims/${encodeURIComponent(id)}`)
      .json<{ data: WorkshopClaimDetail }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** POST /vehicle-claims/:id/approve → claimed (requiere claimant vinculado). */
  approveClaim: (id: string) =>
    api
      .post(`vehicle-claims/${encodeURIComponent(id)}/approve`)
      .json<{ data: WorkshopClaimReviewResult }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** POST /vehicle-claims/:id/reject → revoked (manual_review_rejected). */
  rejectClaim: (id: string) =>
    api
      .post(`vehicle-claims/${encodeURIComponent(id)}/reject`)
      .json<{ data: WorkshopClaimReviewResult }>()
      .then((body) => body.data)
      .catch(toApiError),

  /** POST /vehicle-claims/:id/revoke → revoked (motivo libre opcional de UI). */
  revokeClaim: (id: string, reason?: string) =>
    api
      .post(`vehicle-claims/${encodeURIComponent(id)}/revoke`, {
        json: reason ? { reason } : {},
      })
      .json<{ data: WorkshopClaimRevokeResult }>()
      .then((body) => body.data)
      .catch(toApiError),
};

// ---------------------------------------------------------------------------
// Admin API (workspace admin de plataforma — secciones concesionarias y
// talleres, D-106)
//
// Contrato backend congelado:
// - GET  /admin/dealerships?page&limit&status
// - POST /admin/dealerships { name, taxId?, ownerEmail }
// - POST /admin/dealerships/:id/invitations (reenvío de invitación)
// - GET  /admin/dealerships/:id (detalle admin)
// - PATCH /admin/dealerships/:id { identidad/contacto } (handoff PM P1/P7;
//   Fase 1 backend: ENDPOINT COMPROMETIDO, aún no implementado)
// - PATCH /admin/dealerships/:id/status { isActive } (P2/P3; Fase 1 backend:
//   ENDPOINT COMPROMETIDO, aún no implementado)
// - GET  /admin/workshops?page&limit&status
// - POST /admin/workshops { name, taxId?, ownerEmail }
// - POST /admin/workshops/:id/invitations (reenvío de invitación)
// - GET  /admin/workshops/:id (detalle admin)
// - PATCH /admin/workshops/:id/status { isActive }
//
// El prefijo `admin/` no inyecta headers de contexto (workspace PLATFORM).
// ---------------------------------------------------------------------------

/**
 * Deriva los códigos de permiso de un rol de tenant desde las filas puente
 * RolePermission que devuelve el backend (`permissions[].permission.code`).
 * Descarta asignaciones sin permiso o sin código y deduplica repetidos.
 */
function mapRolePermissionCodes(
  permissions: AdminEntityRoleItem["permissions"],
): string[] {
  const codes = (permissions ?? [])
    .map((assignment) => assignment.permission?.code)
    .filter((code): code is string => Boolean(code));
  return [...new Set(codes)];
}

export const adminApi = {
  /** GET /admin/dealerships → envelope paginado filtrable por status. */
  listDealerships: ({
    page = 1,
    limit = 10,
    status,
    q,
  }: {
    page?: number;
    limit?: number;
    status?: "pending_claim" | "active";
    /** Búsqueda por nombre/legalName/taxId (mín. 2 chars, 400 si menos). */
    q?: string;
  } = {}) =>
    api
      .get("admin/dealerships", {
        searchParams: {
          page,
          limit,
          ...(status ? { status } : {}),
          ...(q ? { q } : {}),
        },
      })
      .json<AdminDealershipListResponse>()
      .catch(toApiError),

  /** POST /admin/dealerships → alta administrada (pending_claim + invitación). */
  createDealership: (input: CreateAdminDealershipInput) =>
    api
      .post("admin/dealerships", { json: input })
      .json<CreateAdminDealershipResult>()
      .catch(toApiError),

  /** PUT /admin/dealerships/:id/invitations alias del reenvío (D-106). */
  resendInvitation: (dealershipId: string) =>
    api
      .post(`admin/dealerships/${dealershipId}/invitations`)
      .json<ResendInvitationResult>()
      .catch(toApiError),

  /** GET /admin/dealerships/:id → detalle admin (DealershipDetailAdminResponseDto). */
  getDealership: (dealershipId: string) =>
    api
      .get(`admin/dealerships/${encodeURIComponent(dealershipId)}`)
      .json<AdminDealershipDetail>()
      .catch(toApiError),

  /**
   * PATCH /admin/dealerships/:id → edición de identidad/contacto (P1).
   * PATCH parcial — solo campos modificados; devuelve el detalle actualizado
   * (P7). NOTA Fase 1 backend: endpoint comprometido en el handoff PM, aún no
   * implementado en el controller (404 hasta que se entregue).
   */
  updateDealership: (dealershipId: string, input: UpdateAdminDealershipInput) =>
    api
      .patch(`admin/dealerships/${encodeURIComponent(dealershipId)}`, {
        json: input,
      })
      .json<AdminDealershipDetail>()
      .catch(toApiError),

  /**
   * PATCH /admin/dealerships/:id/status → habilitar/deshabilitar (P2, permiso
   * P3). Devuelve el detalle actualizado (P7). NOTA Fase 1 backend: endpoint
   * comprometido en el handoff PM, aún no implementado en el controller.
   */
  updateDealershipStatus: (
    dealershipId: string,
    input: UpdateAdminDealershipStatusInput,
  ) =>
    api
      .patch(`admin/dealerships/${encodeURIComponent(dealershipId)}/status`, {
        json: input,
      })
      .json<AdminDealershipDetail>()
      .catch(toApiError),

  /** GET /admin/workshops → envelope paginado filtrable por status. */
  listWorkshops: ({
    page = 1,
    limit = 10,
    status,
    q,
  }: {
    page?: number;
    limit?: number;
    status?: "pending_claim" | "active";
    /** Búsqueda por nombre/legalName/taxId (mín. 2 chars, 400 si menos). */
    q?: string;
  } = {}) =>
    api
      .get("admin/workshops", {
        searchParams: {
          page,
          limit,
          ...(status ? { status } : {}),
          ...(q ? { q } : {}),
        },
      })
      .json<AdminWorkshopListResponse>()
      .catch(toApiError),

  /** POST /admin/workshops → alta administrada (pending_claim + invitación). */
  createWorkshop: (input: CreateAdminWorkshopInput) =>
    api
      .post("admin/workshops", { json: input })
      .json<CreateAdminWorkshopResult>()
      .catch(toApiError),

  /** POST /admin/workshops/:id/invitations → reenvía la invitación al dueño. */
  resendWorkshopInvitation: (workshopId: string) =>
    api
      .post(`admin/workshops/${workshopId}/invitations`)
      .json<ResendWorkshopInvitationResult>()
      .catch(toApiError),

  /** GET /admin/workshops/:id → detalle admin (branches + members). */
  getWorkshop: (workshopId: string) =>
    api
      .get(`admin/workshops/${encodeURIComponent(workshopId)}`)
      .json<AdminWorkshopDetail>()
      .catch(toApiError),

  /**
   * PATCH /admin/workshops/:id/branches/:branchId → edita una sucursal desde
   * plataforma (`admin.workshops.branches`: super_admin/admin). Es el camino
   * del superadmin que no tiene membresía en el taller.
   */
  updateWorkshopBranch: (
    workshopId: string,
    branchId: string,
    input: UpdateBranchInput,
  ) =>
    api
      .patch(
        `admin/workshops/${encodeURIComponent(workshopId)}/branches/${encodeURIComponent(branchId)}`,
        { json: input },
      )
      .json<WorkshopBranch>()
      .catch(toApiError),

  /** PATCH /admin/workshops/:id/status → habilitar/deshabilitar taller. */
  updateWorkshopStatus: (
    workshopId: string,
    input: UpdateAdminWorkshopStatusInput,
  ) =>
    api
      .patch(`admin/workshops/${encodeURIComponent(workshopId)}/status`, {
        json: input,
      })
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Sección Usuarios (D-106) — contrato backend verificado administration
  // module. Assign/revoke roles usan roleId (UUID), NUNCA roleType.
  // -----------------------------------------------------------------------

  /** GET /admin/users?page&limit&q&status&role → envelope { data, meta }. */
  listUsers: (input: ListAdminUsersInput) =>
    api
      .get("admin/users", {
        searchParams: {
          page: input.page ?? 1,
          limit: input.limit ?? 10,
          ...(input.q ? { q: input.q } : {}),
          ...(input.status ? { status: input.status } : {}),
          ...(input.role ? { role: input.role } : {}),
          ...(input.membership ? { membership: input.membership } : {}),
        },
      })
      .json<AdminUserListResponse>()
      .catch(toApiError),

  /** GET /admin/users/:id → detalle admin (UserDetailAdminResponseDto). */
  getUser: (userId: string) =>
    api
      .get(`admin/users/${encodeURIComponent(userId)}`)
      .json<AdminUserDetail>()
      .catch(toApiError),

  /** POST /admin/users → invita usuario de plataforma (rol directo o invitación). */
  inviteUser: (input: InvitePlatformUserInput) =>
    api
      .post("admin/users", { json: input })
      .json<InvitePlatformUserResult>()
      .catch(toApiError),

  /** PATCH /admin/users/:id/status → suspender/reactivar (UserStatus). */
  updateUserStatus: (userId: string, input: UpdateAdminUserStatusInput) =>
    api
      .patch(`admin/users/${encodeURIComponent(userId)}/status`, {
        json: input,
      })
      .then(() => undefined as void)
      .catch(toApiError),

  /** POST /admin/roles/assign → asigna rol por UUID (roleId). */
  assignUserRole: (input: AssignSystemRoleInput) =>
    api
      .post("admin/roles/assign", { json: input })
      .then(() => undefined as void)
      .catch(toApiError),

  /** DELETE /admin/roles/revoke → quita rol por UUID (roleId). */
  revokeUserRole: (input: RevokeSystemRoleInput) =>
    api
      .delete("admin/roles/revoke", { json: input })
      .then(() => undefined as void)
      .catch(toApiError),

  /** GET /admin/roles → roles de sistema (resuelve roleType → roleId). */
  listRoles: () =>
    api.get("admin/roles").json<AdminSystemRoleItem[]>().catch(toApiError),

  /**
   * DELETE /admin/users/:id — baja lógica (deletedAt) del usuario.
   * 400 si es la propia cuenta o el último super_admin.
   */
  deleteUser: (userId: string) =>
    api
      .delete(`admin/users/${encodeURIComponent(userId)}`)
      .then(() => undefined as void)
      .catch(toApiError),

  /**
   * POST /admin/users/:id/impersonate — setea la cookie httpOnly `access_token`
   * con el token del usuario objetivo (1h). Devuelve `{ user }`. 404 si el
   * objetivo no existe o no está activo. Permiso admin.users.manage.
   */
  impersonateUser: (userId: string) =>
    api
      .post(`admin/users/${encodeURIComponent(userId)}/impersonate`)
      .json<ImpersonateUserResult>()
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Miembros de taller (panel superadmin) — permisos admin.workshops.members
  // (listado de roles: admin.workshops.roles)
  // -----------------------------------------------------------------------

  /** GET /admin/workshops/:id/members — TODAS las membresías (incluye inactivas). */
  listWorkshopMembers: (workshopId: string) =>
    api
      .get(`admin/workshops/${encodeURIComponent(workshopId)}/members`)
      .json<AdminMemberItem[]>()
      .catch(toApiError),

  /** GET /admin/workshops/:id/roles — roles del taller (id/code/name + permissions). */
  listWorkshopRoles: (workshopId: string) =>
    api
      .get(`admin/workshops/${encodeURIComponent(workshopId)}/roles`)
      .json<AdminEntityRoleItem[]>()
      .then((items) =>
        items.map(
          (item) =>
            ({
              ...item,
              permissionCodes: mapRolePermissionCodes(item.permissions),
            }) as TenantRole,
        ),
      )
      .catch(toApiError),

  /** POST /admin/workshops/:id/members { email, roleId } — alta directa (el email debe pertenecer a un usuario registrado). Reactiva membresía inactive previa si existía; `reactivated` lo distingue. */
  addWorkshopMember: (
    workshopId: string,
    input: { email: string; roleId: string },
  ) =>
    api
      .post(`admin/workshops/${encodeURIComponent(workshopId)}/members`, {
        json: input,
      })
      .json<AdminAddMemberResult>()
      .catch(toApiError),

  /** PATCH /admin/workshops/:id/members/:memberId/role { roleId }. */
  updateWorkshopMemberRole: (
    workshopId: string,
    memberId: string,
    roleId: string,
  ) =>
    api
      .patch(
        `admin/workshops/${encodeURIComponent(workshopId)}/members/${encodeURIComponent(memberId)}/role`,
        { json: { roleId } },
      )
      .then(() => undefined as void)
      .catch(toApiError),

  /** DELETE /admin/workshops/:id/members/:memberId — baja suave (status=inactive + leftAt). */
  removeWorkshopMember: (workshopId: string, memberId: string) =>
    api
      .delete(
        `admin/workshops/${encodeURIComponent(workshopId)}/members/${encodeURIComponent(memberId)}`,
      )
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Miembros de concesionaria (panel superadmin) — permiso
  // admin.dealerships.members. ⚠️ Pendiente de `npm run db:seed` en el
  // backend (permiso inexistente en BD) → 403 hasta sincronizar.
  // -----------------------------------------------------------------------

  /** GET /admin/dealerships/:id/members — TODAS las membresías (incluye inactivas). */
  listDealershipMembers: (dealershipId: string) =>
    api
      .get(`admin/dealerships/${encodeURIComponent(dealershipId)}/members`)
      .json<AdminMemberItem[]>()
      .catch(toApiError),

  /** GET /admin/dealerships/:id/roles — roles de la concesionaria (id/code/name + permissions). */
  listDealershipRoles: (dealershipId: string) =>
    api
      .get(`admin/dealerships/${encodeURIComponent(dealershipId)}/roles`)
      .json<AdminEntityRoleItem[]>()
      .then((items) =>
        items.map(
          (item) =>
            ({
              ...item,
              permissionCodes: mapRolePermissionCodes(item.permissions),
            }) as TenantRole,
        ),
      )
      .catch(toApiError),

  /** POST /admin/dealerships/:id/members { email, roleId } — alta directa; reactiva membresía inactive si existía; `reactivated` lo distingue. */
  addDealershipMember: (
    dealershipId: string,
    input: { email: string; roleId: string },
  ) =>
    api
      .post(`admin/dealerships/${encodeURIComponent(dealershipId)}/members`, {
        json: input,
      })
      .json<AdminAddMemberResult>()
      .catch(toApiError),

  /** PATCH /admin/dealerships/:id/members/:memberId/role { roleId }. */
  updateDealershipMemberRole: (
    dealershipId: string,
    memberId: string,
    roleId: string,
  ) =>
    api
      .patch(
        `admin/dealerships/${encodeURIComponent(dealershipId)}/members/${encodeURIComponent(memberId)}/role`,
        { json: { roleId } },
      )
      .then(() => undefined as void)
      .catch(toApiError),

  /** DELETE /admin/dealerships/:id/members/:memberId — baja suave (status=inactive + leftAt). */
  removeDealershipMember: (dealershipId: string, memberId: string) =>
    api
      .delete(
        `admin/dealerships/${encodeURIComponent(dealershipId)}/members/${encodeURIComponent(memberId)}`,
      )
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Permisos de plataforma (workspace admin) — sin envoltura { data, meta }.
  // -----------------------------------------------------------------------

  /** GET /api/admin/permissions?module= → Permission[] */
  listPermissions: ({
    module,
  }: {
    module?: string;
  } = {}) =>
    api
      .get("admin/permissions", {
        searchParams: { ...(module ? { module } : {}) },
      })
      .json<Permission[]>()
      .catch(toApiError),

  /** POST /api/admin/permissions → Permission (code se deriva en backend). */
  createPermission: (input: CreatePermissionInput) =>
    api.post("admin/permissions", { json: input }).json<Permission>().catch(toApiError),

  /** PATCH /api/admin/permissions/:id → Permission. */
  updatePermission: (id: string, input: UpdatePermissionInput) =>
    api
      .patch(`admin/permissions/${encodeURIComponent(id)}`, { json: input })
      .json<Permission>()
      .catch(toApiError),

  /** DELETE /api/admin/permissions/:id → 409 si el permiso está en uso. */
  deletePermission: (id: string) =>
    api
      .delete(`admin/permissions/${encodeURIComponent(id)}`)
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Catálogo de atención (workspace admin) — especialidades y tipos de
  // atención. Respuestas SIN envoltura { data, meta }.
  // -----------------------------------------------------------------------

  /** GET /admin/specialties → SpecialtyResponseDto[] */
  listSpecialties: () =>
    api
      .get("admin/specialties")
      .json<AdminSpecialtyItem[]>()
      .catch(toApiError),

  /** POST /admin/specialties { code, name, description? } → SpecialtyResponseDto */
  createSpecialty: (input: CreateAdminSpecialtyInput) =>
    api
      .post("admin/specialties", { json: input })
      .json<AdminSpecialtyItem>()
      .catch(toApiError),

  /** PATCH /admin/specialties/:id → SpecialtyResponseDto (409 si el code existe). */
  updateSpecialty: (id: string, input: UpdateAdminSpecialtyInput) =>
    api
      .patch(`admin/specialties/${encodeURIComponent(id)}`, { json: input })
      .json<AdminSpecialtyItem>()
      .catch(toApiError),

  /** DELETE /admin/specialties/:id → sin body (404 si no existe). */
  deleteSpecialty: (id: string) =>
    api
      .delete(`admin/specialties/${encodeURIComponent(id)}`)
      .then(() => undefined as void)
      .catch(toApiError),

  /** GET /admin/service-types → ServiceTypeResponseDto[] (con usos y especialidades). */
  listServiceTypes: () =>
    api
      .get("admin/service-types")
      .json<AdminServiceTypeItem[]>()
      .catch(toApiError),

  /** POST /admin/service-types → campos base (sin relaciones ni contadores). */
  createServiceType: (input: CreateAdminServiceTypeInput) =>
    api
      .post("admin/service-types", { json: input })
      .json<AdminServiceTypeBase>()
      .catch(toApiError),

  /** PATCH /admin/service-types/:id → campos base (409 si el code existe). */
  updateServiceType: (id: string, input: UpdateAdminServiceTypeInput) =>
    api
      .patch(`admin/service-types/${encodeURIComponent(id)}`, { json: input })
      .json<AdminServiceTypeBase>()
      .catch(toApiError),

  /**
   * DELETE /admin/service-types/:id → sin body.
   * 409 si el tipo está en uso por atenciones: desactivarlo (isActive=false)
   * en lugar de borrarlo.
   */
  deleteServiceType: (id: string) =>
    api
      .delete(`admin/service-types/${encodeURIComponent(id)}`)
      .then(() => undefined as void)
      .catch(toApiError),

  /** PUT /admin/service-types/:id/specialties { specialtyIds } → reemplaza el set. */
  setServiceTypeSpecialties: (id: string, specialtyIds: string[]) =>
    api
      .put(`admin/service-types/${encodeURIComponent(id)}/specialties`, {
        json: { specialtyIds } satisfies SetAdminServiceTypeSpecialtiesInput,
      })
      .json<AdminServiceTypeItem>()
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Roles de taller (workspace admin) — sin envoltura { data, meta }.
  // -----------------------------------------------------------------------

  /** POST /api/admin/workshops/:workshopId/roles → TenantRole */
  createWorkshopRole: (
    workshopId: string,
    input: CreateTenantRoleInput,
  ) =>
    api
      .post(
        `admin/workshops/${encodeURIComponent(workshopId)}/roles`,
        { json: input },
      )
      .json<TenantRole>()
      .catch(toApiError),

  /** PATCH /api/admin/workshops/:workshopId/roles/:roleId → TenantRole */
  updateWorkshopRole: (
    workshopId: string,
    roleId: string,
    input: UpdateTenantRoleInput,
  ) =>
    api
      .patch(
        `admin/workshops/${encodeURIComponent(workshopId)}/roles/${encodeURIComponent(roleId)}`,
        { json: input },
      )
      .json<TenantRole>()
      .catch(toApiError),

  /** DELETE /api/admin/workshops/:workshopId/roles/:roleId → 400 si tiene miembros/invitaciones. */
  deleteWorkshopRole: (workshopId: string, roleId: string) =>
    api
      .delete(
        `admin/workshops/${encodeURIComponent(workshopId)}/roles/${encodeURIComponent(roleId)}`,
      )
      .then(() => undefined as void)
      .catch(toApiError),

  // -----------------------------------------------------------------------
  // Roles de concesionaria (workspace admin) — sin envoltura { data, meta }.
  // -----------------------------------------------------------------------

  /** POST /api/admin/dealerships/:dealershipId/roles → TenantRole */
  createDealershipRole: (
    dealershipId: string,
    input: CreateTenantRoleInput,
  ) =>
    api
      .post(
        `admin/dealerships/${encodeURIComponent(dealershipId)}/roles`,
        { json: input },
      )
      .json<TenantRole>()
      .catch(toApiError),

  /** PATCH /api/admin/dealerships/:dealershipId/roles/:roleId → TenantRole */
  updateDealershipRole: (
    dealershipId: string,
    roleId: string,
    input: UpdateTenantRoleInput,
  ) =>
    api
      .patch(
        `admin/dealerships/${encodeURIComponent(dealershipId)}/roles/${encodeURIComponent(roleId)}`,
        { json: input },
      )
      .json<TenantRole>()
      .catch(toApiError),

  /** DELETE /api/admin/dealerships/:dealershipId/roles/:roleId → 400 si tiene miembros/invitaciones. */
  deleteDealershipRole: (dealershipId: string, roleId: string) =>
    api
      .delete(
        `admin/dealerships/${encodeURIComponent(dealershipId)}/roles/${encodeURIComponent(roleId)}`,
      )
      .then(() => undefined as void)
      .catch(toApiError),
};
