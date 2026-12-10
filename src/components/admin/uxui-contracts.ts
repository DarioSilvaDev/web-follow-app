/**
 * Contrato de props de los componentes visuales que entrega ux-ui-hcdv en
 * src/components/admin/.
 *
 * El Frontend Tech Lead define la firma (props); ux-ui-hcdv provee la
 * implementación visual (shadcn/ui + @base-ui/react, Tailwind, copy en
 * voseo rioplatense). Mientras tanto, existen placeholders marcados para
 * que el código compile y las páginas se puedan conectar.
 *
 * Ningún componente de este contrato es un boundary de seguridad: el
 * enforcement de permisos vive en el backend.
 */

import type { Permission } from "@/types/permission";
import type { TenantRole, TenantRoleEntity } from "@/types/permission";
import type {
  CreatePermissionForm,
  UpdatePermissionForm,
  CreateRoleForm,
  UpdateRoleForm,
} from "@/lib/permission-schemas";

/* ------------------------------------------------------------------ */
/* Listas y filas                                                     */
/* ------------------------------------------------------------------ */

export interface PermissionListProps {
  permissions: Permission[];
  isLoading?: boolean;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export interface PermissionRowProps {
  permission: Permission;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export interface RoleListProps {
  roles: TenantRole[];
  isLoading?: boolean;
  entityType: TenantRoleEntity;
  entityName?: string;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export interface RoleRowProps {
  role: TenantRole;
  entityType: TenantRoleEntity;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

/* ------------------------------------------------------------------ */
/* Formularios (diálogos)                                             */
/* ------------------------------------------------------------------ */

export type FormMode = "create" | "edit";

export interface PermissionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: FormMode;
  permission?: Permission;
  /** Datos del formulario listos para enviar a la API (validados por zod). */
  onSubmit: (data: CreatePermissionForm | UpdatePermissionForm) => void;
}

export interface RoleFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: FormMode;
  entityType: TenantRoleEntity;
  role?: TenantRole;
  /** Datos del formulario listos para enviar a la API (validados por zod). */
  onSubmit: (data: CreateRoleForm | UpdateRoleForm) => void;
}

/* ------------------------------------------------------------------ */
/* Selector de permisos                                               */
/* ------------------------------------------------------------------ */

export interface PermissionSelectorProps {
  value: string[]; // permission codes seleccionados
  onChange: (codes: string[]) => void;
  module?: string; // filtro opcional por módulo
  disabled?: boolean;
}

/* ------------------------------------------------------------------ */
/* Utilidades de confirmación y estado                                */
/* ------------------------------------------------------------------ */

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: "default" | "destructive";
  isPending?: boolean;
  onConfirm?: () => void;
}

export interface InUseWarningProps {
  entity: string; // nombre del recurso que impide la eliminación
}

export interface EntityRoleHeaderProps {
  entityType: TenantRoleEntity;
  entityId: string;
  entityName: string;
}
