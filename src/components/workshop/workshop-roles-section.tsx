"use client";

import { useState } from "react";
import { Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import {
  WorkshopListError,
  WorkshopListSkeleton,
} from "@/components/workshop/workshop-list-states";
import { WorkshopRoleFormDialog } from "@/components/workshop/workshop-role-form-dialog";
import { WorkshopSystemRolePermissionsDialog } from "@/components/workshop/workshop-system-role-permissions-dialog";
import { useAuth } from "@/hooks/use-auth";
import { useDeleteWorkshopRole } from "@/hooks/workshop/use-workshop-role-mutations";
import { useWorkshopMemberRoles } from "@/hooks/workshop/use-workshop-roles";
import { PERMISSIONS } from "@/constants/permissions";
import { canInWorkshop } from "@/lib/admin-access";
import {
  resolveDeleteWorkshopRoleError,
  resolveWorkshopRolesError,
} from "@/lib/workshop-role-errors";
import type { WorkshopRole } from "@/types/workshop";

interface WorkshopRolesSectionProps {
  workshopId: string;
  isWorkshopAdmin: boolean;
}

function permissionCount(role: WorkshopRole): number {
  return (role.permissions ?? []).filter((a) => a.permission?.code).length;
}

export function WorkshopRolesSection({
  workshopId,
  isWorkshopAdmin,
}: WorkshopRolesSectionProps) {
  const { user } = useAuth();
  const rolesQuery = useWorkshopMemberRoles(workshopId, isWorkshopAdmin);
  const deleteMutation = useDeleteWorkshopRole(workshopId);

  const [editingSystemRole, setEditingSystemRole] = useState<WorkshopRole | null>(null);
  const [editingCustomRole, setEditingCustomRole] = useState<WorkshopRole | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingRole, setDeletingRole] = useState<WorkshopRole | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!isWorkshopAdmin) return null;

  const canCreate = canInWorkshop(user, workshopId, PERMISSIONS.workshopRolesCreate);
  const canUpdate = canInWorkshop(user, workshopId, PERMISSIONS.workshopRolesUpdate);
  const canDelete = canInWorkshop(user, workshopId, PERMISSIONS.workshopRolesDelete);

  const roles = [...(rolesQuery.data ?? [])].sort((a, b) => b.priority - a.priority);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-medium">Roles del taller</h3>
          <p className="text-sm text-muted-foreground">
            Configurá los permisos de cada rol. Los roles del sistema mantienen su identidad fija.
          </p>
        </div>
        {canCreate && (
          <Button type="button" onClick={() => { setBanner(null); setActionError(null); setCreating(true); }}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            Crear rol
          </Button>
        )}
      </div>

      {banner && <Callout variant="success" role="status">{banner}</Callout>}
      {actionError && <Callout variant="destructive" role="alert">{actionError}</Callout>}

      {rolesQuery.isLoading && <WorkshopListSkeleton label="Cargando roles…" />}
      {rolesQuery.isError && (
        <WorkshopListError
          message={resolveWorkshopRolesError(rolesQuery.error)}
          onRetry={() => rolesQuery.refetch()}
        />
      )}
      {rolesQuery.isSuccess && roles.length === 0 && (
        <EmptyState
          icon={ShieldCheck}
          title="Todavía no hay roles"
          description="Los roles definen qué puede hacer cada miembro del taller."
        />
      )}
      {rolesQuery.isSuccess && roles.length > 0 && (
        <ul aria-label="Roles del taller" className="flex flex-col gap-2">
          {roles.map((role) => {
            const count = permissionCount(role);
            return (
              <li
                key={role.id}
                aria-label={`Rol: ${role.name}`}
                className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">{role.name}</span>
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{role.code}</code>
                    {role.isSystem && <Badge variant="secondary">Sistema</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Prioridad: {role.priority} · {count} {count === 1 ? "permiso" : "permisos"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {role.isSystem && canUpdate && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      onClick={() => { setBanner(null); setActionError(null); setEditingSystemRole(role); }}
                      aria-label={`Editar permisos de ${role.name}`}
                    >
                      Editar permisos
                    </Button>
                  )}
                  {!role.isSystem && canUpdate && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      onClick={() => { setBanner(null); setActionError(null); setEditingCustomRole(role); }}
                      aria-label={`Editar rol ${role.name}`}
                    >
                      <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Editar
                    </Button>
                  )}
                  {!role.isSystem && canDelete && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11 text-destructive hover:text-destructive"
                      onClick={() => { setBanner(null); setActionError(null); setDeletingRole(role); }}
                      aria-label={`Eliminar rol ${role.name}`}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                      Eliminar
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editingSystemRole && (
        <WorkshopSystemRolePermissionsDialog
          key={editingSystemRole.id}
          open={editingSystemRole !== null}
          onOpenChange={(open) => { if (!open) setEditingSystemRole(null); }}
          workshopId={workshopId}
          role={editingSystemRole}
          onSaved={(roleName) => { setBanner(`Permisos actualizados para ${roleName}.`); }}
        />
      )}

      {creating && (
        <WorkshopRoleFormDialog
          open={creating}
          onOpenChange={setCreating}
          workshopId={workshopId}
          onSaved={(message) => setBanner(message)}
        />
      )}

      {editingCustomRole && (
        <WorkshopRoleFormDialog
          key={editingCustomRole.id}
          open={editingCustomRole !== null}
          onOpenChange={(open) => { if (!open) setEditingCustomRole(null); }}
          workshopId={workshopId}
          role={editingCustomRole}
          onSaved={(message) => setBanner(message)}
        />
      )}

      <ConfirmDialog
        open={deletingRole !== null}
        onOpenChange={(open) => { if (!open) setDeletingRole(null); }}
        title="Eliminar rol"
        description={deletingRole ? `¿Seguro que querés eliminar el rol "${deletingRole.name}"? Esta acción no se puede deshacer.` : undefined}
        confirmLabel="Eliminar"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deletingRole) return;
          deleteMutation.mutate(deletingRole.id, {
            onSuccess: () => {
              setBanner(`Rol "${deletingRole.name}" eliminado.`);
              setDeletingRole(null);
            },
            onError: (error) => {
              setActionError(resolveDeleteWorkshopRoleError(error));
              setDeletingRole(null);
            },
          });
        }}
      />
    </div>
  );
}
