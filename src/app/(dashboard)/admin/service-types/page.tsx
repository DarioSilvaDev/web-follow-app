"use client";

/**
 * Catálogo de tipos de atención del workspace admin — /admin/service-types.
 *
 * Contrato backend (administration module, prefijo admin → workspace PLATFORM):
 * - GET    /api/admin/service-types → ServiceTypeResponseDto[] (con
 *          usageCount y especialidades vinculadas; sin envoltura)
 * - POST   /api/admin/service-types { code, name, description?, isActive? }
 * - PATCH  /api/admin/service-types/:id (mismos campos, todos opcionales)
 * - DELETE /api/admin/service-types/:id → 409 si está en uso por atenciones:
 *          la alternativa es desactivarlo (isActive=false)
 * - PUT    /api/admin/service-types/:id/specialties { specialtyIds }
 *          → reemplaza el set completo; [] desvincula todo
 *
 * Permisos (gates de UX): admin.service-types.list para la sección y
 * create/update/delete/link para cada acción. El backend es la autoridad.
 */
import { useEffect, useState } from "react";
import { Plus, Wrench } from "lucide-react";
import { AdminNoAccessState } from "@/components/admin/admin-no-access-state";
import {
  ConfirmDialog,
  ServiceTypeFilters,
  ServiceTypeFormDialog,
  ServiceTypeMobileList,
  ServiceTypeSpecialtiesDialog,
  ServiceTypeTable,
  type ServiceTypeFormData,
} from "@/components/admin";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PERMISSIONS } from "@/constants/permissions";
import {
  useAdminServiceTypes,
  useAdminSpecialties,
  useCreateAdminServiceType,
  useDeleteAdminServiceType,
  useSetAdminServiceTypeSpecialties,
  useUpdateAdminServiceType,
} from "@/hooks/admin";
import { useAuth } from "@/hooks/use-auth";
import { useServiceTypeFilters } from "@/hooks/use-service-type-filters";
import { can } from "@/lib/admin-access";
import {
  resolveCreateServiceTypeError,
  resolveDeleteServiceTypeError,
  resolveServiceTypesListError,
  resolveSetServiceTypeSpecialtiesError,
  resolveUpdateServiceTypeError,
} from "@/lib/service-catalog-errors";
import type { AdminServiceTypeItem } from "@/types/admin";

const BANNER_DURATION_MS = 4000;

export default function AdminServiceTypesPage() {
  const { user } = useAuth();

  // Gate defensivo de UX (el backend es la autoridad real). Early return
  // antes de montar el contenido: los hooks de datos viven en
  // AdminServiceTypesContent.
  if (!can(user, PERMISSIONS.adminServiceTypesList)) {
    return <AdminNoAccessState />;
  }

  return <AdminServiceTypesContent />;
}

function AdminServiceTypesContent() {
  const { user } = useAuth();

  const [openCreate, setOpenCreate] = useState(false);
  const [editItem, setEditItem] = useState<AdminServiceTypeItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<AdminServiceTypeItem | null>(
    null,
  );
  const [linkItem, setLinkItem] = useState<AdminServiceTypeItem | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const canCreate = can(user, PERMISSIONS.adminServiceTypesCreate);
  const canUpdate = can(user, PERMISSIONS.adminServiceTypesUpdate);
  const canDelete = can(user, PERMISSIONS.adminServiceTypesDelete);
  const canLink = can(user, PERMISSIONS.adminServiceTypesLink);

  const serviceTypesQuery = useAdminServiceTypes();
  // Catálogo de especialidades solo si el usuario puede vincular.
  const specialtiesQuery = useAdminSpecialties({ enabled: canLink });

  const createMutation = useCreateAdminServiceType();
  const updateMutation = useUpdateAdminServiceType();
  const deleteMutation = useDeleteAdminServiceType();
  const linkMutation = useSetAdminServiceTypeSpecialties();

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_DURATION_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  const serviceTypes = serviceTypesQuery.data ?? [];
  // Una sola fuente de búsqueda/filtros para mobile y desktop.
  const filters = useServiceTypeFilters(serviceTypes);

  // Toggle de estado en vuelo (PATCH isActive desde la tabla).
  const togglingId =
    updateMutation.isPending &&
    updateMutation.variables?.input.isActive !== undefined
      ? updateMutation.variables.id
      : null;

  const openCreateDialog = () => {
    createMutation.reset();
    setOpenCreate(true);
  };

  const openEditDialog = (serviceType: AdminServiceTypeItem) => {
    updateMutation.reset();
    setEditItem(serviceType);
  };

  const openLinkDialog = (serviceType: AdminServiceTypeItem) => {
    linkMutation.reset();
    setLinkItem(serviceType);
  };

  const handleCreate = (data: ServiceTypeFormData) => {
    createMutation.mutate(
      {
        code: data.code,
        name: data.name,
        ...(data.description ? { description: data.description } : {}),
        isActive: data.isActive,
      },
      {
        onSuccess: () => {
          setOpenCreate(false);
          setBanner("Tipo de atención creado.");
        },
      },
    );
  };

  const handleUpdate = (data: ServiceTypeFormData) => {
    if (!editItem) return;
    updateMutation.mutate(
      {
        id: editItem.id,
        input: {
          code: data.code,
          name: data.name,
          // El contrato no acepta null: "" limpia la descripción.
          description: data.description,
          isActive: data.isActive,
        },
      },
      {
        onSuccess: () => {
          setEditItem(null);
          setBanner("Tipo de atención actualizado.");
        },
      },
    );
  };

  const handleToggleActive = (serviceType: AdminServiceTypeItem) => {
    const nextActive = !serviceType.isActive;
    updateMutation.mutate(
      { id: serviceType.id, input: { isActive: nextActive } },
      {
        onSuccess: () => {
          setBanner(
            nextActive
              ? "Tipo de atención activado."
              : "Tipo de atención desactivado.",
          );
        },
        onError: (error) => {
          setBanner(resolveUpdateServiceTypeError(error));
        },
      },
    );
  };

  const handleDelete = () => {
    if (!deleteItem) return;
    deleteMutation.mutate(deleteItem.id, {
      onSuccess: () => {
        setDeleteItem(null);
        setBanner("Tipo de atención eliminado.");
      },
      onError: (error) => {
        setDeleteItem(null);
        setBanner(resolveDeleteServiceTypeError(error));
      },
    });
  };

  const handleLink = (specialtyIds: string[]) => {
    if (!linkItem) return;
    linkMutation.mutate(
      { id: linkItem.id, specialtyIds },
      {
        onSuccess: () => {
          setLinkItem(null);
          setBanner("Especialidades vinculadas.");
        },
      },
    );
  };

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Tipos de atención
          </h1>
          <p className="text-sm text-muted-foreground">
            Gestioná el catálogo de tipos de atención, su estado y las
            especialidades que cubre cada uno.
          </p>
        </div>
      </div>

      {banner && (
        <p
          role="status"
          className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {banner}
        </p>
      )}

      <div className="pb-24">
        {serviceTypesQuery.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl border bg-muted/50"
              />
            ))}
          </div>
        ) : serviceTypesQuery.isError ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                No se pudieron cargar los datos
              </CardTitle>
              <CardDescription>
                {resolveServiceTypesListError()}
              </CardDescription>
            </CardHeader>
          </Card>
        ) : serviceTypes.length === 0 ? (
          <Card>
            <EmptyState
              icon={Wrench}
              title="No hay tipos de atención registrados"
              description={
                canCreate
                  ? "Creá el primer tipo de atención y vinculá las especialidades que cubre."
                  : "No tenés permisos para crear tipos de atención."
              }
            />
          </Card>
        ) : (
          <>
            <ServiceTypeFilters filters={filters} />
            <ServiceTypeMobileList
              serviceTypes={filters.filtered}
              canUpdate={canUpdate}
              canDelete={canDelete}
              canLink={canLink}
              onEdit={openEditDialog}
              onDelete={setDeleteItem}
              onLink={openLinkDialog}
              onToggleActive={handleToggleActive}
              togglingId={togglingId}
            />
            <ServiceTypeTable
              serviceTypes={filters.filtered}
              canUpdate={canUpdate}
              canDelete={canDelete}
              canLink={canLink}
              onEdit={openEditDialog}
              onDelete={setDeleteItem}
              onLink={openLinkDialog}
              onToggleActive={handleToggleActive}
              togglingId={togglingId}
            />
          </>
        )}
      </div>

      {canCreate && (
        <Button
          onClick={openCreateDialog}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)_+_1.25rem)] right-5 z-40 h-12 gap-2 rounded-full px-4 shadow-lg"
        >
          <Plus className="h-4 w-4" />
          Nuevo tipo
        </Button>
      )}

      <ServiceTypeFormDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        mode="create"
        onSubmit={handleCreate}
        isPending={createMutation.isPending}
        error={
          createMutation.isError
            ? resolveCreateServiceTypeError(createMutation.error)
            : null
        }
      />

      {editItem && (
        <ServiceTypeFormDialog
          key={editItem.id}
          open
          onOpenChange={(open) => {
            if (!open && !updateMutation.isPending) setEditItem(null);
          }}
          mode="edit"
          serviceType={editItem}
          onSubmit={handleUpdate}
          isPending={updateMutation.isPending}
          error={
            updateMutation.isError
              ? resolveUpdateServiceTypeError(updateMutation.error)
              : null
          }
        />
      )}

      <ServiceTypeSpecialtiesDialog
        open={linkItem !== null}
        onOpenChange={(open) => {
          if (!open && !linkMutation.isPending) setLinkItem(null);
        }}
        serviceType={linkItem}
        specialties={specialtiesQuery.data ?? []}
        isLoadingSpecialties={specialtiesQuery.isLoading}
        onSubmit={handleLink}
        isPending={linkMutation.isPending}
        error={
          linkMutation.isError
            ? resolveSetServiceTypeSpecialtiesError(linkMutation.error)
            : null
        }
      />

      <ConfirmDialog
        open={deleteItem !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteItem(null);
        }}
        title={
          deleteItem
            ? `¿Eliminar el tipo de atención “${deleteItem.name}”?`
            : ""
        }
        description={
          deleteItem
            ? deleteItem.usageCount > 0
              ? `Este tipo está en uso por ${deleteItem.usageCount} atención(es). El backend no permitirá eliminarlo: desactivalo para dejar de usarlo sin perder la trazabilidad.`
              : "Esta acción no se puede deshacer. Las especialidades vinculadas se desasocian."
            : ""
        }
        confirmLabel="Eliminar tipo de atención"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </>
  );
}
