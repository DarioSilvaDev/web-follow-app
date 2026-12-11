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
  EntityRoleHeader,
  type EntityRoleHeaderProps,
} from "./entity-role-header";
