/**
 * Catálogo de códigos de permiso del backend (api-follow-app/prisma/seed.ts).
 *
 * ¿Por qué un diccionario y no strings sueltos?
 * - Evita magic strings y errores de tipeo en gates de UI.
 * - `PermissionCode` da autocompletado con los códigos conocidos y, mediante el
 *   escape hatch `(string & {})`, acepta permisos creados en caliente por el
 *   CRUD de superadmin sin perder el tipado de los que ya existen.
 *
 * ⚠️ Esto NO es una frontera de seguridad (AGENTS.md §22). El backend
 * (`PermissionsGuard`) es la autoridad; acá solo se decide visibilidad.
 * Cuando el backend agregue un código nuevo, agregarlo también acá para que
 * el autocompletado lo conozca (el escape hatch mientras tanto lo tolera).
 */

export const PERMISSIONS = {
  // ── Workspace de plataforma (admin.*) ───────────────────────────────────
  adminDashboard: "admin.dashboard",
  adminDealershipsCreate: "admin.dealerships.create",
  adminDealershipsList: "admin.dealerships.list",
  adminDealershipsManage: "admin.dealerships.manage",
  adminDealershipsMembers: "admin.dealerships.members",
  adminDealershipsRead: "admin.dealerships.read",
  adminDealershipsRolesManage: "admin.dealerships.roles.manage",
  adminDealershipsUpdate: "admin.dealerships.update",
  adminPermissionsCreate: "admin.permissions.create",
  adminPermissionsDelete: "admin.permissions.delete",
  adminPermissionsList: "admin.permissions.list",
  adminPermissionsManage: "admin.permissions.manage",
  adminPermissionsUpdate: "admin.permissions.update",
  adminRolesAssign: "admin.roles.assign",
  adminRolesList: "admin.roles.list",
  adminRolesRevoke: "admin.roles.revoke",
  adminServiceTypesCreate: "admin.service-types.create",
  adminServiceTypesDelete: "admin.service-types.delete",
  adminServiceTypesLink: "admin.service-types.link",
  adminServiceTypesList: "admin.service-types.list",
  adminServiceTypesUpdate: "admin.service-types.update",
  adminSpecialtiesCreate: "admin.specialties.create",
  adminSpecialtiesDelete: "admin.specialties.delete",
  adminSpecialtiesList: "admin.specialties.list",
  adminSpecialtiesUpdate: "admin.specialties.update",
  adminUsersDelete: "admin.users.delete",
  adminUsersList: "admin.users.list",
  adminUsersManage: "admin.users.manage",
  adminUsersRead: "admin.users.read",
  adminVehicleCatalogBrandsCreate: "admin.vehicle-catalog.brands.create",
  adminVehicleCatalogBrandsDelete: "admin.vehicle-catalog.brands.delete",
  adminVehicleCatalogBrandsList: "admin.vehicle-catalog.brands.list",
  adminVehicleCatalogBrandsRead: "admin.vehicle-catalog.brands.read",
  adminVehicleCatalogBrandsUpdate: "admin.vehicle-catalog.brands.update",
  adminVehicleCatalogModelsCreate: "admin.vehicle-catalog.models.create",
  adminVehicleCatalogModelsDelete: "admin.vehicle-catalog.models.delete",
  adminVehicleCatalogModelsList: "admin.vehicle-catalog.models.list",
  adminVehicleCatalogModelsRead: "admin.vehicle-catalog.models.read",
  adminVehicleCatalogModelsUpdate: "admin.vehicle-catalog.models.update",
  adminVehicleCatalogVersionsCreate: "admin.vehicle-catalog.versions.create",
  adminVehicleCatalogVersionsDelete: "admin.vehicle-catalog.versions.delete",
  adminVehicleCatalogVersionsList: "admin.vehicle-catalog.versions.list",
  adminVehicleCatalogVersionsRead: "admin.vehicle-catalog.versions.read",
  adminVehicleCatalogVersionsUpdate: "admin.vehicle-catalog.versions.update",
  adminVehicleClaimsManage: "admin.vehicle-claims.manage",
  adminVehiclesList: "admin.vehicles.list",
  adminVehiclesRead: "admin.vehicles.read",
  adminWorkshopsBranches: "admin.workshops.branches",
  adminWorkshopsCreate: "admin.workshops.create",
  adminWorkshopsDelete: "admin.workshops.delete",
  adminWorkshopsList: "admin.workshops.list",
  adminWorkshopsManage: "admin.workshops.manage",
  adminWorkshopsMembers: "admin.workshops.members",
  adminWorkshopsRead: "admin.workshops.read",
  adminWorkshopsRoles: "admin.workshops.roles",
  adminWorkshopsRolesManage: "admin.workshops.roles.manage",
  adminWorkshopsUpdate: "admin.workshops.update",

  // ── Taller: turnos, presupuestos, órdenes, servicios, atenciones ─────────
  appointmentCancel: "appointment.cancel",
  appointmentCreate: "appointment.create",
  appointmentList: "appointment.list",
  appointmentRead: "appointment.read",
  appointmentUpdate: "appointment.update",
  careEpisodeAttach: "care-episode.attach",
  careEpisodeClose: "care-episode.close",
  careEpisodeCreate: "care-episode.create",
  careEpisodeDetailRead: "care-episode.detail.read",
  careEpisodeList: "care-episode.list",
  careEpisodeVerify: "care-episode.verify",
  estimateApprove: "estimate.approve",
  estimateAuthorize: "estimate.authorize",
  estimateConvert: "estimate.convert",
  estimateCreate: "estimate.create",
  estimateValidate: "estimate.validate",
  serviceRecordCreate: "service-record.create",
  workorderClose: "workorder.close",
  workorderCreate: "workorder.create",
  workorderItemAdd: "workorder.item.add",
  workorderList: "workorder.list",
  workorderRead: "workorder.read",

  // ── Taller: miembros, configuración e historial ──────────────────────────
  historyShare: "history.share",
  historyView: "history.view",
  memberInvitationList: "member.invitation.list",
  memberInvite: "member.invite",
  memberList: "member.list",
  memberRemove: "member.remove",
  memberRoleUpdate: "member.role.update",
  subscriptionManage: "subscription.manage",
  workshopBranchCreate: "workshop.branch.create",
  workshopBranchUpdate: "workshop.branch.update",
  workshopHoursSet: "workshop.hours.set",
  workshopRolesCreate: "workshop.roles.create",
  workshopRolesDelete: "workshop.roles.delete",
  workshopRolesList: "workshop.roles.list",
  workshopRolesUpdate: "workshop.roles.update",
  workshopSpecialtiesList: "workshop.specialties.list",
  workshopSpecialtiesManage: "workshop.specialties.manage",
  workshopUpdate: "workshop.update",

  // ── Concesionaria ────────────────────────────────────────────────────────
  dealershipCreate: "dealership.create",
  dealershipMembersInvite: "dealership.members.invite",
  dealershipMembersRemove: "dealership.members.remove",
  dealershipMembersRoleUpdate: "dealership.members.role.update",
  dealershipMileageRecord: "dealership.mileage.record",
  dealershipUpdate: "dealership.update",
  dealershipVehicleCreate: "dealership.vehicle.create",
  dealershipVehicleEdit: "dealership.vehicle.edit",
  dealershipVehicleReturn: "dealership.vehicle.return",
  dealershipVehicleSell: "dealership.vehicle.sell",
  dealershipVehicleTake: "dealership.vehicle.take",

  // ── Vehículos y reclamos ─────────────────────────────────────────────────
  vehicleDocumentsRead: "vehicle.documents.read",
  vehicleDocumentsWrite: "vehicle.documents.write",
  vehicleHistoryRead: "vehicle.history.read",
  vehicleHistoryWrite: "vehicle.history.write",
  vehiclePhotosRead: "vehicle.photos.read",
  vehiclePhotosWrite: "vehicle.photos.write",
  vehicleRead: "vehicle.read",
  vehicleShareCreate: "vehicle.share.create",
  vehicleShareRevoke: "vehicle.share.revoke",
  vehicleTransfer: "vehicle.transfer",
  vehicleUpdate: "vehicle.update",
  vehicleClaimCreate: "vehicle-claim.create",
  vehicleClaimList: "vehicle-claim.list",
  vehicleClaimReview: "vehicle-claim.review",
  vehicleClaimRevoke: "vehicle-claim.revoke",
} as const;

/** Códigos conocidos (literal union). */
export type KnownPermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/**
 * Tipo público aceptado por los gates. `string & {}` preserva el
 * autocompletado de los códigos conocidos sin rechazar permisos dinámicos
 * creados por el superadmin en el CRUD de permisos.
 */
export type PermissionCode = KnownPermissionCode | (string & {});

export const ALL_PERMISSION_CODES: readonly KnownPermissionCode[] =
  Object.values(PERMISSIONS);

/** Type guard para discriminar códigos conocidos (útil en formularios/tests). */
export function isKnownPermissionCode(
  value: string,
): value is KnownPermissionCode {
  return (ALL_PERMISSION_CODES as readonly string[]).includes(value);
}
