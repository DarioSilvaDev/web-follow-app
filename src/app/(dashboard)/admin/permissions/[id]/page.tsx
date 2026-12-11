"use client";

/* eslint-disable react-hooks/set-state-in-effect -- feedback de mutaciones en banner (patr?n del repo) */

/**
 * Edición de un permiso — /admin/permissions/:id.
 *
 * No existe GET individual de permiso en el contrato, por lo que la página
 * reusa el listado (GET /api/admin/permissions) y localiza el permiso por id.
 * Si no se encuentra, muestra el estado de no encontrado.
 *
 * El formulario se edita a través de PermissionFormDialog (mode="edit")
 * abierto por defecto. Al guardar, PATCH /api/admin/permissions/:id y vuelve
 * al listado.
 */
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AdminBackLink } from "@/components/admin/admin-back-link";
import { EntityNotFoundState } from "@/components/admin/entity-not-found-state";
import { useAuth } from "@/hooks/use-auth";
import { can } from "@/lib/admin-access";
import {
  resolveUpdatePermissionError,
  resolveListPermissionsError,
} from "@/lib/permission-errors";
import { usePermissions, useUpdatePermission } from "@/hooks/admin";
import type { Permission } from "@/types/permission";
import { PermissionFormDialog } from "@/components/admin";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export default function AdminPermissionEditPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const { id } = params;

  const [openEdit, setOpenEdit] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);

  const permissionsQuery = usePermissions();
  const updateMutation = useUpdatePermission();

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    if (updateMutation.isSuccess) {
      setOpenEdit(false);
      setBanner("Permiso actualizado.");
      router.replace("/admin/permissions");
    }
  }, [updateMutation.isSuccess, router]);

  useEffect(() => {
    if (updateMutation.isError) {
      setBanner(resolveUpdatePermissionError(updateMutation.error));
    }
  }, [updateMutation.isError, updateMutation.error]);

  const permissions: Permission[] = permissionsQuery.data ?? [];
  const permission = permissions.find((p) => p.id === id) ?? null;

  const handleUpdate = (data: {
    module?: string;
    resource?: string;
    action?: string;
    description?: string;
  }) => {
    updateMutation.mutate({ id, input: data });
  };

  if (permissionsQuery.isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            No se pudieron cargar los datos
          </CardTitle>
          <CardDescription>{resolveListPermissionsError()}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!can(user, "admin.permissions.update")) {
    return <EntityNotFoundState />;
  }

  if (permissionsQuery.isLoading || !permission) {
    return <EntityNotFoundState />;
  }

  return (
    <>
      <AdminBackLink href="/admin/permissions" label="Volver a permisos" />
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Editar permiso</h1>
        <p className="text-sm text-muted-foreground">
          Editando {permission.module} / {permission.resource} /
          {permission.action} ({permission.code}).
        </p>
      </div>

      {banner && (
        <p role="status" className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          {banner}
        </p>
      )}

      <PermissionFormDialog
        open={openEdit}
        onOpenChange={setOpenEdit}
        mode="edit"
        permission={permission}
        modules={Array.from(new Set(permissions.map((p) => p.module))).sort()}
        onSubmit={handleUpdate}
      />

      {!openEdit && (
        <div className="mt-4">
          <Link
            href="/admin/permissions"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al listado
          </Link>
        </div>
      )}
    </>
  );
}
