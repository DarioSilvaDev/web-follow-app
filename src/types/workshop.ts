/**
 * Workshop types expuestos al frontend (F-020).
 *
 * Fuente: `GET /api/workshops/:id` → `WorkshopResponseDto` (backend existente).
 * El endpoint exige membresía activa (o super_admin) y devuelve las branches
 * activas del taller (sede primero). Subset de `WorkshopBranch` (Prisma) que
 * serializa el backend.
 */

export interface WorkshopBranch {
  id: string;
  workshopId: string;
  name: string;
  phone: string | null;
  email: string | null;
  street: string | null;
  streetNumber: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postalCode: string | null;
  isHeadquarters: boolean;
  isActive: boolean;
}

/**
 * Especialidad del taller.
 *
 * Shape compartido por los endpoints existentes de especialidades
 * (`workshops.controller.ts` / `public.controller.ts`):
 * - `GET /workshops/:id/specialties` → especialidades cargadas (WorkshopGuard).
 * - `GET /specialties` → catálogo público (SpecialtyResponseDto).
 * - `POST /workshops/:id/specialties` → la asociación creada.
 */
export interface WorkshopSpecialty {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

/** GET /api/workshops/:id → WorkshopResponseDto (branches activas, sede primero). */
export interface WorkshopDetail {
  id: string;
  name: string;
  legalName: string | null;
  taxId: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  logoUrl: string | null;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  branches?: WorkshopBranch[];
  memberCount?: number;
  branchCount?: number;
}

/**
 * `GET /workshops` (listado propio, espejo de `GET /dealerships/mine`) →
 * envelope `{ data, meta }`. El handler devuelve la entidad Prisma con
 * `_count` (members/branches) y `branches` acotado a la sede (headquarters).
 * Tipo acotado a lo que lee el listado (`/workshops`); no reutiliza
 * `WorkshopDetail` para no exponer campos que este consumo no necesita.
 */
export interface WorkshopSummary {
  id: string;
  name: string;
  legalName: string | null;
  taxId: string | null;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { members: number; branches: number };
  branches?: WorkshopBranch[];
}

export interface WorkshopListMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface WorkshopListResponse {
  data: WorkshopSummary[];
  meta: WorkshopListMeta;
}

/**
 * Iteración 2-2 (RF-3): `GET /api/workshops/search?q=` → resultado de la
 * búsqueda pública acotada de talleres (autenticado, SIN membresía).
 * Devuelve SOLO `id`/`name`/`logoUrl?`/`city` — sin taxId/email/branches
 * (PII mínima). Sin match → `[]`; `q` min 2 chars → 400.
 */
export interface WorkshopSearchResult {
  id: string;
  name: string;
  logoUrl?: string | null;
  city: string | null;
}

/**
 * Iteración "Taller responsable" 3 (RF-8, D-066): `GET /api/workshops/catalog`
 * → envelope paginado `{ data, meta }` del catálogo PÚBLICO acotado de
 * talleres activos (espejo de `/workshops/search`, pero page-based para
 * "cargar más" incremental en el bottom sheet). Sin `q` devuelve el catálogo
 * completo (orden alfabético); con `q` (≥ 2 chars) filtra por nombre.
 * PII mínima `{id, name, logoUrl?, city}`; sin match → `data: []`.
 */
export interface WorkshopCatalogResponse {
  data: WorkshopSearchResult[];
  meta: WorkshopListMeta;
}

/**
 * Inputs de auto-servicio del taller (DECISION-REGISTER PROD-001).
 *
 * Contratos ya existentes en backend y hasta ahora no consumidos por el
 * frontend. Todos exigen `WorkshopGuard` + `PermissionsGuard`:
 * - `PATCH /workshops/:id`        → `workshop.update`      (seed: rol `owner`)
 * - `POST  /workshops/:id/branches` → `workshop.branch.create` (seed: rol `owner`)
 *
 * `PATCH` devuelve la entidad `Workshop` SIN `branches` embebidas: quien lo
 * consuma debe volver a pedir `getWorkshop` si necesita la lista de sucursales.
 */

/** PATCH /api/workshops/:id → `UpdateWorkshopDto` (PartialType de CreateWorkshopDto). */
export interface UpdateWorkshopInput {
  name?: string;
  legalName?: string | null;
  taxId?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  description?: string | null;
}

/** POST /api/workshops/:id/branches → `CreateBranchDto`. Solo `name` es obligatorio. */
export interface CreateBranchInput {
  name: string;
  phone?: string | null;
  email?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  /**
   * Sede principal. El backend NO valida unicidad: marcar una segunda sede
   * como principal es posible hoy. DECISION-REGISTER `BE-003` (pendiente)
   * define el índice único parcial; el frontend debe reducir la posibilidad,
   * no asumir la garantía.
   */
  isHeadquarters?: boolean;
}

/**
 * PATCH /api/workshops/:id/branches/:branchId → datos editables por el taller.
 * No incluye `isHeadquarters` (BE-003) ni `isActive` (la baja deja la sucursal
 * inaccesible: el detalle solo lista activas).
 */
export interface UpdateBranchInput {
  name?: string;
  phone?: string | null;
  email?: string | null;
  street?: string | null;
  streetNumber?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
}

/* ------------------------------------------------------------------------ */
/* Contexto MIEMBRO del taller (autoservicio "Mi taller")                     */
/*                                                                           */
/* Contratos reales (api-follow-app, módulo workshops):                       */
/* - GET /workshops/:id/members      → MemberResponseDto[]  (`member.list`)  */
/* - GET /workshops/:id/invitations  → proyección de listado                 */
/*   (`member.invitation.list`): SIN `token` ni `invitedBy`.                 */
/* - GET /workshops/:id/roles        → WorkshopRole[] con `permissions`      */
/*   incluidos (`workshop.roles.list`).                                      */
/*                                                                           */
/* Todos exigen contexto WORKSHOP (headers X-Context-*) + membresía activa.  */
/* ------------------------------------------------------------------------ */

/** Rol embebido en miembros/invitaciones: `{ id, code, name }` (select del backend). */
export interface WorkshopRoleRef {
  id: string;
  code: string;
  name: string;
}

/** `GET /workshops/:id/members` → MemberResponseDto. */
export interface WorkshopMember {
  id: string;
  userId: string;
  workshopId: string;
  roleId: string;
  defaultBranchId: string | null;
  /** MemberStatus: pending | active | inactive | suspended */
  status: string;
  joinedAt: string;
  leftAt: string | null;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  role?: WorkshopRoleRef;
}

/**
 * `GET /workshops/:id/invitations` → proyección de listado.
 *
 * El backend omite a propósito `token` y `invitedBy` (el token se entrega una
 * sola vez al crear la invitación): NO agregar esos campos acá ni en la UI.
 */
export interface WorkshopInvitation {
  id: string;
  workshopId: string;
  roleId: string;
  invitedById: string;
  email: string;
  expiresAt: string;
  /** InvitationStatus: pending | accepted | expired | revoked */
  status: string;
  acceptedAt: string | null;
  createdAt: string;
  role?: WorkshopRoleRef;
}

/**
 * Fila puente `WorkshopRolePermission` con el `Permission` anidado
 * (include del handler de listado). La UI solo cuenta/deriva códigos.
 */
export interface WorkshopRolePermissionRef {
  id?: string;
  roleId?: string;
  permissionId?: string;
  permission?: {
    id?: string;
    code: string;
    module?: string;
    resource?: string;
    action?: string;
  } | null;
}

/**
 * `GET /workshops/:id/roles` → entidad `WorkshopRole` de Prisma con
 * `permissions` incluidos. `priority` es la fuente real del gate de
 * administrador del taller (ver `use-workshop-admin.ts`).
 */
export interface WorkshopRole {
  id: string;
  workshopId: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  priority: number;
  createdAt: string;
  permissions?: WorkshopRolePermissionRef[];
}

/**
 * `GET /workshops/:id/permissions` → catálogo acotado de permisos asignables
 * a roles del taller (el backend excluye los módulos de plataforma `admin`).
 * Es la entidad `Permission` de Prisma: la UI solo usa code/module/description.
 */
export interface WorkshopAssignablePermission {
  id: string;
  module: string;
  resource: string;
  action: string;
  code: string;
  description?: string | null;
  createdAt?: string;
}

/** Body de PATCH /workshops/:id/roles/:roleId (roles del sistema: único campo). */
export interface UpdateWorkshopRoleInput {
  permissionCodes: string[];
}

/** PATCH /workshops/:id/roles/:roleId para roles CUSTOM (no isSystem). */
export interface UpdateWorkshopRoleDetailsInput {
  name?: string;
  description?: string;
  priority?: number;
  permissionCodes?: string[];
}

/** POST /workshops/:id/roles */
export interface CreateWorkshopRoleInput {
  code: string;
  name: string;
  description?: string;
  priority: number;
  permissionCodes: string[];
}

/** POST /workshops/:id/invitations */
export interface InviteWorkshopMemberInput {
  email: string;
  roleId: string;
}

/** PATCH /workshops/:id/members/:memberId/role */
export interface UpdateWorkshopMemberRoleInput {
  roleId: string;
}

/**
 * Respuesta de creación de invitación. El `token` se entrega UNA sola vez acá
 * (el listado no lo incluye). La UI debe mostrarlo/permitir copiarlo y no
 * asumir que podrá recuperarlo después.
 */
export interface WorkshopInvitationCreated extends WorkshopInvitation {
  token?: string;
}