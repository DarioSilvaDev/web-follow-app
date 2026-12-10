import type { RolePriority, UpdateTenantRoleInput } from "@/types/permission";

/**
 * Datos que entrega el formulario de edición de un rol de taller.
 * Todos los campos son opcionales porque el contrato del PATCH es parcial.
 */
export interface WorkshopRoleEditFormData {
  code?: string;
  name?: string;
  description?: string | null;
  priority?: RolePriority;
  permissionCodes?: string[];
}

/**
 * D-8 — roles predeterminados del taller (`owner`, `mechanic`, `employee`,
 * `isSystem=true`): protegen identidad/estructura pero sus permisos son
 * configurables.
 *
 * El backend rechaza con 403 si el PATCH trae `name`, `description` o
 * `priority` para un rol del sistema, y con 400 si no trae `permissionCodes`.
 * Por eso el payload de un rol `isSystem` se construye **solo** con
 * `permissionCodes`, sin importar qué haya cargado el formulario.
 *
 * Los roles custom conservan el comportamiento anterior (PATCH parcial con
 * todos los campos que entrega el formulario).
 */
export function buildWorkshopRoleUpdateInput(
  isSystem: boolean,
  data: WorkshopRoleEditFormData,
): UpdateTenantRoleInput {
  if (isSystem) {
    return { permissionCodes: data.permissionCodes ?? [] };
  }
  return data;
}
