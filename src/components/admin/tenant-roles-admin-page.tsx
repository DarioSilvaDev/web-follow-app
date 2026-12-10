"use client";

/* eslint-disable react-hooks/set-state-in-effect -- feedback de mutaciones en banner (patrón del repo) */

/**
 * Página admin de roles de tenant (taller / concesionaria).
 *
 * El contrato de datos (`TenantRole`), el CRUD y la UX son idénticos entre
 * entidades: la página concreta solo aporta los hooks (API + query keys) y
 * este componente resuelve estado, feedback de mutaciones, paginación,
 * listado y diálogos. Las diferencias reales entre taller y concesionaria
 * (copy, permisos de gate y tratamiento de roles del sistema) viven en
 * `TENANT_ROLES_PAGE_VARIANTS`, explícitas y sin ramas dispersas.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { Edit2, Plus, Trash2 } from "lucide-react";
import { PERMISSIONS, type PermissionCode } from "@/constants/permissions";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AdminNoAccessState } from "@/components/admin/admin-no-access-state";
import { AdminBackLink } from "@/components/admin/admin-back-link";
import { can } from "@/lib/admin-access";
import {
  resolveCreateTenantRoleError,
  resolveDeleteTenantRoleError,
  resolveListTenantRolesError,
  resolveUpdateTenantRoleError,
} from "@/lib/permission-errors";
import type {
  CreateTenantRoleInput,
  Permission,
  TenantRole,
  TenantRoleEntity,
  UpdateTenantRoleInput,
} from "@/types/permission";
import type { SessionUser } from "@/types/auth";
import { EntityRoleHeader, RoleFormDialog, ConfirmDialog } from "@/components/admin";
import { cn } from "@/lib/utils";

const BANNER_DURATION_MS = 4000;
const ITEMS_PER_PAGE = 10;

/** Estado de la query de roles (subconjunto estructural de UseQueryResult). */
export interface TenantRolesQueryState {
  data?: TenantRole[];
  isLoading: boolean;
  isError: boolean;
}

/** Estado del catálogo de permisos para el selector. */
export interface TenantPermissionsQueryState {
  data?: Permission[];
  isLoading: boolean;
}

export interface TenantRoleCreateMutationState {
  mutate: (input: CreateTenantRoleInput) => void;
  isSuccess: boolean;
  isError: boolean;
  error: unknown;
}

export interface TenantRoleUpdateMutationState {
  mutate: (variables: {
    roleId: string;
    input: UpdateTenantRoleInput;
  }) => void;
  isSuccess: boolean;
  isError: boolean;
  error: unknown;
}

export interface TenantRoleDeleteMutationState {
  mutate: (roleId: string) => void;
  isPending: boolean;
  isSuccess: boolean;
  isError: boolean;
  error: unknown;
}

export interface TenantRolesAdminPageProps {
  entityType: TenantRoleEntity;
  entityId: string;
  user: SessionUser | null | undefined;
  rolesQuery: TenantRolesQueryState;
  permissionsQuery: TenantPermissionsQueryState;
  createMutation: TenantRoleCreateMutationState;
  updateMutation: TenantRoleUpdateMutationState;
  deleteMutation: TenantRoleDeleteMutationState;
}

interface TenantRolesPageVariant {
  backHref: string;
  backLabel: string;
  title: string;
  description: string;
  /** Permiso que habilita ver la página (gate de UX). */
  gatePermission: PermissionCode;
  /** Permiso que habilita crear/editar/eliminar roles. */
  managePermission: PermissionCode;
  emptyStateCreateDescription: string;
  emptyStateNoPermissionDescription: string;
  systemBadgeTitle: string;
  /** Agrega " · solo lectura" a la meta de un rol del sistema. */
  systemMetaSuffix: boolean;
  /**
   * Acciones sobre roles del sistema:
   * - "disable": se muestran, con Eliminar deshabilitado (taller, D-8).
   * - "hide": no se muestran (concesionaria).
   */
  systemRoleActions: "disable" | "hide";
}

const TENANT_ROLES_PAGE_VARIANTS: Record<
  TenantRoleEntity,
  TenantRolesPageVariant
> = {
  workshop: {
    backHref: "/admin/workshops",
    backLabel: "Volver a talleres",
    title: "Roles del taller",
    description: "Gestioná los roles de este taller y sus permisos.",
    gatePermission: PERMISSIONS.adminWorkshopsRoles,
    managePermission: PERMISSIONS.adminWorkshopsRolesManage,
    emptyStateCreateDescription:
      "Creá el primer rol para asignar permisos a los miembros del taller.",
    emptyStateNoPermissionDescription:
      "No tenés permisos para crear roles de taller.",
    systemBadgeTitle:
      "Rol del sistema: podés cambiar sus permisos. Su identidad no se puede modificar.",
    systemMetaSuffix: false,
    systemRoleActions: "disable",
  },
  dealership: {
    backHref: "/admin/dealerships",
    backLabel: "Volver a concesionarias",
    title: "Roles de la concesionaria",
    description:
      "Gestioná los roles de esta concesionaria y sus permisos.",
    gatePermission: PERMISSIONS.adminDealershipsMembers,
    managePermission: PERMISSIONS.adminDealershipsRolesManage,
    emptyStateCreateDescription:
      "Creá el primer rol para asignar permisos a los miembros de la concesionaria.",
    emptyStateNoPermissionDescription:
      "No tenés permisos para crear roles de concesionaria.",
    systemBadgeTitle: "Rol del sistema: no se puede editar ni eliminar",
    systemMetaSuffix: true,
    systemRoleActions: "hide",
  },
};

export function TenantRolesAdminPage({
  entityType,
  entityId,
  user,
  rolesQuery,
  permissionsQuery,
  createMutation,
  updateMutation,
  deleteMutation,
}: TenantRolesAdminPageProps) {
  const variant = TENANT_ROLES_PAGE_VARIANTS[entityType];
  const rolesBasePath = `/admin/${entityType}s/${entityId}/roles`;

  const [openCreate, setOpenCreate] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [selectedPermissionCodes, setSelectedPermissionCodes] = useState<
    string[]
  >([]);
  const [currentPage, setCurrentPage] = useState(1);

  // El backend usa UN solo permiso para create/update/delete de roles de tenant.
  const canManage = can(user, variant.managePermission);
  const canCreate = canManage;

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_DURATION_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    if (createMutation.isSuccess) {
      setOpenCreate(false);
      setSelectedPermissionCodes([]);
      setCurrentPage(1);
      setBanner("Rol creado.");
    }
  }, [createMutation.isSuccess]);

  useEffect(() => {
    if (createMutation.isError) {
      setBanner(resolveCreateTenantRoleError(createMutation.error));
    }
  }, [createMutation.isError, createMutation.error]);

  useEffect(() => {
    if (updateMutation.isSuccess) {
      setBanner("Rol actualizado.");
    }
  }, [updateMutation.isSuccess]);

  useEffect(() => {
    if (updateMutation.isError) {
      setBanner(resolveUpdateTenantRoleError(updateMutation.error));
    }
  }, [updateMutation.isError, updateMutation.error]);

  useEffect(() => {
    if (deleteMutation.isSuccess) {
      setDeleteId(null);
      setBanner("Rol eliminado.");
    }
  }, [deleteMutation.isSuccess]);

  useEffect(() => {
    if (deleteMutation.isError) {
      setBanner(resolveDeleteTenantRoleError(deleteMutation.error));
    }
  }, [deleteMutation.isError, deleteMutation.error]);

  const roles: TenantRole[] = rolesQuery.data ?? [];
  const roleToDelete = roles.find((r) => r.id === deleteId) ?? null;

  const handleCreate = (data: CreateTenantRoleInput) => {
    createMutation.mutate(data);
  };

  const handleDelete = (roleId: string) => {
    deleteMutation.mutate(roleId);
  };

  const handlePermissionChange = (codes: string[]) => {
    setSelectedPermissionCodes(codes);
  };

  // Paginación del lado del cliente (el backend no pagina este endpoint).
  const paginatedRoles = roles.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE,
  );
  const totalPages = Math.ceil(roles.length / ITEMS_PER_PAGE) || 1;

  if (!can(user, variant.gatePermission)) {
    return <AdminNoAccessState />;
  }

  const showActions = (role: TenantRole) =>
    canManage &&
    (variant.systemRoleActions === "disable" || !role.isSystem);

  return (
    <>
      <AdminBackLink href={variant.backHref} label={variant.backLabel} />

      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{variant.title}</h1>
          <p className="text-sm text-muted-foreground">{variant.description}</p>
        </div>
        {canCreate && (
          <Link
            href="#create"
            onClick={(e) => {
              e.preventDefault();
              setOpenCreate(true);
            }}
            className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo rol
          </Link>
        )}
      </div>

      <EntityRoleHeader
        entityType={entityType}
        entityId={entityId}
        entityName={undefined}
      />

      {banner && (
        <p
          role="status"
          className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {banner}
        </p>
      )}

      {rolesQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl border bg-muted/50"
            />
          ))}
        </div>
      ) : rolesQuery.isError ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              No se pudieron cargar los datos
            </CardTitle>
            <CardDescription>{resolveListTenantRolesError()}</CardDescription>
          </CardHeader>
        </Card>
      ) : roles.length === 0 ? (
        <Card>
          <EmptyState
            icon={Plus}
            title="No hay roles registrados"
            description={
              canCreate
                ? variant.emptyStateCreateDescription
                : variant.emptyStateNoPermissionDescription
            }
            action={
              canCreate && (
                <Link
                  href="#create"
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenCreate(true);
                  }}
                  className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nuevo rol
                </Link>
              )
            }
          />
        </Card>
      ) : (
        <ul className="overflow-hidden rounded-xl border bg-card shadow-sm">
          {paginatedRoles.map((role) => (
            <li
              key={role.id}
              className="border-b border-border last:border-b-0"
            >
              <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium text-foreground">
                      {role.name}
                    </p>
                    {role.isSystem && (
                      <Badge variant="secondary" title={variant.systemBadgeTitle}>
                        Sistema
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {role.code} · prioridad {role.priority} ·
                    {role.permissionCodes.length} permiso(s)
                    {variant.systemMetaSuffix && role.isSystem && " · solo lectura"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {showActions(role) && (
                    <Link
                      href={`${rolesBasePath}/${role.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "gap-1",
                      )}
                    >
                      <Edit2 className="h-3 w-3" />
                      Editar
                    </Link>
                  )}
                  {showActions(role) &&
                    (variant.systemRoleActions === "disable" ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={Boolean(role.isSystem)}
                        title={
                          role.isSystem
                            ? "Los roles del sistema no se pueden eliminar."
                            : undefined
                        }
                        aria-label={`Eliminar rol ${role.name}`}
                        onClick={() => {
                          setDeleteId(role.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setDeleteId(role.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(currentPage - 1)}
          >
            Anterior
          </Button>
          <span className="text-xs text-muted-foreground">
            Página {currentPage} de {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(currentPage + 1)}
          >
            Siguiente
          </Button>
        </div>
      )}

      <RoleFormDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        mode="create"
        entityType={entityType}
        permissions={permissionsQuery.data ?? []}
        permissionsLoading={permissionsQuery.isLoading}
        selectedPermissionCodes={selectedPermissionCodes}
        onPermissionChange={handlePermissionChange}
        onSubmit={handleCreate}
      />

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteId(null);
          }
        }}
        title={roleToDelete ? `¿Eliminar el rol “${roleToDelete.code}”?` : ""}
        description={
          roleToDelete
            ? "Esta acción no se puede deshacer. Las membresías que usan este rol quedarán sin rol asignado."
            : ""
        }
        confirmLabel="Eliminar rol"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteId) return;
          handleDelete(deleteId);
        }}
      />
    </>
  );
}
