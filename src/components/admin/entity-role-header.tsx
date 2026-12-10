"use client";

import { Button } from "@/components/ui/button";
import { BackLink, PageHeader, PageTitle } from "@/components/ui/page-header";
import type { TenantRoleEntity } from "@/types/permission";

export interface EntityRoleHeaderProps {
  /** Tipo de entidad (contrato). */
  entityType: TenantRoleEntity;
  /** ID de la entidad (contrato). */
  entityId: string;
  /** Nombre de la entidad (contrato). Opcional: se muestra el ID si falta. */
  entityName?: string;
  /** Título de la pantalla (h1) (task). */
  title?: string;
  /** Meta secundaria bajo el título (task). */
  meta?: React.ReactNode;
  /** Callback del botón crear (task). */
  onCreate?: () => void;
  /** Etiqueta del botón crear (task, default según entidad). */
  createLabel?: string;
  /** Link de regreso (task). */
  backHref?: string;
  /** Etiqueta del link de regreso (task). */
  backLabel?: string;
}

const DEFAULT_CREATE_LABEL: Record<TenantRoleEntity, string> = {
  workshop: "Crear rol",
  dealership: "Crear rol",
};

export function EntityRoleHeader({
  entityType,
  entityId,
  entityName,
  title,
  meta,
  onCreate,
  createLabel,
  backHref,
  backLabel,
}: EntityRoleHeaderProps) {
  const label = createLabel ?? DEFAULT_CREATE_LABEL[entityType];
  const heading = title ?? (entityType === "workshop" ? "Roles del taller" : "Roles de la concesionaria");

  const entityMeta = (
    <span className="text-[length:var(--type-meta)] text-muted-foreground">
      {entityType === "workshop" ? "Taller" : "Concesionaria"}:{" "}
      <span className="font-medium text-foreground">{entityName ?? "—"}</span>
      <span className="text-muted-foreground"> · ID {entityId}</span>
    </span>
  );

  return (
    <PageHeader>
      {backHref && backLabel ? (
        <BackLink href={backHref}>{backLabel}</BackLink>
      ) : null}
      <PageTitle
        title={heading}
        meta={meta ?? entityMeta}
        actions={
          onCreate ? (
            <Button onClick={onCreate} className="shrink-0">
              {label}
            </Button>
          ) : null
        }
      />
    </PageHeader>
  );
}

export type { TenantRoleEntity };
