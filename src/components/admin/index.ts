/**
 * Índice de componentes visuales del CRUD de permisos y roles de tenant
 * (superadmin). Entregados por ux-ui-hcdv.
 *
 * Todos son componentes presentacionales PUROS: reciben datos y callbacks
 * por props, no llaman a la API ni contienen lógica de negocio.
 *
 * El Frontend Tech Lead los importa desde aquí y los conecta con hooks/API
 * en las páginas de App Router.
 */

export {
  PermissionList,
  type PermissionListProps,
  type PermissionModuleFilter,
} from "./permission-list";
export {
  PermissionRow,
  type PermissionRowProps,
} from "./permission-row";
export {
  PermissionFormDialog,
  type PermissionFormDialogProps,
} from "./permission-form-dialog";
export {
  RoleList,
  type RoleListProps,
} from "./role-list";
export {
  RoleRow,
  type RoleRowProps,
} from "./role-row";
export {
  RoleFormDialog,
  type RoleFormDialogProps,
} from "./role-form-dialog";
export {
  PermissionSelector,
  type PermissionSelectorProps,
} from "./permission-selector";
export {
  ConfirmDialog,
  type ConfirmDialogProps,
} from "./confirm-dialog";
export {
  InUseWarning,
  type InUseWarningProps,
} from "./in-use-warning";
export {
  SpecialtyFormDialog,
  type SpecialtyFormDialogProps,
  type SpecialtyFormData,
  type SpecialtyFormMode,
} from "./specialty-form-dialog";
export {
  SpecialtyTable,
  type SpecialtyTableProps,
} from "./specialty-table";
export {
  SpecialtyMobileList,
  type SpecialtyMobileListProps,
} from "./specialty-mobile-list";
export {
  ServiceTypeFormDialog,
  type ServiceTypeFormDialogProps,
  type ServiceTypeFormData,
  type ServiceTypeFormMode,
} from "./service-type-form-dialog";
export {
  ServiceTypeTable,
  type ServiceTypeTableProps,
} from "./service-type-table";
export {
  ServiceTypeMobileList,
  type ServiceTypeMobileListProps,
} from "./service-type-mobile-list";
export {
  ServiceTypeFilters,
  type ServiceTypeFiltersProps,
} from "./service-type-filters";
export {
  ServiceTypeSpecialtiesDialog,
  type ServiceTypeSpecialtiesDialogProps,
} from "./service-type-specialties-dialog";
export {
  EntityRoleHeader,
  type EntityRoleHeaderProps,
} from "./entity-role-header";
