"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Info, Loader2, Search, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BranchRequiredCallout } from "@/components/workshop/branch-required-callout";
import { WorkshopBranchForm } from "@/components/workshop/workshop-branch-form";
import { useActiveContext } from "@/hooks/use-active-context";
import { useAuth } from "@/hooks/use-auth";
import {
  isWorkshopBranchBlocked,
  useWorkshopBranchReadiness,
} from "@/hooks/use-workshop-branch-readiness";
import { careEpisodeApi, workshopApi } from "@/lib/api";
import {
  resolveCheckInError,
  resolveLookupErrorMessage,
} from "@/lib/check-in-errors";
import {
  isValidLicensePlate,
  LICENSE_PLATE_FORMAT_ERROR,
} from "@/lib/license-plate";
import { normalizeVin } from "@/lib/vin";
import {
  careEpisodeKeys,
  vehicleKeys,
  workshopKeys,
} from "@/lib/query-keys";
import type {
  CareEpisodeAttachment,
  CheckInInput,
} from "@/types/care-episode";
import {
  DEFAULT_FORM_VALUES,
  ERROR_FIELD_TO_FORM_PATH,
  OTHER_OPTION,
  SECTION_FOR_FIELD,
  checkInSchema,
  type CheckInFormValues,
} from "./check-in-schema";
import {
  vehicleSummary,
  type LookupState,
  type SuccessState,
} from "./check-in-types";
import {
  initialPhoneChoice,
  phonePairForChoice,
  type OwnerPhoneChoice,
} from "./owner-phone";
import { CheckInForm } from "./components/check-in-form";
import { SuccessSection } from "./components/success-section";

// ---------------------------------------------------------------------------
// B-2 — "Nueva atención" (check-in unificado de taller).
//
// Journey: buscar patente → si existe, confirmar y continuar; si no existe, el
// backend la registra como vehículo nuevo. En ambos casos se envía
// `POST /api/care-episodes/check-in` con la PATENTE (no `vehicleId`).
//
// El endpoint viejo (`POST /care-episodes`) NO se usa acá: el server resuelve
// reutilización/creación en una transacción y devuelve `vehicleCreated`, que es
// la fuente de verdad del mensaje de éxito.
//
// WORKSHOP-only: sin taller seleccionado la página solo orienta (el backend
// responde 403 en PERSONAL, D-024 A2 / D-035).
//
// Esta página orquesta lookup, queries y submit; el formulario vive en
// `components/` con sus secciones suscritas localmente (useWatch), sin
// `watch()` globales que re-rendericen todo el árbol por tecla.
// ---------------------------------------------------------------------------

export default function NewCareEpisodePage() {
  const activeContext = useActiveContext();
  const workshopId =
    activeContext?.type === "WORKSHOP" ? activeContext.workshopId : null;
  const { status, user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const hasWorkshopMembership = (user?.workshopMemberships?.length ?? 0) > 0;

  // Guard de membresía (PO): sin taller no hay journey de atenciones →
  // redirect a /dashboard. UX únicamente — el backend ya enforcea (403
  // WorkshopOnly). Durante `loading` NO se redirige (evita un falso
  // redirect en el bootstrap de la sesión).
  useEffect(() => {
    if (status !== "loading" && !hasWorkshopMembership) {
      router.replace("/dashboard");
    }
  }, [status, hasWorkshopMembership, router]);

  // ── Búsqueda por patente ──────────────────────────────────────────────────
  const [plateInput, setPlateInput] = useState("");
  // Error de formato (AAA111 / AA111AA) — se valida ANTES del lookup para no
  // consultar/persistir una patente que el backend rechazaría igual.
  const [plateFormatError, setPlateFormatError] = useState<string | null>(null);
  const [lookup, setLookup] = useState<LookupState>({ status: "idle" });
  const [confirmedVehicle, setConfirmedVehicle] = useState(false);
  /** Decisión del taller sobre el celular del propietario (D-215). */
  const [phoneChoice, setPhoneChoice] = useState<OwnerPhoneChoice>("custom");
  const lastPlateRef = useRef("");
  const plateInputRef = useRef<HTMLInputElement>(null);
  // CTA del banner: el diálogo devuelve el foco acá al cerrarse.
  const branchCtaRef = useRef<HTMLButtonElement>(null);
  const branchSelectRef = useRef<HTMLSelectElement>(null);
  const [branchDialogOpen, setBranchDialogOpen] = useState(false);

  // ── Formulario de check-in ────────────────────────────────────────────────
  const form = useForm<CheckInFormValues>({
    resolver: zodResolver(checkInSchema),
    defaultValues: DEFAULT_FORM_VALUES,
  });
  const { setValue, setError, clearErrors, getValues, reset } = form;

  const phoneHint =
    lookup.status === "found" ? (lookup.vehicle.ownerPhone ?? null) : null;

  // Sincronizar el formulario con la opción elegida aunque la sección
  // "Contacto" esté cerrada (el acordeón no monta el panel hasta abrirlo).
  useEffect(() => {
    const pair = phonePairForChoice(phoneChoice, phoneHint);
    setValue("phoneAreaCode", pair.areaCode);
    setValue("phoneNationalNumber", pair.nationalNumber);
    setValue("phoneUnavailable", phoneChoice === "unavailable");
    clearErrors(["phoneAreaCode", "phoneNationalNumber"]);
  }, [phoneChoice, phoneHint, setValue, clearErrors]);

  // ── Navegación entre secciones (solo una abierta a la vez) ──
  const [openSection, setOpenSection] = useState<string[]>([]);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [success, setSuccess] = useState<SuccessState | null>(null);
  const [beforePhotoCount, setBeforePhotoCount] = useState(0);
  const [skipBeforePhoto, setSkipBeforePhoto] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);

  // ── Sucursales del taller (GET /workshops/:id — branches activas) ─────────
  const workshopQuery = useQuery({
    queryKey: workshopKeys.detail(workshopId),
    queryFn: () => workshopApi.getWorkshop(workshopId!),
    enabled: workshopId !== null,
  });
  const branches = workshopQuery.data?.branches ?? [];
  const branchesLoading = workshopId !== null && workshopQuery.isLoading;
  const { status: branchStatus, canManageBranches } =
    useWorkshopBranchReadiness();
  const isBranchBlocked = isWorkshopBranchBlocked(branchStatus);

  const resetFormForLookup = () => {
    // Conserva la sucursal elegida (si existía) y limpia el resto: los datos
    // de una patente no deben viajar a otra.
    reset({ ...DEFAULT_FORM_VALUES, branchId: getValues("branchId") });
    setPhoneChoice("custom");
    setSubmitError(null);
  };

  const runLookup = async (plate: string) => {
    const normalized = plate.trim().toUpperCase(); // D-037/D-042
    if (normalized.length === 0) {
      return;
    }
    lastPlateRef.current = normalized;
    setLookup({ status: "searching" });
    setConfirmedVehicle(false);
    setSubmitError(null);
    try {
      const vehicle = await careEpisodeApi.lookupVehicleByPlate(normalized);
      setLookup({ status: "found", plate: normalized, vehicle });
      resetFormForLookup();
      // Preselección: el dato registrado, salvo que parezca del dueño anterior
      // (en ese caso se prefiere el del titular o se pide cargar uno nuevo).
      setPhoneChoice(initialPhoneChoice(vehicle.ownerPhone ?? null));
    } catch (error) {
      const apiError = error as { status?: number };
      if (apiError.status === 404) {
        setLookup({ status: "not-found", plate: normalized });
        resetFormForLookup();
        return;
      }
      const info = resolveLookupErrorMessage(error);
      setLookup({
        status: "error",
        message: info.message,
        detail: info.detail,
      });
    }
  };

  const handleLookupSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    // Control de formato: solo AAA111 (3.er carácter letra) o AA111AA (3.er
    // carácter número). Sin formato válido no se consulta el backend.
    if (!isValidLicensePlate(plateInput)) {
      setPlateFormatError(LICENSE_PLATE_FORMAT_ERROR);
      setLookup({ status: "idle" });
      setConfirmedVehicle(false);
      return;
    }
    setPlateFormatError(null);
    void runLookup(plateInput);
  };

  // Editar la patente invalida el resultado: hay que volver a buscar antes de
  // poder enviar (nunca se reutiliza el vehículo de una patente anterior).
  const handlePlateChange = (value: string) => {
    setPlateInput(value);
    setPlateFormatError(null);
    if (lookup.status !== "idle" && lookup.status !== "searching") {
      setLookup({ status: "idle" });
      setConfirmedVehicle(false);
      setSubmitError(null);
    }
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const buildVehiclePayload = (
    values: CheckInFormValues,
  ): Partial<CheckInInput> => {
    const payload: Partial<CheckInInput> = {};

    if (values.brandSelection === OTHER_OPTION) {
      const brandName = values.brandName.trim();
      if (brandName !== "") payload.brandName = brandName;
    } else if (values.brandSelection !== "") {
      payload.brandId = values.brandSelection;
    }

    if (values.modelSelection === OTHER_OPTION) {
      const modelName = values.modelName.trim();
      if (modelName !== "") payload.modelName = modelName;
    } else if (values.modelSelection !== "") {
      payload.modelId = values.modelSelection;
    }

    const vin = normalizeVin(values.vin);
    if (vin !== "") payload.vin = vin;

    return payload;
  };

  const buildOwnerPhone = (
    values: CheckInFormValues,
  ): CheckInInput["ownerPhone"] => {
    if (values.phoneUnavailable) return undefined;
    const areaCode = values.phoneAreaCode.trim();
    const nationalNumber = values.phoneNationalNumber.trim();
    if (areaCode === "" && nationalNumber === "") return undefined;
    return { areaCode, nationalNumber };
  };

  const onSubmit = async (values: CheckInFormValues) => {
    if (lookup.status !== "found" && lookup.status !== "not-found") {
      return;
    }
    if (lookup.status === "found" && !confirmedVehicle) {
      return;
    }

    setSubmitError(null);
    clearErrors();

    const unreadable = values.mileageInUnreadable;
    const ownerPhone = buildOwnerPhone(values);
    const payload: CheckInInput = {
      licensePlate: lookup.plate,
      branchId: values.branchId,
      ...(lookup.status === "not-found" ? buildVehiclePayload(values) : {}),
      ...(unreadable
        ? {
            mileageInUnreadable: true,
            mileageInUnreadableReason: values.mileageInUnreadableReason.trim(),
          }
        : { mileageIn: Number(values.mileageIn.trim()) }),
      ...(values.customerComplaint.trim() !== ""
        ? { customerComplaint: values.customerComplaint.trim() }
        : {}),
      ...(values.customerNotes.trim() !== ""
        ? { customerNotes: values.customerNotes.trim() }
        : {}),
      ...(values.internalNotes.trim() !== ""
        ? { internalNotes: values.internalNotes.trim() }
        : {}),
      ...(values.serviceTypeIds.length > 0
        ? { serviceTypeIds: values.serviceTypeIds }
        : {}),
      ...(values.otherServiceSelected && values.customServiceLabel.trim() !== ""
        ? { customServiceLabel: values.customServiceLabel.trim() }
        : {}),
      ...(ownerPhone ? { ownerPhone } : {}),
      // "Sí, sigue vigente" y "Usar este otro número" son confirmaciones
      // explícitas de un dato ya registrado (D-215). "Otro número" no.
      ...((phoneChoice === "keep" || phoneChoice === "alternative") &&
      ownerPhone
        ? { ownerPhoneConfirmed: true }
        : {}),
    };

    try {
      const response = await careEpisodeApi.checkIn(payload);
      const result = response.data;

      setSuccess({ result, requiresBeforePhoto: unreadable });
      setBeforePhotoCount(0);
      setSkipBeforePhoto(false);
      setUploadFailed(false);

      // Listado de atenciones del taller (`atenciones/page.tsx:125`): prefijo
      // sin página para cubrir cualquier paginación ya cacheada.
      if (workshopId) {
        void queryClient.invalidateQueries({
          queryKey: careEpisodeKeys.listForWorkshop(workshopId),
        });
      }
      // Historia del vehículo (`vehicles/[id]/page.tsx:489`).
      void queryClient.invalidateQueries({
        queryKey: vehicleKeys.history(result.vehicleId),
      });
      // Detalle del episodio (puede haberse cacheado desde otra superficie).
      void queryClient.invalidateQueries({
        queryKey: careEpisodeKeys.detail(result.careEpisodeId),
      });
    } catch (error) {
      const info = resolveCheckInError(error);
      const path = info.field
        ? ERROR_FIELD_TO_FORM_PATH[info.field]
        : undefined;
      if (path) {
        setError(path, { type: "server", message: info.message });
      } else {
        setSubmitError(info.message);
      }
      // 409 de VIN / vehículo dado de baja: conservar el formulario y devolver
      // el foco a la patente para revisar el vehículo.
      if (info.focusPlate) {
        plateInputRef.current?.focus();
        plateInputRef.current?.scrollIntoView({ block: "center" });
      }
    }
  };

  const resetAfterSuccess = () => {
    setSuccess(null);
    setLookup({ status: "idle" });
    setConfirmedVehicle(false);
    setPlateInput("");
    setPlateFormatError(null);
    setSubmitError(null);
    setBeforePhotoCount(0);
    setSkipBeforePhoto(false);
    setUploadFailed(false);
    reset(DEFAULT_FORM_VALUES);
  };

  const handleAttachmentUploaded = (attachment: CareEpisodeAttachment) => {
    setUploadFailed(false);
    if (attachment.phase === "before") {
      setBeforePhotoCount((count) => count + 1);
    }
    if (success) {
      void queryClient.invalidateQueries({
        queryKey: careEpisodeKeys.detail(success.result.careEpisodeId),
      });
      void queryClient.invalidateQueries({
        queryKey: vehicleKeys.history(success.result.vehicleId),
      });
    }
  };

  // Submit inválido: mover la vista a la primera sección con error (sin
  // perder los valores ya cargados: RHF conserva el estado del formulario).
  const onInvalid = (errors: FieldErrors<CheckInFormValues>) => {
    const firstField = Object.keys(errors)[0] as
      | keyof CheckInFormValues
      | undefined;
    const target = firstField ? SECTION_FOR_FIELD[firstField] : undefined;
    if (target) setOpenSection([target]);
  };

  // ── Estados de la página ──────────────────────────────────────────────────

  // Sin taller seleccionado: WORKSHOP-only por diseño (D-024 A2 / D-035).
  if (workshopId === null) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
        <Heading />
        <Card>
          <CardContent>
            <p role="status" className="text-sm text-muted-foreground">
              Para registrar una atención necesitás operar en el contexto de un
              taller.{" "}
              {hasWorkshopMembership
                ? "Entrá a la sección Talleres del menú y elegí tu taller para activar su contexto."
                : "Todavía no formás parte de un taller. Pedí una invitación por email para sumarte al equipo de uno."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const showForm =
    lookup.status === "not-found" ||
    (lookup.status === "found" && confirmedVehicle);

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <Heading />

      {/* Gate de sucursales: banner ARRIBA de todo (fuera del acordeón) para
          que se vea aunque "Datos de ingreso" esté cerrado. En error NO se
          afirma que no hay sucursales; el submit queda habilitado. */}
      {(isBranchBlocked || branchStatus === "error") && (
        <BranchRequiredCallout
          variant={
            branchStatus === "error"
              ? "error"
              : canManageBranches
                ? "can-manage"
                : "read-only"
          }
          workshopId={workshopId}
          onRetry={() => void workshopQuery.refetch()}
          action={
            canManageBranches ? (
              <Button
                ref={branchCtaRef}
                type="button"
                className="min-h-11 px-5"
                aria-haspopup="dialog"
                onClick={() => setBranchDialogOpen(true)}
              >
                <Store className="mr-1.5" aria-hidden="true" />
                Agregar sucursal
              </Button>
            ) : undefined
          }
        />
      )}

      {/* Alta inline: no navegamos, así la patente ya buscada y el form de
          check-in se conservan. El form comparte la key ["workshop", id] con
          el hook → al crear, la lista de sucursales se refresca sola. */}
      <Dialog open={branchDialogOpen} onOpenChange={setBranchDialogOpen}>
        {branchDialogOpen && (
          <DialogPopup
            finalFocus={branchCtaRef}
            className="max-h-[90vh] overflow-y-auto"
          >
            <DialogTitle>Agregar sucursal</DialogTitle>
            <DialogDescription>
              {canManageBranches
                ? "Cargá una sucursal y seguí con el check-in sin perder la patente buscada."
                : "Pedile a un administrador del taller que agregue una."}
            </DialogDescription>
            {canManageBranches &&
              (workshopQuery.data ? (
                <WorkshopBranchForm
                  workshop={workshopQuery.data}
                  onSuccess={() => {
                    setBranchDialogOpen(false);
                    // Al crear, el banner (y su CTA) se desmonta al pasar a
                    // "ready": el foco va al selector de sucursal, que ya
                    // tiene la nueva opción disponible.
                    setTimeout(() => branchSelectRef.current?.focus(), 0);
                  }}
                  onCancel={() => setBranchDialogOpen(false)}
                />
              ) : (
                <p className="text-sm text-muted-foreground" role="status">
                  No pudimos cargar los datos del taller. Cerrá y reintentá.
                </p>
              ))}
          </DialogPopup>
        )}
      </Dialog>

      {success ? (
        <SuccessSection
          success={success}
          beforePhotoCount={beforePhotoCount}
          skipBeforePhoto={skipBeforePhoto}
          uploadFailed={uploadFailed}
          onUploaded={handleAttachmentUploaded}
          onUploadError={() => setUploadFailed(true)}
          onSkipBeforePhoto={() => setSkipBeforePhoto(true)}
          onFinalize={() => router.push("/atenciones")}
          onReset={resetAfterSuccess}
        />
      ) : (
        <>
          {/* Búsqueda por patente */}
          <Card>
            <CardContent className="grid gap-4">
              <h2 className="text-base font-semibold">Buscar vehículo</h2>
              <form onSubmit={handleLookupSubmit} className="grid gap-2">
                <Label htmlFor="plate">Patente del vehículo</Label>
                <div className="flex gap-2">
                  <Input
                    id="plate"
                    ref={plateInputRef}
                    placeholder="Ej. ABC123"
                    sanitize="plate"
                    maxLength={7}
                    autoComplete="off"
                    aria-invalid={plateFormatError ? true : undefined}
                    value={plateInput}
                    onChange={(event) => handlePlateChange(event.target.value)}
                  />
                  <Button
                    type="submit"
                    disabled={
                      lookup.status === "searching" || plateInput.trim() === ""
                    }
                  >
                    {lookup.status === "searching" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    Buscar
                  </Button>
                </div>
                {plateFormatError ? (
                  <p className="text-sm text-destructive" role="alert">
                    {plateFormatError}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Formato: AAA111 (vieja) o AA111AA (nueva).
                  </p>
                )}
              </form>

              {lookup.status === "searching" && (
                <p className="text-sm text-muted-foreground" role="status">
                  Buscando vehículo...
                </p>
              )}

              {lookup.status === "found" && !confirmedVehicle && (
                <div
                  className="grid gap-3 rounded-control border border-border bg-muted/30 p-4"
                  data-testid="vehicle-found"
                >
                  <div className="grid gap-1">
                    <p className="text-sm font-semibold">
                      Encontramos el vehículo
                    </p>
                    <p className="text-sm font-semibold">
                      {lookup.vehicle.licensePlate}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {vehicleSummary(lookup.vehicle) ||
                        "Sin datos de catálogo"}
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => setConfirmedVehicle(true)}
                  >
                    Continuar con el check-in
                  </Button>
                </div>
              )}

              {lookup.status === "not-found" && (
                <Callout variant="info" icon={Info}>
                  No encontramos la patente {lookup.plate}. Lo registramos como
                  vehículo nuevo.
                </Callout>
              )}

              {lookup.status === "error" && (
                <div className="grid gap-2" role="alert">
                  <p className="text-sm text-destructive">{lookup.message}</p>
                  {lookup.detail && (
                    <p className="text-xs text-muted-foreground">
                      {lookup.detail}
                    </p>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void runLookup(lastPlateRef.current)}
                  >
                    Reintentar
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Check-in: rama reutilizar (confirmada) o rama crear (404) */}
          {showForm &&
            (lookup.status === "found" || lookup.status === "not-found") && (
              <CheckInForm
                form={form}
                lookup={lookup}
                workshopId={workshopId}
                branches={branches}
                branchesLoading={branchesLoading}
                isBranchBlocked={isBranchBlocked}
                branchSelectRef={branchSelectRef}
                phoneHint={phoneHint}
                phoneChoice={phoneChoice}
                onPhoneChoiceChange={setPhoneChoice}
                openSection={openSection}
                onOpenSectionChange={setOpenSection}
                submitError={submitError}
                onSubmit={onSubmit}
                onInvalid={onInvalid}
              />
            )}
        </>
      )}
    </div>
  );
}

function Heading() {
  return (
    <div>
      <Link
        href="/dashboard"
        className="inline-flex min-h-9 items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Volver al inicio
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight">Nueva atención</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Registrá el ingreso (check-in) de un vehículo en el taller.
      </p>
    </div>
  );
}
