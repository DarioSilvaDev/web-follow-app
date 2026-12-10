"use client";

import Link from "next/link";
import { CheckCircle2, Eye, ImagePlus, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { AttachmentsUploader } from "@/components/care-episode/attachments-uploader";
import type { CareEpisodeAttachment } from "@/types/care-episode";
import type { SuccessState } from "../check-in-types";

interface SuccessSectionProps {
  success: SuccessState;
  beforePhotoCount: number;
  skipBeforePhoto: boolean;
  uploadFailed: boolean;
  onUploaded: (attachment: CareEpisodeAttachment) => void;
  onUploadError: () => void;
  onSkipBeforePhoto: () => void;
  onFinalize: () => void;
  onReset: () => void;
}

/** Pantalla de éxito (two-step: el episodio ya existe, la evidencia va acá). */
export function SuccessSection({
  success,
  beforePhotoCount,
  skipBeforePhoto,
  uploadFailed,
  onUploaded,
  onUploadError,
  onSkipBeforePhoto,
  onFinalize,
  onReset,
}: SuccessSectionProps) {
  const { result, requiresBeforePhoto } = success;
  const beforePhotoMissing = requiresBeforePhoto && beforePhotoCount === 0;
  const finalizeBlocked = beforePhotoMissing && !skipBeforePhoto;

  return (
    <Card>
      <CardContent className="grid gap-4">
        <Callout variant="success" icon={CheckCircle2}>
          Atención ingresada — {result.licensePlate}
        </Callout>

        <p className="text-sm text-muted-foreground">
          {result.vehicleCreated
            ? "Registramos el vehículo en la plataforma."
            : "Atención sobre el vehículo ya registrado."}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {result.ownerContact.status === "unavailable" ? (
            <Badge variant="warning">Sin canal de reclamo</Badge>
          ) : result.ownerContact.phoneMasked ? (
            <Badge variant="secondary">
              Contacto: {result.ownerContact.phoneMasked}
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/vehicles/${result.vehicleId}/servicios/${result.careEpisodeId}`}
          >
            <Button variant="outline">
              <Eye className="h-4 w-4" aria-hidden="true" />
              Ver atención
            </Button>
          </Link>
          <a href="#evidencia-ingreso">
            <Button variant="outline">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              Cargar fotos de ingreso
            </Button>
          </a>
        </div>

        <div
          id="evidencia-ingreso"
          className="grid gap-2 rounded-control p-4 ring-1 ring-foreground/10"
        >
          <div>
            <p className="text-sm font-medium">Evidencia de ingreso</p>
            {!requiresBeforePhoto && (
              <p className="text-xs text-muted-foreground">
                Recomendamos subir al menos 1 foto del tablero en la fase
                &quot;Antes&quot;. No es obligatoria.
              </p>
            )}
          </div>

          {beforePhotoMissing && (
            <Callout variant="warning" icon={Info} role="alert">
              Falta la foto del tablero: es obligatoria cuando el odómetro no se
              puede leer.
            </Callout>
          )}

          {skipBeforePhoto && (
            <Callout variant="warning" icon={Info} role="status">
              La foto del tablero quedó pendiente. Podés cargarla después desde
              la atención.
            </Callout>
          )}

          <AttachmentsUploader
            episodeId={result.careEpisodeId}
            defaultPhase="before"
            onUploaded={onUploaded}
            onUploadError={onUploadError}
          />

          {beforePhotoMissing && uploadFailed && !skipBeforePhoto && (
            <Button type="button" variant="outline" onClick={onSkipBeforePhoto}>
              Cargarla después desde la atención
            </Button>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button onClick={onFinalize} disabled={finalizeBlocked}>
          Finalizar
        </Button>
        <Button variant="outline" onClick={onReset}>
          Registrar otra atención
        </Button>
      </CardFooter>
    </Card>
  );
}
