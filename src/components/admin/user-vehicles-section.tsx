"use client";

/**
 * Sección "Vehículos" del perfil 360 de un usuario (tab del detalle
 * /admin/users/[id]).
 *
 * Dos grupos, ambos de SOLO LECTURA (la tenencia/los accesos se gestionan
 * desde los flujos de vehículo/transferencia, no desde el panel admin):
 * - "Propios": tenencias vigentes (`vehicles` del detalle admin; endsAt null).
 *   `ownershipType`: owner | co_owner | company. `dealershipName` ≠ null →
 *   la tenencia es consignación de una concesionaria.
 * - "Con acceso": accesos vigentes a vehículos de terceros (`vehicleAccesses`).
 *
 * NO existen rutas admin de detalle de vehículo; el texto de la patente es
 * plano a propósito (no se inventan rutas).
 *
 * Presentación: tarjetas en grilla, NO tabla con scroll horizontal. En mobile
 * una columna; desde `sm`, dos. La lista mantiene la semántica con `ul/li` y
 * cada tarjeta agrupa patente + estado, vehículo y metadatos en un solo lugar.
 */
import type { ReactNode } from "react";
import { Car, KeyRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatAdminDate } from "@/lib/admin-status";
import type {
  AdminUserVehicleAccess,
  AdminUserVehicleSummary,
} from "@/types/admin";

function vehicleLabel(item: {
  brand: string | null;
  model: string | null;
  version?: string | null;
}): string {
  return (
    [item.brand, item.model, item.version].filter(Boolean).join(" ") || "—"
  );
}

const OWNERSHIP_MAP: Record<
  string,
  { label: string; variant: "success" | "info" | "secondary" }
> = {
  owner: { label: "Titular", variant: "success" },
  co_owner: { label: "Co-titular", variant: "info" },
  company: { label: "Concesionaria", variant: "secondary" },
};

/** Par etiqueta/valor de los metadatos de cada tarjeta. */
function Detail({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[0.7rem] uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="break-words text-xs font-medium text-foreground">
        {children}
      </dd>
    </div>
  );
}

export interface UserVehiclesSectionProps {
  vehicles: AdminUserVehicleSummary[];
  vehicleAccesses: AdminUserVehicleAccess[];
}

export function UserVehiclesSection({
  vehicles,
  vehicleAccesses,
}: UserVehiclesSectionProps) {
  const isEmpty = vehicles.length === 0 && vehicleAccesses.length === 0;

  if (isEmpty) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={Car}
            compact
            title="Sin vehículos"
            description="Este usuario no tiene vehículos a su nombre ni accesos vigentes a vehículos de terceros."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Propios */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Propios ({vehicles.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {vehicles.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tiene vehículos a su nombre.
            </p>
          ) : (
            <ul
              aria-label="Vehículos a nombre del usuario (tenencias vigentes)"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {vehicles.map((item) => {
                const ownership = OWNERSHIP_MAP[item.ownershipType] ?? {
                  label: item.ownershipType,
                  variant: "secondary" as const,
                };
                return (
                  <li
                    key={item.id}
                    className="rounded-lg border border-border p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <Car
                          className="size-4 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span className="break-all font-mono font-medium text-foreground">
                          {item.licensePlate}
                        </span>
                      </span>
                      <Badge variant={ownership.variant}>
                        {ownership.label}
                      </Badge>
                    </div>
                    <p className="mt-2 break-words text-sm text-foreground">
                      {vehicleLabel(item)}
                    </p>
                    {item.dealershipName && (
                      <p className="mt-1 break-words text-xs text-muted-foreground">
                        Consignación de {item.dealershipName}
                      </p>
                    )}
                    <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                      <Detail label="Año">
                        {item.manufactureYear ?? "—"}
                      </Detail>
                      <Detail label="Desde">
                        {formatAdminDate(item.startsAt)}
                      </Detail>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Con acceso */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound
              className="h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            Con acceso ({vehicleAccesses.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {vehicleAccesses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No tiene accesos vigentes a vehículos de terceros.
            </p>
          ) : (
            <ul
              aria-label="Accesos vigentes a vehículos de terceros"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              {vehicleAccesses.map((access) => (
                <li
                  key={access.id}
                  className="rounded-lg border border-border p-3"
                >
                  <div className="flex items-center gap-2">
                    <Car
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="break-all font-mono font-medium text-foreground">
                      {access.licensePlate}
                    </span>
                  </div>
                  <p className="mt-2 break-words text-sm text-foreground">
                    {vehicleLabel(access)}
                  </p>
                  <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    <Detail label="Otorgado por">
                      <span className="block">{access.grantedByName}</span>
                      <span className="block break-all font-normal text-muted-foreground">
                        {access.grantedByEmail}
                      </span>
                    </Detail>
                    <Detail label="Expira">
                      {access.expiresAt
                        ? formatAdminDate(access.expiresAt)
                        : "Sin vencimiento"}
                    </Detail>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
