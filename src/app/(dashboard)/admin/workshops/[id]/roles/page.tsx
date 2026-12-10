"use client";

/**
 * Listado y CRUD de roles de taller — /admin/workshops/:id/roles.
 *
 * Endpoints (sin envoltura { data, meta }):
 * - GET    /api/admin/workshops/:id/roles
 * - POST   /api/admin/workshops/:id/roles
 *   Body: { code, name, description?, priority, permissionCodes[] }
 * - PATCH  /api/admin/workshops/:id/roles/:roleId
 * - DELETE /api/admin/workshops/:id/roles/:roleId  (400 si tiene miembros/invitaciones)
 *
 * Edición mediante ruta dinámica /admin/workshops/:id/roles/:roleId
 * (roles/[roleId]/page.tsx).
 *
 * Los permisos del módulo 'admin' son visibles en el selector; el backend
 * rechaza con 400 si se asignan a un rol de tenant.
 *
 * Los nombres de permiso (admin.workshops.roles.*) son gates de UX.
 * La UI compartida con concesionaria vive en
 * components/admin/tenant-roles-admin-page.tsx.
 */
import { useParams } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import {
  useWorkshopRoles,
  useCreateWorkshopRole,
  useUpdateWorkshopRole,
  useDeleteWorkshopRole,
  usePermissions,
} from "@/hooks/admin";
import { TenantRolesAdminPage } from "@/components/admin/tenant-roles-admin-page";

export default function AdminWorkshopRolesPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const { id } = params;

  const rolesQuery = useWorkshopRoles(id);
  const permissionsQuery = usePermissions();

  const createMutation = useCreateWorkshopRole(id);
  const updateMutation = useUpdateWorkshopRole(id);
  const deleteMutation = useDeleteWorkshopRole(id);

  return (
    <TenantRolesAdminPage
      entityType="workshop"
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
