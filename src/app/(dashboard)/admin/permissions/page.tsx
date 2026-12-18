"use client";

/**
 * Listado y CRUD de permisos de plataforma — /admin/permissions.
 *
 * Endpoints (sin envoltura { data, meta }):
 * - GET    /api/admin/permissions?module=
 * - POST   /api/admin/permissions
 * - PATCH  /api/admin/permissions/:id
 * - DELETE /api/admin/permissions/:id  (409 si está en uso)
 *
 * Edición mediante ruta dinámica /admin/permissions/:id
 * (permissions/[id]/page.tsx). La eliminación usa un diálogo de confirmación.
 *
 * Los nombres de permiso (admin.permissions.*) son gates de UX; el backend
 * es la autoridad de enforcement sobre cada endpoint /admin.
 */
import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AdminNoAccessState } from "@/components/admin/admin-no-access-state";
import { useAuth } from "@/hooks/use-auth";
import { can } from "@/lib/admin-access";
import {
  resolveCreatePermissionError,
  resolveDeletePermissionError,
  resolveListPermissionsError,
} from "@/lib/permission-errors";
import {
  usePermissions,
  useCreatePermission,
  useDeletePermission,
} from "@/hooks/admin";
import type { Permission } from "@/types/permission";
import {
  PermissionList,
  PermissionFormDialog,
  ConfirmDialog,
} from "@/components/admin";

const BANNER_DURATION_MS = 4000;

export default function AdminPermissionsPage() {
  const { user } = useAuth();

  // Gate defensivo de UX (el backend es la autoridad real). Se resuelve en
  // este wrapper y NO entre hooks: el contenido, que concentra los hooks de
  // datos y mutaciones, solo se monta si hay permiso (antes el early return
  // estaba en medio de la lista de hooks → rules-of-hooks).
  if (!can(user, "admin.permissions.list")) {
    return <AdminNoAccessState />;
  }

  return <AdminPermissionsContent />;
}

function AdminPermissionsContent() {
  const { user } = useAuth();
  const router = useRouter();

  const [openCreate, setOpenCreate] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [selectedModule, setSelectedModule] = useState("all");
  const [codeSearch, setCodeSearch] = useState("");

  const canCreate = can(user, "admin.permissions.create");

  const permissionsQuery = usePermissions();

  const createMutation = useCreatePermission();
  const deleteMutation = useDeletePermission();

  // Banner transitorio (patrón paneles del repo).
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_DURATION_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  const permissions: Permission[] = permissionsQuery.data ?? [];
  const permissionToDelete =
    permissions.find((p) => p.id === deleteId) ?? null;

  // Feedback de mutaciones en callbacks: los hooks ya invalidan queryKeys en
  // onSuccess. Evita setState dentro de useEffect (react-hooks/set-state-in-effect).
  const handleCreate = (data: {
    module: string;
    resource: string;
    action: string;
    description?: string;
  }) => {
    createMutation.mutate(data, {
      onSuccess: () => {
        setOpenCreate(false);
        setBanner("Permiso creado.");
      },
      onError: (error) => {
        setBanner(resolveCreatePermissionError(error));
      },
    });
  };

  const handleDelete = (id: string) => {
    deleteMutation.mutate(id, {
      onSuccess: () => {
        setDeleteId(null);
        setBanner("Permiso eliminado.");
      },
      onError: (error) => {
        setBanner(resolveDeletePermissionError(error));
      },
    });
  };

  const modules = Array.from(new Set(permissions.map((p) => p.module))).sort();

  return (
    <div className="flex flex-col gap-5 pb-24 sm:gap-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Permisos</h1>
          <p className="text-sm text-muted-foreground">
            Gestioná los permisos de plataforma (módulo / recurso / acción).
          </p>
        </div>
      </div>

      {banner && (
        <p role="status" className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
          {banner}
        </p>
      )}

      {permissionsQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl border bg-muted/50"
            />
          ))}
        </div>
      ) : permissionsQuery.isError ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              No se pudieron cargar los datos
            </CardTitle>
            <CardDescription>{resolveListPermissionsError()}</CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <PermissionList
          permissions={permissions}
          isLoading={permissionsQuery.isLoading}
          modules={modules}
          selectedModule={selectedModule}
          onModuleChange={setSelectedModule}
          searchTerm={codeSearch}
          onSearchChange={setCodeSearch}
          onEdit={(id) => {
            // Redirige a la ruta de edición
            router.push(`/admin/permissions/${id}`);
          }}
          onDelete={(id) => setDeleteId(id)}
          error={permissionsQuery.isError ? resolveListPermissionsError() : null}
        />
      )}

      <PermissionFormDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        mode="create"
        modules={modules}
        onSubmit={handleCreate}
        showTrigger={false}
      />

      <ConfirmDialog
        open={deleteId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteId(null);
          }
        }}
        title={
          permissionToDelete
            ? `¿Eliminar el permiso “${permissionToDelete.code}”?`
            : ""
        }
        description={
          permissionToDelete
            ? "Esta acción no se puede deshacer. Los roles que lo tengan dejarán de contar con ese permiso."
            : ""
        }
        confirmLabel="Eliminar permiso"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (!deleteId) return;
          handleDelete(deleteId);
        }}
      />

      {/* Única CTA de la pantalla (reemplaza al botón superior y al del
          empty state). */}
      {canCreate && (
        <Button
          onClick={() => setOpenCreate(true)}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)_+_1.25rem)] right-5 z-40 h-12 gap-2 rounded-full px-4 shadow-lg"
        >
          <Plus className="h-4 w-4" />
          Nuevo permiso
        </Button>
      )}
    </div>
  );
}
