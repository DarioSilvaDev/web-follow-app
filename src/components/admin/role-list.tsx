"use client";

import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { RoleRow } from "./role-row";
import type { TenantRole, TenantRoleEntity } from "@/types/permission";

export interface RoleListProps {
  /** Roles de la entidad. */
  roles: TenantRole[];
  /** Listado en carga. */
  isLoading?: boolean;
  /** Tipo de entidad (contrato). */
  entityType: TenantRoleEntity;
  /** Nombre de la entidad (copy del estado vacío). */
  entityName?: string;
  /** Edición/eliminación por id (contrato). */
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  /** Conteo de permisos por rol (key = role.id) (task). */
  permissionCounts?: Record<string, number>;
  /** Alta de rol (task). */
  onCreate?: () => void;
  /** Banners inline. */
  error?: string | null;
  success?: string | null;
  createLabel?: string;
}

export function RoleList({
  roles = [],
  isLoading = false,
  entityType,
  entityName,
  onEdit,
  onDelete,
  permissionCounts = {},
  onCreate,
  error = null,
  success = null,
  createLabel = "Crear rol",
}: RoleListProps) {
  const label = createLabel;

  if (isLoading) {
    return (
      <div className="flex h-[300px] items-center justify-center text-muted-foreground">
        Cargando roles…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        {onCreate && (
          <Button onClick={onCreate} className="shrink-0">
            {label}
          </Button>
        )}
      </div>

      {error && (
        <Callout variant="destructive" role="alert" className="mt-0">
          {error}
        </Callout>
      )}

      {success && (
        <Callout variant="success" role="status" className="mt-0">
          {success}
        </Callout>
      )}

      {roles.length === 0 ? (
        <EmptyState
          title={
            entityType === "workshop"
              ? "Este taller no tiene roles"
              : "Esta concesionaria no tiene roles"
          }
          description={
            entityType === "workshop"
              ? `Aún no hay roles creados para ${entityName ?? "este taller"}.`
              : `Aún no hay roles creados para ${entityName ?? "esta concesionaria"}.`
          }
          action={onCreate ? <Button onClick={onCreate}>{label}</Button> : null}
        />
      ) : (
        <div className="divide-y divide-muted/30 rounded-lg border">
          {roles.map((role) => (
            <div key={role.id} className="p-3">
              <RoleRow
                role={role}
                entityType={entityType}
                permissionCount={permissionCounts[role.id] ?? 0}
                onEdit={onEdit}
                onDelete={onDelete}
                isPending={false}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
