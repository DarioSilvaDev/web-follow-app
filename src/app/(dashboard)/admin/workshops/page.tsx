"use client";

/**
 * Listado admin de talleres — /admin/workshops (Fase 2/3 handoff PM: listado
 * expandible Propuesta B; espejo de concesionarias).
 *
 * Fuente: GET /admin/workshops?page&limit&status (permiso
 * admin.workshops.list). Cada fila expande un panel con:
 * - Badge de estado efectivo (helper único src/lib/admin-status.ts — P2, D3).
 * - Datos: dueño, email de contacto, sucursales, miembros, invitación vence,
 *   alta.
 * - Acciones: Reenviar invitación (pending + admin.workshops.manage),
 *   Habilitar/Deshabilitar (admin.workshops.manage, PATCH existente
 *   /admin/workshops/:id/status), Ver detalle. SIN Editar (no existe ruta
 *   /admin/workshops/[id]/editar — fuera de alcance).
 *
 * Interacción (acordeón): una sola fila expandida; se cierra al cambiar
 * filtro o página (NO al refetch de fondo). Nombre NO navega.
 *
 * Query key: ["admin-workshops", page, statusFilter].
 *
 * La mecánica compartida con concesionarias vive en
 * components/admin/admin-directory.tsx.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Wrench } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AdminTablePagination } from "@/components/admin/admin-table-pagination";
import { AdminNoAccessState } from "@/components/admin/admin-no-access-state";
import { AdminEntityStatusBadge } from "@/components/admin/admin-entity-status-badge";
import { AdminStatusChangeDialog } from "@/components/admin/admin-status-change-dialog";
import {
  AdminDirectoryDetailGrid,
  AdminDirectoryState,
  AdminDirectoryStatusFilter,
  AdminEntityAccordionList,
} from "@/components/admin/admin-directory";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useAuth } from "@/hooks/use-auth";
import { adminApi } from "@/lib/api";
import { adminWorkshopKeys } from "@/lib/query-keys";
import {
  resolveAdminWorkshopsListError,
  resolveResendWorkshopInvitationError,
  resolveUpdateWorkshopStatusError,
} from "@/lib/admin-errors";
import { can } from "@/lib/admin-access";
import { formatAdminDate } from "@/lib/admin-status";
import { cn } from "@/lib/utils";
import type { AdminWorkshopStatus } from "@/types/admin";

const PAGE_SIZE = 10;
const BANNER_DURATION_MS = 4000;

type StatusFilter = "all" | AdminWorkshopStatus;

export default function AdminWorkshopsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusDialogId, setStatusDialogId] = useState<string | null>(null);
  const [statusDialogError, setStatusDialogError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Banner transitorio inline (sin toast, patrón paneles del repo).
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), BANNER_DURATION_MS);
    return () => clearTimeout(timer);
  }, [banner]);

  const workshopsQuery = useQuery({
    queryKey: adminWorkshopKeys.list(page, statusFilter),
    queryFn: () =>
      adminApi.listWorkshops({
        page,
        limit: PAGE_SIZE,
        status: statusFilter === "all" ? undefined : statusFilter,
      }),
    retry: false,
  });

  const resendMutation = useMutation({
    mutationFn: (workshopId: string) =>
      adminApi.resendWorkshopInvitation(workshopId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminWorkshopKeys.all });
      setBanner("Invitación reenviada al dueño.");
    },
    onError: (error) => {
      setBanner(resolveResendWorkshopInvitationError(error));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.updateWorkshopStatus(id, { isActive }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: adminWorkshopKeys.all });
      queryClient.invalidateQueries({
        queryKey: adminWorkshopKeys.detail(variables.id),
      });
      setStatusDialogId(null);
      setStatusDialogError(null);
      setBanner("Estado del taller actualizado.");
    },
    onError: (error) => {
      // Error persistente DENTRO del dialog (role="alert") para reintento; el
      // dialog queda abierto (D6).
      setStatusDialogError(resolveUpdateWorkshopStatusError(error));
    },
  });

  // Gate defensivo por permiso de sección (UX; backend es la authority).
  if (!can(user, "admin.workshops.list")) {
    return <AdminNoAccessState />;
  }

  const canManage = can(user, "admin.workshops.manage");
  const items = workshopsQuery.data?.data ?? [];
  const meta = workshopsQuery.data?.meta;

  const handleStatusFilter = (value: string) => {
    setStatusFilter(value as StatusFilter);
    setPage(1);
    // Cerrar la fila expandida al cambiar filtro o página (decisión UX; NO al
    // refetch de fondo — preserva contexto tras mutaciones).
    setExpandedId(null);
  };

  const statusDialogWorkshop =
    statusDialogId !== null
      ? items.find((item) => item.id === statusDialogId) ?? null
      : null;

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Talleres</h1>
          <p className="text-sm text-muted-foreground">
            Creá talleres desde la plataforma y gestioná la invitación al
            dueño.
          </p>
        </div>
        <Link
          href="/admin/workshops/nueva"
          className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
        >
          <Wrench className="h-3.5 w-3.5" />
          Nuevo taller
        </Link>
      </div>

      <AdminDirectoryStatusFilter
        id="workshop-status-filter"
        value={statusFilter}
        onChange={handleStatusFilter}
        allLabel="Todos"
        activeLabel="Activos"
      />

      {banner && (
        <p
          role="status"
          className="w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm"
        >
          {banner}
        </p>
      )}

      <AdminDirectoryState
        isLoading={workshopsQuery.isLoading}
        isError={workshopsQuery.isError}
        errorDescription={resolveAdminWorkshopsListError()}
        isEmpty={items.length === 0}
        empty={
          <Card>
            <EmptyState
              icon={Wrench}
              title="No hay talleres registrados"
              description={
                statusFilter === "all"
                  ? "Los talleres se suman cuando se registran en la plataforma."
                  : "No hay talleres en este estado."
              }
              action={
                <Link
                  href="/admin/workshops/nueva"
                  className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  Nuevo taller
                </Link>
              }
            />
          </Card>
        }
      >
        <AdminEntityAccordionList
          items={items}
          getItemId={(workshop) => workshop.id}
          expandedId={expandedId}
          onExpandedChange={setExpandedId}
          panelIdPrefix="workshop-panel"
          isFetching={workshopsQuery.isFetching}
          renderSummary={(workshop) => (
            <>
              <p className="truncate text-sm font-medium text-foreground">
                {workshop.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {workshop.taxId ? `CUIT ${workshop.taxId}` : "Sin CUIT"} ·{" "}
                {workshop.owner
                  ? `${workshop.owner.firstName} ${workshop.owner.lastName}`
                  : workshop.ownerEmail ?? "Sin propietario aún"}
              </p>
            </>
          )}
          renderBadge={(workshop) => (
            <AdminEntityStatusBadge
              entityType="workshop"
              entity={workshop}
            />
          )}
          renderPanel={(workshop) => {
            const pendingForInvitation = workshop.status === "pending_claim";
            const resending =
              resendMutation.isPending &&
              resendMutation.variables === workshop.id;
            return (
              <>
                <AdminDirectoryDetailGrid
                  fields={[
                    {
                      label: "Dueño",
                      value: workshop.owner
                        ? `${workshop.owner.firstName} ${workshop.owner.lastName}`
                        : workshop.ownerEmail ?? "Sin propietario aún",
                      detail: workshop.owner
                        ? workshop.owner.email
                        : undefined,
                    },
                    {
                      label: "Email de contacto",
                      value: workshop.email ?? "—",
                    },
                    { label: "Sucursales", value: workshop.branchesCount },
                    { label: "Miembros", value: workshop.membersCount },
                    {
                      label: "Invitación vence",
                      value:
                        pendingForInvitation && workshop.invitation
                          ? formatAdminDate(workshop.invitation.expiresAt)
                          : "—",
                    },
                    { label: "Alta", value: formatAdminDate(workshop.createdAt) },
                  ]}
                />

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {workshop.isActive &&
                    workshop.status === "pending_claim" &&
                    canManage && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={resending}
                        onClick={() => resendMutation.mutate(workshop.id)}
                      >
                        {resending && (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Reenviar invitación
                      </Button>
                    )}
                  {canManage && (
                    <Button
                      variant={workshop.isActive ? "destructive" : "default"}
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => {
                        setStatusDialogError(null);
                        setStatusDialogId(workshop.id);
                      }}
                    >
                      {workshop.isActive ? "Deshabilitar" : "Habilitar"}
                    </Button>
                  )}
                  <Link
                    href={`/admin/workshops/${workshop.id}`}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "sm" }),
                      "gap-1",
                    )}
                  >
                    Ver detalle
                  </Link>
                </div>
              </>
            );
          }}
        />

        {meta && meta.totalPages > 1 && (
          <AdminTablePagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            isFetching={workshopsQuery.isFetching}
            onPageChange={(next) => {
              setPage(next);
              setExpandedId(null);
            }}
          />
        )}
      </AdminDirectoryState>

      <AdminStatusChangeDialog
        open={statusDialogId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setStatusDialogId(null);
            setStatusDialogError(null);
          }
        }}
        title={
          statusDialogWorkshop
            ? statusDialogWorkshop.isActive
              ? `¿Deshabilitar ${statusDialogWorkshop.name}?`
              : `¿Habilitar ${statusDialogWorkshop.name}?`
            : ""
        }
        description={
          statusDialogWorkshop
            ? statusDialogWorkshop.isActive
              ? "Los miembros no podrán operar desde este taller. Su historial y sus vehículos se conservan."
              : "Los miembros podrán volver a operar desde este taller. El historial y los vehículos se conservan."
            : ""
        }
        confirmLabel={
          statusDialogWorkshop
            ? statusDialogWorkshop.isActive
              ? "Deshabilitar taller"
              : "Habilitar taller"
            : ""
        }
        variant={statusDialogWorkshop?.isActive ? "destructive" : "default"}
        isPending={statusMutation.isPending}
        dialogError={statusDialogError}
        onConfirm={() => {
          if (!statusDialogWorkshop) return;
          statusMutation.mutate({
            id: statusDialogWorkshop.id,
            isActive: !statusDialogWorkshop.isActive,
          });
        }}
      />
    </>
  );
}
