"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { ArrowRight, ArrowRightLeft, Store, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { useActiveContext } from "@/hooks/use-active-context";
import { vehicleApi } from "@/lib/api";
import { errorStatus } from "@/lib/api-error";
import { MEDIA_STALE_TIME } from "@/lib/constants";
import { combinedPageMeta } from "@/lib/pagination";
import { activeConsignmentDealership } from "@/lib/consignment";
import { vehicleKeys } from "@/lib/query-keys";
import { isVehicleOwner } from "@/lib/vehicle-ownership";
import { VehicleHeader } from "@/components/vehicle/vehicle-header";
import { PhotosSection } from "@/components/vehicle/photos-section";
import { DocumentsSection } from "@/components/vehicle/documents-section";
// import { MileageSection } from "@/components/vehicle/mileage-section";
import { HistorySection } from "@/components/vehicle/history-section";
import { VehicleDetailSkeleton } from "@/components/vehicle/vehicle-detail-skeleton";
import { TransferDialog } from "@/components/transfer/transfer-dialog";
import { Can } from "@/components/auth/can";
import { PERMISSIONS } from "@/constants/permissions";

// ---------------------------------------------------------------------------
// Page — /vehicles/[id]
//
// Las secciones (Ficha / Kilometraje / Historial) viven en
// src/components/vehicle/*-section.tsx; Fotos y Documentos ya estaban
// extraídos. Este archivo concentra las 4 queries en paralelo (F-013 §5),
// los estados de carga/error (RF-6) y las acciones según rol/contexto.
// ---------------------------------------------------------------------------

export default function VehicleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const activeContext = useActiveContext();
  const queryClient = useQueryClient();
  const [transferOpen, setTransferOpen] = useState(false);
  // El historial es paginado: una página para las 4 fuentes (contrato del
  // backend). El paginador vive en HistorySection.
  const [historyPage, setHistoryPage] = useState(1);

  // F-013 §5: 3 llamadas en paralelo (edición también usa ["vehicle", id]).
  const vehicleQuery = useQuery({
    queryKey: vehicleKeys.detail(id),
    queryFn: () => vehicleApi.getVehicle(id),
    retry: false,
  });

  const photosQuery = useQuery({
    queryKey: vehicleKeys.photos(id),
    queryFn: () => vehicleApi.listPhotos(id),
    retry: false,
    // URLs firmadas (~1 h en backend): 5 min evita refetch en cada mount.
    staleTime: MEDIA_STALE_TIME,
  });

  const documentsQuery = useQuery({
    queryKey: vehicleKeys.documents(id),
    queryFn: () => vehicleApi.listDocuments(id),
    retry: false,
    // Idem photosQuery — URLs firmadas con expiración.
    staleTime: MEDIA_STALE_TIME,
  });

  // F-014 §5: 4ª llamada en paralelo (no bloquea la carga inicial del ficha).
  const historyQuery = useQuery({
    queryKey: vehicleKeys.history(id, historyPage),
    queryFn: () =>
      vehicleApi.getVehicleHistory(id, { page: historyPage, limit: 20 }),
    retry: false,
    // Cambio de página: se conserva la anterior mientras llega la nueva.
    placeholderData: keepPreviousData,
  });

  // Página fuera de rango (p. ej. tras una baja): el backend responde
  // data: [] con meta coherente, así que se corrige a la última válida.
  // Ajuste de estado durante el render (patrón usado en atenciones): tras el
  // set la condición deja de cumplirse, sin loop.
  const historyMeta = historyQuery.data
    ? combinedPageMeta([
        historyQuery.data.transfers,
        historyQuery.data.mileages,
        historyQuery.data.ownerships,
        historyQuery.data.careEpisodes,
      ])
    : undefined;
  if (
    historyMeta &&
    historyMeta.totalPages > 0 &&
    historyPage > historyMeta.totalPages
  ) {
    setHistoryPage(historyMeta.totalPages);
  }

  // Loading: ficha aún no disponible → skeleton (no spinner centrado).
  if (vehicleQuery.isLoading) {
    return <VehicleDetailSkeleton />;
  }

  // RF-6: errores de carga del vehículo (404 / 403 / genérico).
  if (vehicleQuery.isError || !vehicleQuery.data) {
    const status = errorStatus(vehicleQuery.error);
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
        <Card>
          <CardContent className="py-8 text-center">
            {status === 404 ? (
              <>
                <p className="text-lg font-semibold">Vehículo no encontrado</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  El vehículo que buscás no existe o fue eliminado.
                </p>
              </>
            ) : status === 403 ? (
              <>
                <p className="text-lg font-semibold">Acceso denegado</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  No tenés permiso para ver este vehículo.
                </p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold">
                  No se pudo cargar el vehículo
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Ocurrió un error al consultar el vehículo. Intentalo
                  nuevamente.
                </p>
              </>
            )}
            <div className="mt-4 flex justify-center gap-2">
              <Link href="/vehicles">
                <Button variant="outline">Volver a mis vehículos</Button>
              </Link>
              {status !== 404 && status !== 403 && (
                <Button onClick={() => vehicleQuery.refetch()}>Reintentar</Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const vehicle = vehicleQuery.data;
  const isOwner = isVehicleOwner(vehicle, user?.id);

  // D-12 (Gap 1): el backend calcula las capacidades para ESTE usuario y
  // contexto activo (ownership ≠ access; una concesionaria puede editar sin
  // ser "owner"). CONTRACT TOLERANCE: mientras un backend previo no envíe
  // `capabilities`, se cae al comportamiento anterior basado en ownership.
  const canEdit = vehicle.capabilities?.canEdit ?? isOwner;
  // const canRecordMileage = vehicle.capabilities?.canRecordMileage ?? isOwner;

  // Milestone consignación (D-107/RB-09): durante la exhibición la dealership
  // es titular intermedio. El banner se muestra a QUIEN NO PUEDE EDITAR
  // (lectores); el miembro titular ve la ficha normal (D-TL-12).
  const consignmentDealership = activeConsignmentDealership(vehicle);
  const showConsignmentBanner = !!consignmentDealership && !canEdit;

  return (
    <div className="flex flex-col gap-6">
      {/* Hero */}
      <VehicleHeader
        vehicle={vehicle}
        canEdit={canEdit}
        showSharedBadge={!isOwner}
      />

      {/* Banner de consignación (D-107): visible para quien lee el vehículo
          mientras la concesionaria es titular intermedio. */}
      {showConsignmentBanner && consignmentDealership && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm"
        >
          <Store className="h-4 w-4 shrink-0 text-primary" />
          <p>
            En consignación en{" "}
            <span className="font-semibold">
              {consignmentDealership.name}
            </span>
            . Durante la exhibición, fotos, documentos y kilometraje no se
            pueden modificar.
          </p>
        </div>
      )}

      {/* Acciones específicas del contexto — filas a ancho completo con
          icono + título + subtítulo y flecha (patrón de la captura de
          referencia). El contenedor es columna porque las filas son w-full. */}
      <div className="flex flex-col gap-3">
        {/* Iteración 2-2 / RF-8: "Registrar servicio" solo para el owner en
            contexto PERSONAL (null). Con taller seleccionado (WORKSHOP) el
            owner ve el flujo del taller. */}
        {isOwner && activeContext === null && (
          <>
            {/* Fila primaria: CTA destacada sobre bg-primary. El Link es la
                fila entera (no un Button anidado) para que el target de
                clic/teclado sea todo el bloque. */}
            <Link
              href={`/vehicles/${vehicle.id}/servicios/nueva`}
              className="group flex w-full items-center gap-3 rounded-xl bg-primary px-4 py-3.5 text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/70 motion-reduce:transition-none"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-foreground/10"
              >
                <Wrench className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  Registrar servicio
                </span>
                <span className="block text-xs text-primary-foreground/80">
                  Agregar una nueva atención
                </span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:translate-x-0"
              />
            </Link>
            {/* Fase 1 / D-078: CTA de transferencia — owner + contexto PERSONAL
                (un taller activo devolvería 403 en el flujo de propietario). */}
            <Can perform={PERMISSIONS.vehicleTransfer} fallback={null}>
              <button
                type="button"
                onClick={() => setTransferOpen(true)}
                className="group flex w-full items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10"
                >
                  <ArrowRightLeft className="h-5 w-5 text-primary" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-foreground">
                    Transferir vehículo
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Cambiar titularidad
                  </span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5 motion-reduce:translate-x-0"
                />
              </button>
            </Can>
            <TransferDialog
              open={transferOpen}
              onOpenChange={setTransferOpen}
              vehicle={{
                id: vehicle.id,
                licensePlate: vehicle.licensePlate,
              }}
            />
          </>
        )}
      </div>

      {/* Fotos (signed URLs batch ?signed=true + visor full-screen) */}
      <PhotosSection
        vehicleId={vehicle.id}
        canWrite={canEdit}
        photos={photosQuery.data ?? []}
        isLoading={photosQuery.isLoading}
        isError={photosQuery.isError}
        refetch={() =>
          queryClient.invalidateQueries({
            queryKey: vehicleKeys.photos(vehicle.id),
          })
        }
      />

      {/* Documentos (signed URLs batch ?signed=true + preview PDF/imagen) */}
      <DocumentsSection
        vehicleId={vehicle.id}
        canWrite={canEdit}
        documents={documentsQuery.data ?? []}
        isLoading={documentsQuery.isLoading}
        isError={documentsQuery.isError}
        refetch={() =>
          queryClient.invalidateQueries({
            queryKey: vehicleKeys.documents(vehicle.id),
          })
        }
      />

      {/* Kilometraje (últimos 5 de GET /:id) */}
      {/* <MileageSection vehicle={vehicle} canWrite={canRecordMileage} /> */}

      {/* Historial (F-014 / D-052: merge cronológico de transfers, km y
          titularidad — mismo timeline que el dashboard) */}
      <HistorySection
        history={historyQuery.data}
        isLoading={historyQuery.isLoading}
        isError={historyQuery.isError}
        isFetching={historyQuery.isFetching}
        refetch={() =>
          queryClient.invalidateQueries({
            queryKey: vehicleKeys.history(vehicle.id),
          })
        }
        vehicleId={vehicle.id}
        page={historyPage}
        onPageChange={setHistoryPage}
      />
    </div>
  );
}
