"use client";

/**
 * Milestone consignación — Exhibición de la concesionaria (D-105 / spec §8,
 * resolución PM §3.5).
 *
 * Lista los vehículos en exhibición (GET /dealerships/:id/vehicles) y expone
 * las acciones que la concesionaria puede ejecutar sobre cada uno:
 * - "Vender": QR de VENTA (purpose sale) — lo escanea el comprador.
 * - "Devolver": QR inverso (purpose return) — lo escanea el vendedor original
 *   para recuperar la titularidad (ciclo completo spec §8).
 *
 * Reutiliza QrTransferPanel (¡única fuente para la frontera QR, AGENTS.md
 * §22 / frontend §14) con el subset `{ id, licensePlate }` que el panel
 * necesita. Enforcement real: backend (membresía activa DEALERSHIP +
 * RB-10) — la UI solo habilita la acción.
 *
 * Empty state (0 vehículos): CTA "Registrar vehículo" vía prop
 * `registerHref` (sin acoplar al router).
 */

import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, ImageIcon, Plus, RotateCcw, Store } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AdminTablePagination } from "@/components/admin/admin-table-pagination";
import { EmptyState } from "@/components/ui/empty-state";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { dealershipApi } from "@/lib/api";
import { invalidateVehicleViews, vehicleKeys } from "@/lib/query-keys";
import type { DealershipExhibitionVehicle } from "@/types/dealership";

// Panel QR diferido: solo se descarga cuando la concesionaria abre
// Vender/Devolver, no al listar la exhibición.
const QrTransferPanel = dynamic(
  () =>
    import("@/components/transfer/qr-transfer-panel").then(
      (mod) => mod.QrTransferPanel,
    ),
  {
    ssr: false,
    loading: () => (
      <p
        className="py-6 text-center text-sm text-muted-foreground"
        role="status"
      >
        Cargando panel QR…
      </p>
    ),
  },
);

interface DealershipExhibitionSectionProps {
  dealershipId: string;
  /**
   * href del CTA "Registrar vehículo" del empty state (0 vehículos).
   * Se pasa por prop para no acoplar el componente al router: el caller
   * decide el destino (/vehicles/new — el contexto DEALERSHIP lo garantiza
   * el hook de ruta).
   */
  registerHref: string;
}

interface ExhibitionAction {
  vehicle: DealershipExhibitionVehicle;
  /** QR a generar: venta (sale) o devolución (return). */
  purpose: "sale" | "return";
}

/** Tamaño de página (default del backend: 20, máximo 100). */
const PAGE_SIZE = 20;

function formatArtsDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function vehicleDescription(vehicle: DealershipExhibitionVehicle): string {
  // MVP sin versiones: marca + modelo (la `version` legacy no se muestra).
  const parts = [vehicle.brand, vehicle.model].filter(Boolean);
  const years = [vehicle.manufactureYear, vehicle.modelYear]
    .filter((year): year is number => typeof year === "number")
    .join(" · ");
  return [parts.join(" "), years].filter(Boolean).join(" — ") || "Vehículo";
}

function primaryPhotoURL(vehicle: DealershipExhibitionVehicle): string | null {
  return (
    vehicle.photos?.find((photo) => photo.isPrimary)?.url ??
    vehicle.photos?.[0]?.url ??
    null
  );
}

export function DealershipExhibitionSection({
  dealershipId,
  registerHref,
}: DealershipExhibitionSectionProps) {
  const queryClient = useQueryClient();
  const [action, setAction] = useState<ExhibitionAction | null>(null);
  const [page, setPage] = useState(1);

  const vehiclesQuery = useQuery({
    queryKey: vehicleKeys.dealershipExhibition(dealershipId, page),
    queryFn: () =>
      dealershipApi.listVehicles(dealershipId, { page, limit: PAGE_SIZE }),
    // Cambio de página sin parpadeo.
    placeholderData: keepPreviousData,
  });

  const vehicles = vehiclesQuery.data?.data ?? [];
  const meta = vehiclesQuery.data?.meta;

  // Página fuera de rango (el backend responde data: [] con meta coherente):
  // volver a la última válida. Ajuste de estado en render (patrón del repo).
  const outOfRange = Boolean(
    meta && meta.totalPages > 0 && page > meta.totalPages,
  );
  if (outOfRange && meta) {
    setPage(meta.totalPages);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Vehículos consignados a esta concesionaria por sus vendedores. La
        concesionaria es la titular intermedia mientras están en exhibición.
      </p>

      {vehiclesQuery.isLoading || outOfRange ? (
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          Cargando vehículos en exhibición...
        </div>
      ) : vehicles.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No hay vehículos en exhibición todavía"
          description="Registrá el primer vehículo de la concesionaria para empezar a construir su historia."
          action={
            <Link
              href={registerHref}
              className={buttonVariants({ size: "sm", className: "gap-1.5" })}
            >
              <Plus className="h-3.5 w-3.5" />
              Registrar vehículo
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col divide-y rounded-lg border">
          {vehicles.map((vehicle) => {
            const photoUrl = primaryPhotoURL(vehicle);
            return (
              <li
                key={vehicle.id}
                className="flex items-center gap-4 px-4 py-3"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border bg-muted">
                  {photoUrl ? (
                    // URL firmada del storage (R2). Solo lectura de exhibición
                    // (RB-09) — nunca se usa para subir archivos.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={photoUrl}
                      alt={`${vehicle.licensePlate} en exhibición`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <ImageIcon className="h-5 w-5 text-muted-foreground" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/vehicles/${vehicle.id}`}
                    className="block truncate text-sm font-medium hover:underline"
                  >
                    {vehicle.licensePlate}
                  </Link>
                  <p className="truncate text-sm text-muted-foreground">
                    {vehicleDescription(vehicle)}
                  </p>
                  {formatArtsDate(vehicle.consignedAt) && (
                    <p className="text-xs text-muted-foreground">
                      En exhibición desde {formatArtsDate(vehicle.consignedAt)}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAction({ vehicle, purpose: "sale" })}
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Vender
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setAction({ vehicle, purpose: "return" })}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Devolver
                  </Button>
                </div>
              </li>
            );
          })}
          </ul>
          {meta && meta.totalPages > 1 && (
            <div className="rounded-lg border">
              <AdminTablePagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                isFetching={vehiclesQuery.isFetching}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}

      <Dialog open={Boolean(action)} onOpenChange={(open) => !open && setAction(null)}>
        <DialogPopup className="sm:max-w-md">
          <DialogTitle>
            {action?.purpose === "sale"
              ? `Vender ${action?.vehicle.licensePlate ?? "vehículo"}`
              : `Devolver ${action?.vehicle.licensePlate ?? "vehículo"}`}
          </DialogTitle>
          <DialogDescription>
            {action?.purpose === "sale"
              ? "Generá el QR de venta. El comprador lo escanea en la concesionaria para firmar la titularidad."
              : "Generá el QR de devolución. El vendedor original lo escanea para recuperar la titularidad."}
          </DialogDescription>

          {action && (
            <QrTransferPanel
              key={`${action.purpose}-${action.vehicle.id}`}
              vehicle={{
                id: action.vehicle.id,
                licensePlate: action.vehicle.licensePlate,
              }}
              purpose={action.purpose}
              onMutationEnd={() => {
                // Vender/Devolver cambia la exhibición Y el conjunto que
                // devuelve `GET /vehicles` en contexto DEALERSHIP (D-TL-19).
                // `invalidateVehicleViews` cubre ambas superficies (y las
                // demás vistas del conjunto) con una sola llamada.
                invalidateVehicleViews(queryClient);
                setAction(null);
              }}
            />
          )}
        </DialogPopup>
      </Dialog>
    </div>
  );
}
