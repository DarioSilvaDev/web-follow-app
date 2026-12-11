"use client";

/**
 * Listado admin de concesionarias — /admin/dealerships (Fase 2/3 handoff PM:
 * listado expandible Propuesta B).
 *
 * Fuente: GET /admin/dealerships?page&limit&status (permiso
 * admin.dealerships.list). Cada fila expande un panel con:
 * - Badge de estado efectivo (helper único src/lib/admin-status.ts — P2, D3).
 * - Datos: dueño, email de contacto, miembros, invitación vence, alta.
 * - Acciones: Reenviar invitación (pending_claim/expired_pending +
 *   admin.dealerships.manage), Editar (admin.dealerships.update), estado
 *   Habilitar/Deshabilitar (admin.dealerships.manage), Ver detalle.
 *
 * Interacción (acordeón):
 * - Una sola fila expandida (expandedId); se cierra al cambiar filtro o
 *   página (decisión UX; NO al refetch de fondo — preserva contexto tras
 *   mutaciones).
 * - Nombre NO navega: el detalle se abre por URL accesible desde la expansión.
 *
 * Query key: ["admin-dealerships", page, statusFilter]. Estado → Dialog
 * (AdminStatusChangeDialog); error persistente dentro del dialog para
 * reintento (D6). Endpoints PATCH /admin/dealerships/:id/status y
 * UpdateDealershipInput: comprometidos en handoff PM (Fase 1 backend pendiente).
 *
 * La mecánica compartida con talleres vive en
 * components/admin/admin-directory.tsx.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw, Store } from "lucide-react";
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
import { adminDealershipKeys } from "@/lib/query-keys";
import {
  resolveAdminDealershipsListError,
  resolveResendInvitationError,
  resolveUpdateDealershipStatusError,
} from "@/lib/admin-errors";
import { can } from "@/lib/admin-access";
import { formatAdminDate } from "@/lib/admin-status";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;
const BANNER_DURATION_MS = 4000;

type StatusFilter = "all" | "pending_claim" | "active";

export default function AdminDealershipsPage() {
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

  const dealershipsQuery = useQuery({
    queryKey: adminDealershipKeys.list(page, statusFilter),
    queryFn: () =>
      adminApi.listDealerships({
        page,
        limit: PAGE_SIZE,
        status: statusFilter === "all" ? undefined : statusFilter,
      }),
    retry: false,
  });

  const resendMutation = useMutation({
    mutationFn: (dealershipId: string) =>
      adminApi.resendInvitation(dealershipId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminDealershipKeys.all });
      setBanner("Invitación reenviada al dueño.");
    },
    onError: (error) => {
      setBanner(resolveResendInvitationError(error));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.updateDealershipStatus(id, { isActive }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: adminDealershipKeys.all });
      queryClient.invalidateQueries({
        queryKey: adminDealershipKeys.detail(variables.id),
      });
      setStatusDialogId(null);
      setStatusDialogError(null);
      setBanner("Estado de la concesionaria actualizado.");
    },
    onError: (error) => {
      // Error persistente DENTRO del dialog (role="alert") para reintento;
      // el dialog queda abierto (D6).
      setStatusDialogError(resolveUpdateDealershipStatusError(error));
    },
  });

  // Gate defensivo por permiso de sección (UX; backend es la authority).
  if (!can(user, "admin.dealerships.list")) {
    return <AdminNoAccessState />;
  }

  const canManage = can(user, "admin.dealerships.manage");
  const canEdit = can(user, "admin.dealerships.update");
  const items = dealershipsQuery.data?.data ?? [];
  const meta = dealershipsQuery.data?.meta;

  const handleStatusFilter = (value: string) => {
    setStatusFilter(value as StatusFilter);
    setPage(1);
    // Cerrar la fila expandida al cambiar filtro o página (decisión UX; NO al
    // refetch de fondo — preserva contexto tras mutaciones).
    setExpandedId(null);
  };

  const statusDialogDealership =
    statusDialogId !== null
      ? items.find((item) => item.id === statusDialogId) ?? null
      : null;

  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Concesionarias</h1>
          <p className="text-sm text-muted-foreground">
            Creá concesionarias desde la plataforma y gestioná la invitación al
            dueño.
          </p>
        </div>
        <Link
          href="/admin/dealerships/nueva"
          className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
        >
          <Store className="h-3.5 w-3.5" />
          Nueva concesionaria
        </Link>
      </div>

      <AdminDirectoryStatusFilter
        id="dealership-status-filter"
        value={statusFilter}
        onChange={handleStatusFilter}
        allLabel="Todas"
        activeLabel="Activas"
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
        isLoading={dealershipsQuery.isLoading}
        isError={dealershipsQuery.isError}
        errorDescription={resolveAdminDealershipsListError()}
        isEmpty={items.length === 0}
        empty={
          <Card>
            <EmptyState
              icon={Store}
              title="No hay concesionarias"
              description={
                statusFilter === "all"
                  ? "Creá la primera concesionaria para comenzar a gestionar el ecosistema."
                  : "No hay concesionarias en este estado."
              }
              action={
                <Link
                  href="/admin/dealerships/nueva"
                  className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
                >
                  <Store className="h-3.5 w-3.5" />
                  Nueva concesionaria
                </Link>
              }
            />
          </Card>
        }
      >
        <AdminEntityAccordionList
          items={items}
          getItemId={(dealership) => dealership.id}
          expandedId={expandedId}
          onExpandedChange={setExpandedId}
          panelIdPrefix="dealership-panel"
          isFetching={dealershipsQuery.isFetching}
          renderSummary={(dealership) => (
            <>
              <p className="truncate text-sm font-medium text-foreground">
                {dealership.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {dealership.taxId ? `CUIT ${dealership.taxId}` : "Sin CUIT"} ·{" "}
                {dealership.owner
                  ? `${dealership.owner.firstName} ${dealership.owner.lastName}`
                  : "Sin propietario aún"}
              </p>
            </>
          )}
          renderBadge={(dealership) => (
            <AdminEntityStatusBadge
              entityType="dealership"
              entity={dealership}
            />
          )}
          renderPanel={(dealership) => {
            const pendingForInvitation =
              dealership.status === "pending_claim";
            const resending =
              resendMutation.isPending &&
              resendMutation.variables === dealership.id;
            return (
              <>
                <AdminDirectoryDetailGrid
                  fields={[
                    {
                      label: "Dueño",
                      value: dealership.owner
                        ? `${dealership.owner.firstName} ${dealership.owner.lastName}`
                        : "Sin propietario aún",
                      detail: dealership.owner
                        ? dealership.owner.email
                        : undefined,
                    },
                    {
                      label: "Email de contacto",
                      value: dealership.email ?? "—",
                    },
                    { label: "Miembros", value: dealership.memberCount },
                    {
                      label: "Invitación vence",
                      value:
                        pendingForInvitation && dealership.invitation
                          ? formatAdminDate(dealership.invitation.expiresAt)
                          : "—",
                    },
                    {
                      label: "Alta",
                      value: formatAdminDate(dealership.createdAt),
                    },
                  ]}
                />

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {dealership.isActive &&
                    dealership.status === "pending_claim" &&
                    canManage && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={resending}
                        onClick={() =>
                          resendMutation.mutate(dealership.id)
                        }
                      >
                        {resending && (
                          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                        )}
                        Reenviar invitación
                      </Button>
                    )}
                  {canEdit && (
                    <Link
                      href={`/admin/dealerships/${dealership.id}/editar`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                      )}
                    >
                      Editar
                    </Link>
                  )}
                  {canManage && (
                    <Button
                      variant={dealership.isActive ? "destructive" : "default"}
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() => {
                        setStatusDialogError(null);
                        setStatusDialogId(dealership.id);
                      }}
                    >
                      {dealership.isActive ? "Deshabilitar" : "Habilitar"}
                    </Button>
                  )}
                  <Link
                    href={`/admin/dealerships/${dealership.id}`}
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
            isFetching={dealershipsQuery.isFetching}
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
          statusDialogDealership
            ? statusDialogDealership.isActive
              ? `¿Deshabilitar ${statusDialogDealership.name}?`
              : `¿Habilitar ${statusDialogDealership.name}?`
            : ""
        }
        description={
          statusDialogDealership
            ? statusDialogDealership.isActive
              ? "La concesionaria quedará deshabilitada. El historial, vehículos, miembros y trazabilidad se conservan."
              : "La concesionaria volverá a estar activa."
            : ""
        }
        confirmLabel={
          statusDialogDealership
            ? statusDialogDealership.isActive
              ? "Deshabilitar concesionaria"
              : "Habilitar concesionaria"
            : ""
        }
        variant={
          statusDialogDealership?.isActive ? "destructive" : "default"
        }
        isPending={statusMutation.isPending}
        dialogError={statusDialogError}
        onConfirm={() => {
          if (!statusDialogDealership) return;
          statusMutation.mutate({
            id: statusDialogDealership.id,
            isActive: !statusDialogDealership.isActive,
          });
        }}
      />
    </>
  );
}
