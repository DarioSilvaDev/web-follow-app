"use client";

/* eslint-disable react-hooks/set-state-in-effect -- feedback de mutaciones en banner (patrón del repo) */

/**
 * Edición de un rol de tenant (taller / concesionaria).
 *
 * Reusa el listado de roles de la entidad y localiza el rol por id. Al
 * guardar, PATCH /api/admin/{workshops|dealerships}/:id/roles/:roleId y vuelve
 * al listado.
 *
 * La política sobre roles del sistema difiere por entidad y está explícita en
 * `TENANT_ROLE_EDIT_VARIANTS`:
 * - Taller (D-8): el editor deja la identidad en solo lectura y el PATCH lleva
 *   únicamente `permissionCodes`.
 * - Concesionaria: el rol del sistema no se puede editar.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PERMISSIONS, type PermissionCode } from "@/constants/permissions";
import Link from "next/link";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminBackLink } from "@/components/admin/admin-back-link";
import { EntityNotFoundState } from "@/components/admin/entity-not-found-state";
import { Callout } from "@/components/ui/callout";
import { can } from "@/lib/admin-access";
import {
  resolveUpdateTenantRoleError,
  resolveListTenantRolesError,
} from "@/lib/permission-errors";
import type {
  Permission,
  TenantRole,
  TenantRoleEntity,
  UpdateTenantRoleInput,
} from "@/types/permission";
import type { SessionUser } from "@/types/auth";
import { RoleFormDialog } from "@/components/admin";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/** Estado del listado de roles (subconjunto estructural de UseQueryResult). */
export interface TenantRoleEditQueryState {
  data?: TenantRole[];
  isLoading: boolean;
  isError: boolean;
}

/** Estado del catálogo de permisos para el selector. */
export interface TenantRoleEditPermissionsState {
  data?: Permission[];
  isLoading: boolean;
}

export interface TenantRoleEditMutationState {
  mutate: (variables: {
    roleId: string;
    input: UpdateTenantRoleInput;
  }) => void;
  isSuccess: boolean;
  isError: boolean;
  error: unknown;
}

export interface TenantRoleEditPageProps {
  entityType: TenantRoleEntity;
  entityId: string;
  roleId: string;
  user: SessionUser | null | undefined;
  rolesQuery: TenantRoleEditQueryState;
  permissionsQuery: TenantRoleEditPermissionsState;
  updateMutation: TenantRoleEditMutationState;
  /**
   * Transforma los datos del formulario antes del PATCH. Taller lo usa para
   * D-8 (rol del sistema → solo `permissionCodes`).
   */
  buildUpdateInput?: (
    isSystemRole: boolean,
    data: UpdateTenantRoleInput,
  ) => UpdateTenantRoleInput;
}

interface TenantRoleEditVariant {
  backLabel: string;
  /** Permiso que habilita la edición (gate de UX). */
  managePermission: PermissionCode;
  /**
   * - "edit-permissions": el rol del sistema se edita solo en permisos.
   * - "blocked": el rol del sistema no se puede editar.
   */
  systemRoleMode: "edit-permissions" | "blocked";
}

const TENANT_ROLE_EDIT_VARIANTS: Record<
  TenantRoleEntity,
  TenantRoleEditVariant
> = {
  workshop: {
    backLabel: "Volver a roles del taller",
    managePermission: PERMISSIONS.adminWorkshopsRolesManage,
    systemRoleMode: "edit-permissions",
  },
  dealership: {
    backLabel: "Volver a roles de la concesionaria",
    managePermission: PERMISSIONS.adminDealershipsRolesManage,
    systemRoleMode: "blocked",
  },
};

export function TenantRoleEditPage({
  entityType,
  entityId,
  roleId,
  user,
  rolesQuery,
  permissionsQuery,
  updateMutation,
  buildUpdateInput,
}: TenantRoleEditPageProps) {
  const variant = TENANT_ROLE_EDIT_VARIANTS[entityType];
  const router = useRouter();
  const rolesHref = `/admin/${entityType}s/${entityId}/roles`;

  const [openEdit, setOpenEdit] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [selectedPermissionCodes, setSelectedPermissionCodes] = useState<
    string[]
  >([]);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    if (updateMutation.isSuccess) {
      setOpenEdit(false);
      setBanner("Rol actualizado.");
      router.replace(rolesHref);
    }
  }, [updateMutation.isSuccess, router, rolesHref]);

  useEffect(() => {
    if (updateMutation.isError) {
      setBanner(resolveUpdateTenantRoleError(updateMutation.error));
    }
  }, [updateMutation.isError, updateMutation.error]);

  const roles: TenantRole[] = rolesQuery.data ?? [];
  const role = roles.find((r) => r.id === roleId) ?? null;
  // D-8: los roles isSystem de taller se editan solo en permisos (gate por
  // permiso, no por código de rol). Esta bandera solo configura el formulario.
  const isSystemRole = Boolean(role?.isSystem);

  // Inicializar permisos seleccionados con los del rol en edición.
  useEffect(() => {
    if (role) {
      setSelectedPermissionCodes(role.permissionCodes);
    }
  }, [role]);

  const handleUpdate = (data: UpdateTenantRoleInput) => {
    updateMutation.mutate({
      roleId,
      input: buildUpdateInput ? buildUpdateInput(isSystemRole, data) : data,
    });
  };

  const handlePermissionChange = (codes: string[]) => {
    setSelectedPermissionCodes(codes);
  };

  if (rolesQuery.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            No se pudieron cargar los datos
          </CardTitle>
          <CardDescription>{resolveListTenantRolesError()}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!can(user, variant.managePermission)) {
    return <EntityNotFoundState />;
  }

  if (rolesQuery.isLoading || !role) {
    return <EntityNotFoundState />;
  }

  if (
    variant.systemRoleMode === "blocked" &&
    isSystemRole
  ) {
    return (
      <>
        <AdminBackLink href={rolesHref} label={variant.backLabel} />
        <Callout variant="info" role="status">
          Este rol es del sistema y no se puede editar. Creá un rol propio para
          personalizar sus permisos.
        </Callout>
      </>
    );
  }

  return (
    <>
      <AdminBackLink href={rolesHref} label={variant.backLabel} />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Editar rol</h1>
        <p className="text-sm text-muted-foreground">
          Editando {role.code} (prioridad {role.priority}).
        </p>
      </div>

      {isSystemRole && variant.systemRoleMode === "edit-permissions" && (
        <Callout variant="info" role="status">
          <p>
            Rol del sistema: podés cambiar sus permisos. Su identidad no se
            puede modificar.
          </p>
          <p className="mt-1">
            Los permisos de recuperación del Owner no se pueden quitar.
          </p>
        </Callout>
      )}

      {banner && (
        <p
          role="status"
          className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {banner}
        </p>
      )}

      <RoleFormDialog
        open={openEdit}
        onOpenChange={setOpenEdit}
        mode="edit"
        entityType={entityType}
        role={role}
        identityReadOnly={
          isSystemRole && variant.systemRoleMode === "edit-permissions"
        }
        permissions={permissionsQuery.data ?? []}
        permissionsLoading={permissionsQuery.isLoading}
        selectedPermissionCodes={selectedPermissionCodes}
        onPermissionChange={handlePermissionChange}
        onSubmit={handleUpdate}
      />

      {!openEdit && (
        <div className="mt-4">
          <Link
            href={rolesHref}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "gap-1.5",
            )}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al listado
          </Link>
        </div>
      )}
    </>
  );
}
