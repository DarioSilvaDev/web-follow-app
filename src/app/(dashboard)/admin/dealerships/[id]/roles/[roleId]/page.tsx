"use client";

/**
 * Edición de un rol de concesionaria — /admin/dealerships/:id/roles/:roleId.
 *
 * Reusa el listado de roles de la concesionaria y localiza el rol por id. Al
 * guardar, PATCH /api/admin/dealerships/:id/roles/:roleId y vuelve
 * al listado.
 *
 * La UI compartida con taller vive en
 * components/admin/tenant-role-edit-page.tsx.
 */
import { useParams } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import {
  useDealershipRoles,
  useUpdateDealershipRole,
  usePermissions,
} from "@/hooks/admin";
import { TenantRoleEditPage } from "@/components/admin/tenant-role-edit-page";

export default function AdminDealershipRoleEditPage() {
  const params = useParams<{ id: string; roleId: string }>();
  const { user } = useAuth();
  const { id, roleId } = params;

  const rolesQuery = useDealershipRoles(id);
  const permissionsQuery = usePermissions();
  const updateMutation = useUpdateDealershipRole(id);

  return (
    <TenantRoleEditPage
      entityType="dealership"
      entityId={id}
      roleId={roleId}
      user={user}
      rolesQuery={rolesQuery}
      permissionsQuery={permissionsQuery}
      updateMutation={updateMutation}
    />
  );
}
