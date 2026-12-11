/**
 * Esquemas de validación (Zod v4) para el CRUD de permisos y roles de tenant.
 *
 * Microcopy en voseo rioplatense. El backend es la autoridad final; estos
 * esquemas dan la primera línea de UX (validación inline de formulario).
 *
 * `ROLE_PRIORITY_VALUES` ([100, 80, 50, 30]) lo define el backend; el
 * frontend lo usa como referencia de validación.
 */

import { z } from "zod";
import { ROLE_PRIORITY_VALUES, type RolePriority } from "@/types/permission";

const rolePrioritySchema = z
  .coerce.number()
  .refine(
    (value) => ROLE_PRIORITY_VALUES.includes(value as RolePriority),
    {
      message: "Seleccioná una prioridad válida (100, 80, 50 o 30).",
    },
  );

/** POST /api/admin/permissions */
export const createPermissionSchema = z.object({
  module: z.string().min(1, "El módulo es obligatorio."),
  resource: z.string().min(1, "El recurso es obligatorio."),
  action: z.string().min(1, "La acción es obligatoria."),
  description: z.string().optional().default(""),
});

export type CreatePermissionForm = z.infer<typeof createPermissionSchema>;

/** PATCH /api/admin/permissions/:id (parcial: si se envía, no puede ir vacío). */
export const updatePermissionSchema = z.object({
  module: z.string().min(1, "El módulo es obligatorio.").optional(),
  resource: z.string().min(1, "El recurso es obligatorio.").optional(),
  action: z.string().min(1, "La acción es obligatoria.").optional(),
  description: z.string().optional().default(""),
});

export type UpdatePermissionForm = z.infer<typeof updatePermissionSchema>;

/** POST /api/admin/{workshops|dealerships}/:id/roles */
export const createRoleSchema = z.object({
  code: z.string().min(1, "El código es obligatorio."),
  name: z.string().min(1, "El nombre es obligatorio."),
  description: z.string().optional().default(""),
  priority: rolePrioritySchema,
  permissionCodes: z
    .array(z.string())
    .min(1, "Seleccioná al menos un permiso."),
});

export type CreateRoleForm = z.infer<typeof createRoleSchema>;

/** PATCH /api/admin/{workshops|dealerships}/:id/roles/:roleId (parcial). */
export const updateRoleSchema = z.object({
  code: z.string().min(1, "El código es obligatorio.").optional(),
  name: z.string().min(1, "El nombre es obligatorio.").optional(),
  description: z.string().nullable().optional(),
  priority: rolePrioritySchema.optional(),
  permissionCodes: z.array(z.string()).optional(),
});

export type UpdateRoleForm = z.infer<typeof updateRoleSchema>;
