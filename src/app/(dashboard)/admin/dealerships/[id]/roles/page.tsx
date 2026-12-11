"use client";

/**
 * Listado y CRUD de roles de concesionaria — /admin/dealerships/:id/roles.
 *
 * Endpoints (sin envoltura { data, meta }):
 * - GET    /api/admin/dealerships/:id/roles
 * - POST   /api/admin/dealerships/:id/roles
 *   Body: { code, name, description?, priority, permissionCodes[] }
 * - PATCH  /api/admin/dealerships/:id/roles/:roleId
 * - DELETE /api/admin/dealerships/:id/roles/:roleId  (400 si tiene miembros/invitaciones)
 *
 * Edición mediante ruta dinámica /admin/dealerships/:id/roles/:roleId
 * (roles/[roleId]/page.tsx).
 *
 * Los permisos del módulo 'admin' son visibles en el selector; el backend
 * rechaza con 400 si se asignan a un rol de tenant.
 *
 * Los nombres de permiso (admin.dealerships.roles.*) son gates de UX.
 * La UI compartida con taller vive en
 * components/admin/tenant-roles-admin-page.tsx.
 */
import { useParams } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import {
  useDealershipRoles,
  useCreateDealershipRole,
  useUpdateDealershipRole,
  useDeleteDealershipRole,
  usePermissions,
} from "@/hooks/admin";
import { TenantRolesAdminPage } from "@/components/admin/tenant-roles-admin-page";

export default function AdminDealershipRolesPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const { id } = params;

  const rolesQuery = useDealershipRoles(id);
  const permissionsQuery = usePermissions();

  const createMutation = useCreateDealershipRole(id);
  const updateMutation = useUpdateDealershipRole(id);
  const deleteMutation = useDeleteDealershipRole(id);

  return (
    <TenantRolesAdminPage
      entityType="dealership"
      entityId={id}
      user={user}
      rolesQuery={rolesQuery}
      permissionsQuery={permissionsQuery}
      createMutation={createMutation}
      updateMutation={updateMutation}
      deleteMutation={deleteMutation}
    />
  );
}
