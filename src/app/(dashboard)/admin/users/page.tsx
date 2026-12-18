"use client";

/**
 * Listado admin de usuarios de plataforma — /admin/users.
 *
 * Fuente: GET /admin/users?page&limit&q&status&role&membership (permiso
 * admin.users.list). Búsqueda por NOMBRE o EMAIL (`q`, debounce 300ms, mínimo
 * 2 caracteres); filtros por estado, rol de plataforma y vínculo con el
 * ecosistema. Todos los filtros son server-side y viven en UNA sola fuente de
 * verdad (este componente): el header sticky, las filas mobile y la tabla
 * desktop consumen el mismo resultado.
 *
 * - Header sticky (mismo offset que el resto del admin) con buscador
 *   instantáneo y pills de filtro que envuelven sin scroll horizontal.
 * - Mobile (< md): filas compactas con nombre + email, estado, roles
 *   resumidos, contadores de vínculos y link al detalle.
 * - Desktop (md+): tabla densa Usuario / Estado / Roles / Talleres /
 *   Concesionarias / Vehículos.
 * - Orden: pendientes primero (server-side); NO se ofrece sort client-side.
 * - q de 1 char lo rechaza el server con 400: el frontend solo dispara la
 *   búsqueda con ≥2 chars.
 * - FAB "Invitar usuario" como única CTA (reemplaza al botón superior y al
 *   del empty state).
 *
 * Query key: ["admin-users", page, status, role, membership, q].
 */
import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  UsersRound,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AdminTablePagination } from "@/components/admin/admin-table-pagination";
import { AdminNoAccessState } from "@/components/admin/admin-no-access-state";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { BottomSheet, BottomSheetContent } from "@/components/ui/bottom-sheet";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useDebounce } from "@/hooks/use-debounce";
import { adminApi } from "@/lib/api";
import { adminUserKeys } from "@/lib/query-keys";
import { resolveAdminUsersListError } from "@/lib/admin-errors";
import { can } from "@/lib/admin-access";
import { cn } from "@/lib/utils";
import type {
  AdminUserItem,
  AdminUserMembershipFilter,
  AdminUserPlatformRoleFilter,
  AdminUserStatus,
} from "@/types/admin";

const PAGE_SIZE = 10;

type StatusFilter = "all" | AdminUserStatus;
type RoleFilter = "all" | AdminUserPlatformRoleFilter;
type MembershipFilter = "all" | AdminUserMembershipFilter;

type UserFilterDimension = "status" | "role" | "membership";

interface FilterOption {
  value: string;
  label: string;
}

const FILTER_TITLES: Record<UserFilterDimension, string> = {
  status: "Filtrar por estado",
  role: "Filtrar por rol",
  membership: "Filtrar por vínculo",
};

const FILTER_OPTIONS: Record<UserFilterDimension, FilterOption[]> = {
  status: [
    { value: "all", label: "Todos" },
    { value: "pending", label: "Pendiente" },
    { value: "active", label: "Activo" },
    { value: "suspended", label: "Suspendido" },
  ],
  role: [
    { value: "all", label: "Todos" },
    { value: "admin", label: "Admin" },
    { value: "support", label: "Soporte" },
  ],
  membership: [
    { value: "all", label: "Todos" },
    { value: "workshop", label: "Taller" },
    { value: "dealership", label: "Concesionaria" },
    { value: "vehicle", label: "Con vehículos" },
    { value: "none", label: "Sin vínculos" },
  ],
};

function renderStatusBadge(status: string) {
  if (status === "suspended") {
    return <Badge variant="destructive">Suspendido</Badge>;
  }
  if (status === "pending") {
    return <Badge variant="warning">Pendiente</Badge>;
  }
  return <Badge variant="success">Activo</Badge>;
}

/** Contador de vínculos: "—" cuando es 0 (menos ruido visual). */
function CountCell({ value }: { value: number }) {
  return (
    <span
      className={cn(
        "tabular-nums",
        value === 0 ? "text-muted-foreground" : "font-medium text-foreground",
      )}
    >
      {value === 0 ? "—" : value}
    </span>
  );
}

function displayName(userItem: AdminUserItem): string {
  return (
    [userItem.firstName, userItem.lastName].filter(Boolean).join(" ") ||
    userItem.email
  );
}

/** Roles resumidos: máx. 2 nombres + "+N". */
function summarizeRoles(roles: AdminUserItem["roles"]): string {
  const names = roles.map((role) => role.name);
  if (names.length === 0) return "Sin roles";
  if (names.length <= 2) return names.join(" · ");
  return `${names.slice(0, 2).join(" · ")} +${names.length - 2}`;
}

function FilterPill({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-background text-muted-foreground hover:bg-muted",
      )}
    >
      {label}
      <ChevronDown className="h-3 w-3" aria-hidden="true" />
    </button>
  );
}

export default function AdminUsersPage() {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [membershipFilter, setMembershipFilter] =
    useState<MembershipFilter>("all");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] =
    useState<UserFilterDimension | null>(null);
  const debouncedSearch = useDebounce(search, 300);
  const effectiveQuery =
    debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : undefined;

  const usersQuery = useQuery({
    queryKey: adminUserKeys.list(
      page,
      statusFilter,
      roleFilter,
      membershipFilter,
      effectiveQuery,
    ),
    queryFn: () =>
      adminApi.listUsers({
        page,
        limit: PAGE_SIZE,
        q: effectiveQuery,
        status: statusFilter === "all" ? undefined : statusFilter,
        role: roleFilter === "all" ? undefined : roleFilter,
        membership: membershipFilter === "all" ? undefined : membershipFilter,
      }),
    retry: false,
  });

  // Gate defensivo por permiso de sección (UX; backend es la authority).
  if (!can(user, "admin.users.list")) {
    return <AdminNoAccessState />;
  }

  const items = usersQuery.data?.data ?? [];
  const meta = usersQuery.data?.meta;

  const resetPage = () => setPage(1);

  const isFiltered =
    statusFilter !== "all" ||
    roleFilter !== "all" ||
    membershipFilter !== "all" ||
    Boolean(effectiveQuery);
  const isEmpty = meta?.total === 0 && !isFiltered;

  const filterValues: Record<UserFilterDimension, string> = {
    status: statusFilter,
    role: roleFilter,
    membership: membershipFilter,
  };

  const filterLabels: Record<UserFilterDimension, string> = {
    status:
      FILTER_OPTIONS.status.find((option) => option.value === statusFilter)
        ?.label ?? "Todos",
    role:
      FILTER_OPTIONS.role.find((option) => option.value === roleFilter)
        ?.label ?? "Todos",
    membership:
      FILTER_OPTIONS.membership.find(
        (option) => option.value === membershipFilter,
      )?.label ?? "Todos",
  };

  const applyFilter = (dimension: UserFilterDimension, value: string) => {
    if (dimension === "status") setStatusFilter(value as StatusFilter);
    if (dimension === "role") setRoleFilter(value as RoleFilter);
    if (dimension === "membership") {
      setMembershipFilter(value as MembershipFilter);
    }
    resetPage();
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Usuarios</h1>
        <p className="text-sm text-muted-foreground">
          Gestioná los usuarios de la plataforma, sus vínculos, roles y su
          estado.
        </p>
      </div>

      {/* Header sticky: buscador + pills. Una sola instancia (mobile y
          desktop comparten el mismo estado). */}
      <div className="sticky top-[calc(var(--impersonation-offset,0px)_+_3.5rem)] z-20 -mx-4 border-b border-border bg-background/95 px-4 pb-2 pt-3 backdrop-blur">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              resetPage();
            }}
            placeholder="Buscar por nombre o email..."
            aria-label="Buscar usuarios por nombre o email"
            autoComplete="off"
            className="pl-9"
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-2 pb-1">
          <FilterPill
            active={statusFilter !== "all"}
            onClick={() => setActiveFilter("status")}
            label={`Estado: ${filterLabels.status}`}
          />
          <FilterPill
            active={roleFilter !== "all"}
            onClick={() => setActiveFilter("role")}
            label={`Rol: ${filterLabels.role}`}
          />
          <FilterPill
            active={membershipFilter !== "all"}
            onClick={() => setActiveFilter("membership")}
            label={`Vínculo: ${filterLabels.membership}`}
          />
        </div>

        <p className="text-xs text-muted-foreground">
          Orden: pendientes primero · Mín. 2 caracteres para buscar
        </p>
      </div>

      {usersQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-xl border bg-muted/50"
            />
          ))}
        </div>
      ) : usersQuery.isError ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              No se pudieron cargar los datos
            </CardTitle>
            <CardDescription>{resolveAdminUsersListError()}</CardDescription>
          </CardHeader>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={UsersRound}
            title="No hay usuarios para mostrar"
            description={
              isEmpty
                ? "Todavía no hay usuarios en la plataforma. Invitá al primer administrador para empezar a gestionar."
                : "Ningún usuario coincide con la búsqueda o los filtros actuales."
            }
          />
        </Card>
      ) : (
        <>
          {/* Mobile (< md): filas compactas. */}
          <ul
            aria-label="Usuarios de la plataforma"
            className="flex flex-col md:hidden"
          >
            {items.map((userItem) => (
              <li key={userItem.id} className="border-b border-border">
                <Link
                  href={`/admin/users/${userItem.id}`}
                  className="flex flex-col gap-0.5 px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                      {displayName(userItem)}
                    </span>
                    {renderStatusBadge(userItem.status)}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {userItem.email}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {summarizeRoles(userItem.roles)}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-xs text-muted-foreground">
                    <span>
                      Talleres{" "}
                      <CountCell value={userItem.workshopCount} />
                    </span>
                    <span>
                      Conces.{" "}
                      <CountCell value={userItem.dealershipCount} />
                    </span>
                    <span>
                      Vehículos{" "}
                      <CountCell value={userItem.vehicleCount} />
                    </span>
                    <ChevronRight
                      className="ml-auto h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop (md+): tabla densa */}
          <div
            aria-busy={usersQuery.isFetching}
            className="hidden overflow-x-auto rounded-xl border bg-card shadow-sm md:block"
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Usuarios de la plataforma con sus vínculos
              </caption>
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Usuario
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Estado
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-medium">
                    Roles
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-center font-medium"
                  >
                    Talleres
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-center font-medium"
                  >
                    Concesionarias
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-2.5 text-center font-medium"
                  >
                    Vehículos
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((userItem) => (
                  <tr
                    key={userItem.id}
                    className="border-b border-border align-middle last:border-b-0"
                  >
                    <td className="max-w-72 px-4 py-2">
                      <Link
                        href={`/admin/users/${userItem.id}`}
                        className="block truncate font-medium text-foreground underline-offset-4 hover:underline"
                      >
                        {displayName(userItem)}
                      </Link>
                      <span className="block truncate text-xs text-muted-foreground">
                        {userItem.email}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {renderStatusBadge(userItem.status)}
                    </td>
                    <td className="max-w-56 px-3 py-2">
                      {userItem.roles.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {userItem.roles.map((role) => (
                            <Badge
                              key={role.id}
                              variant="secondary"
                              className="whitespace-nowrap"
                            >
                              {role.name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <CountCell value={userItem.workshopCount} />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <CountCell value={userItem.dealershipCount} />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <CountCell value={userItem.vehicleCount} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.totalPages > 1 && (
            <AdminTablePagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              isFetching={usersQuery.isFetching}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      {/* Bottom Sheet de filtros: una sola instancia para las 3 dimensiones. */}
      <BottomSheet
        open={activeFilter !== null}
        onOpenChange={(open) => {
          if (!open) setActiveFilter(null);
        }}
      >
        {activeFilter && (
          <BottomSheetContent
            title={FILTER_TITLES[activeFilter]}
            onClose={() => setActiveFilter(null)}
          >
            <div className="overflow-y-auto px-2 pb-[calc(env(safe-area-inset-bottom)_+_1rem)]">
              {FILTER_OPTIONS[activeFilter].map((option) => {
                const selected = filterValues[activeFilter] === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      applyFilter(activeFilter, option.value);
                      setActiveFilter(null);
                    }}
                    aria-pressed={selected}
                    className="flex w-full items-center justify-between rounded-md px-2 py-2.5 text-left text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>{option.label}</span>
                    {selected && (
                      <Check
                        className="h-4 w-4 text-primary"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </BottomSheetContent>
        )}
      </BottomSheet>

      {/* Única CTA de la pantalla (reemplaza al botón superior y al del
          empty state). */}
      <Link
        href="/admin/users/nueva"
        className={cn(
          buttonVariants(),
          "fixed bottom-[calc(env(safe-area-inset-bottom)_+_1.25rem)] right-5 z-40 h-12 gap-2 rounded-full px-4 shadow-lg",
        )}
      >
        <Plus className="h-4 w-4" />
        Invitar usuario
      </Link>
    </div>
  );
}
