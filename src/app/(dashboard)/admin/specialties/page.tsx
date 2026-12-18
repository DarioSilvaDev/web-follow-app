"use client";

/**
 * Catálogo de especialidades del workspace admin — /admin/specialties.
 *
 * Contrato backend (administration module, prefijo admin → workspace PLATFORM):
 * - GET    /api/admin/specialties → SpecialtyResponseDto[] (sin envoltura)
 * - POST   /api/admin/specialties { code, name, description? }
 * - PATCH  /api/admin/specialties/:id { code?, name?, description? }
 * - DELETE /api/admin/specialties/:id
 *
 * Permisos (gates de UX): admin.specialties.list para la sección y
 * create/update/delete para cada acción. El backend es la autoridad.
 *
 * CRUD en la misma página con diálogos (alta, edición y confirmación de baja).
 */
import { useEffect, useState } from "react";
import { Plus, Search, Tags } from "lucide-react";
import { AdminNoAccessState } from "@/components/admin/admin-no-access-state";
import {
  ConfirmDialog,
  SpecialtyFormDialog,
  SpecialtyMobileList,
  SpecialtyTable,
  type SpecialtyFormData,
} from "@/components/admin";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PERMISSIONS } from "@/constants/permissions";
import {
  useAdminSpecialties,
  useCreateAdminSpecialty,
  useDeleteAdminSpecialty,
  useUpdateAdminSpecialty,
} from "@/hooks/admin";
import { useAuth } from "@/hooks/use-auth";
import { can } from "@/lib/admin-access";
import {
  resolveCreateSpecialtyError,
  resolveDeleteSpecialtyError,
  resolveSpecialtiesListError,
  resolveUpdateSpecialtyError,
} from "@/lib/service-catalog-errors";
import type { AdminSpecialtyItem } from "@/types/admin";

const BANNER_DURATION_MS = 4000;

export default function AdminSpecialtiesPage() {
  const { user } = useAuth();

  // Gate defensivo de UX (el backend es la autoridad real). Early return
  // antes de montar el contenido evita rules-of-hooks: los hooks de datos
  // viven en AdminSpecialtiesContent.
  if (!can(user, PERMISSIONS.adminSpecialtiesList)) {
    return <AdminNoAccessState />;
  }

  return <AdminSpecialtiesContent />;
}

function AdminSpecialtiesContent() {
  const { user } = useAuth();

  const [openCreate, setOpenCreate] = useState(false);
  const [editItem, setEditItem] = useState<AdminSpecialtyItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<AdminSpecialtyItem | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const canCreate = can(user, PERMISSIONS.adminSpecialtiesCreate);
  const canUpdate = can(user, PERMISSIONS.adminSpecialtiesUpdate);
  const canDelete = can(user, PERMISSIONS.adminSpecialtiesDelete);

  const specialtiesQuery = useAdminSpecialties();
  const createMutation = useCreateAdminSpecialty();
  const updateMutation = useUpdateAdminSpecialty();
  const deleteMutation = useDeleteAdminSpecialty();

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_DURATION_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  const specialties = specialtiesQuery.data ?? [];
  const term = search.trim().toLowerCase();
  const filteredSpecialties = term
    ? specialties.filter((specialty) =>
        specialty.name.toLowerCase().includes(term),
      )
    : specialties;
  const showSearchBar =
    !specialtiesQuery.isLoading &&
    !specialtiesQuery.isError &&
    specialties.length > 0;

  const openCreateDialog = () => {
    createMutation.reset();
    setOpenCreate(true);
  };

  const openEditDialog = (specialty: AdminSpecialtyItem) => {
    updateMutation.reset();
    setEditItem(specialty);
  };

  const handleCreate = (data: SpecialtyFormData) => {
    createMutation.mutate(
      {
        code: data.code,
        name: data.name,
        ...(data.description ? { description: data.description } : {}),
      },
      {
        onSuccess: () => {
          setOpenCreate(false);
          setBanner("Especialidad creada.");
        },
      },
    );
  };

  const handleUpdate = (data: SpecialtyFormData) => {
    if (!editItem) return;
    updateMutation.mutate(
      {
        id: editItem.id,
        input: {
          code: data.code,
          name: data.name,
          // El contrato no acepta null: "" limpia la descripción.
          description: data.description,
        },
      },
      {
        onSuccess: () => {
          setEditItem(null);
          setBanner("Especialidad actualizada.");
        },
      },
    );
  };

  const handleDelete = () => {
    if (!deleteItem) return;
    deleteMutation.mutate(deleteItem.id, {
      onSuccess: () => {
        setDeleteItem(null);
        setBanner("Especialidad eliminada.");
      },
      onError: (error) => {
        setDeleteItem(null);
        setBanner(resolveDeleteSpecialtyError(error));
      },
    });
  };

  return (
    <div className="pb-24">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Especialidades</h1>
          <p className="text-sm text-muted-foreground">
            Gestioná el catálogo de especialidades que usan los talleres y los
            tipos de atención.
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

      {showSearchBar && (
        <div className="sticky top-[calc(var(--impersonation-offset,0px)_+_3.5rem)] z-20 -mx-4 border-b border-border bg-background/95 px-4 pb-2 pt-3 backdrop-blur">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre..."
              aria-label="Buscar especialidades"
              autoComplete="off"
              className="pl-9"
            />
          </div>
        </div>
      )}

      {specialtiesQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl border bg-muted/50"
            />
          ))}
        </div>
      ) : specialtiesQuery.isError ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              No se pudieron cargar los datos
            </CardTitle>
            <CardDescription>{resolveSpecialtiesListError()}</CardDescription>
          </CardHeader>
        </Card>
      ) : specialties.length === 0 ? (
        <Card>
          <EmptyState
            icon={Tags}
            title="No hay especialidades registradas"
            description={
              canCreate
                ? "Creá la primera especialidad para que los talleres puedan cargarla y vincularla a tipos de atención."
                : "No tenés permisos para crear especialidades."
            }
          />
        </Card>
      ) : filteredSpecialties.length === 0 ? (
        <Card>
          <EmptyState
            icon={Search}
            title="No hay especialidades que coincidan"
            description={`Ninguna especialidad coincide con “${search.trim()}”.`}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSearch("")}
              >
                Limpiar búsqueda
              </Button>
            }
          />
        </Card>
      ) : (
        <>
          <SpecialtyMobileList
            specialties={filteredSpecialties}
            canUpdate={canUpdate}
            canDelete={canDelete}
            onEdit={openEditDialog}
            onDelete={setDeleteItem}
          />
          <SpecialtyTable
            specialties={filteredSpecialties}
            canUpdate={canUpdate}
            canDelete={canDelete}
            onEdit={openEditDialog}
            onDelete={setDeleteItem}
          />
        </>
      )}

      {canCreate && (
        <Button
          onClick={openCreateDialog}
          className="fixed bottom-[calc(env(safe-area-inset-bottom)_+_1.25rem)] right-5 z-40 h-12 gap-2 rounded-full px-4 shadow-lg"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Nueva especialidad
        </Button>
      )}

      <SpecialtyFormDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        mode="create"
        onSubmit={handleCreate}
        isPending={createMutation.isPending}
        error={
          createMutation.isError
            ? resolveCreateSpecialtyError(createMutation.error)
            : null
        }
      />

      {editItem && (
        <SpecialtyFormDialog
          key={editItem.id}
          open
          onOpenChange={(open) => {
            if (!open && !updateMutation.isPending) setEditItem(null);
          }}
          mode="edit"
          specialty={editItem}
          onSubmit={handleUpdate}
          isPending={updateMutation.isPending}
          error={
            updateMutation.isError
              ? resolveUpdateSpecialtyError(updateMutation.error)
              : null
          }
        />
      )}

      <ConfirmDialog
        open={deleteItem !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteItem(null);
        }}
        title={
          deleteItem
            ? `¿Eliminar la especialidad “${deleteItem.name}”?`
            : ""
        }
        description={
          deleteItem
            ? "Esta acción no se puede deshacer. Los talleres que la tengan cargada y los tipos de atención vinculados dejarán de referenciarla."
            : ""
        }
        confirmLabel="Eliminar especialidad"
        variant="destructive"
        isPending={deleteMutation.isPending}
        onConfirm={handleDelete}
      />
    </div>
  );
}
