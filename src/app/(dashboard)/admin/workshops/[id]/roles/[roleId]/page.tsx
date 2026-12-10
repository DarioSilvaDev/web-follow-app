"use client";

/**
 * Edición de un rol de taller — /admin/workshops/:id/roles/:roleId.
 *
 * Reusa el listado de roles del taller y localiza el rol por id. Al guardar,
 * PATCH /api/admin/workshops/:id/roles/:roleId y vuelve al listado.
 *
 * D-8: si el rol es del sistema (`isSystem`), el editor deja la identidad en
 * solo lectura y el PATCH lleva únicamente `permissionCodes`.
 *
 * La UI compartida con concesionaria vive en
 * components/admin/tenant-role-edit-page.tsx.
 */
import { useParams } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import {
  useWorkshopRoles,
  useUpdateWorkshopRole,
  usePermissions,
} from "@/hooks/admin";
import { TenantRoleEditPage } from "@/components/admin/tenant-role-edit-page";
import { buildWorkshopRoleUpdateInput } from "./role-update-input";

export default function AdminWorkshopRoleEditPage() {
  const params = useParams<{ id: string; roleId: string }>();
  const { user } = useAuth();
  const { id, roleId } = params;

  const rolesQuery = useWorkshopRoles(id);
  const permissionsQuery = usePermissions();
  const updateMutation = useUpdateWorkshopRole(id);

  return (
    <TenantRoleEditPage
      entityType="workshop"
      entityId={id}
      roleId={roleId}
      user={user}
      rolesQuery={rolesQuery}
      permissionsQuery={permissionsQuery}
      updateMutation={updateMutation}
      buildUpdateInput={buildWorkshopRoleUpdateInput}
    />
  );
}
