"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { CarFront, Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { vehicleApi } from "@/lib/api";
import { vehicleCatalogKeys } from "@/lib/query-keys";
import { OTHER_OPTION, type CheckInFormValues } from "../check-in-schema";
import { FieldError } from "./field-error";

/**
 * Rama CREAR: datos del vehículo que el taller registra en el momento.
 * La patente viene del lookup (no editable); marca/modelo son catálogo XOR
 * texto libre POR CAMPO (nunca id + texto a la vez). Sin año/versión/color.
 *
 * Suscripciones locales con `useWatch`: solo este bloque re-renderiza al
 * cambiar marca/modelo, no el resto de la página.
 */
export function VehicleDataFields({ plate }: { plate: string }) {
  const {
    register,
    setValue,
    formState: { errors },
  } = useFormContext<CheckInFormValues>();
  const brandSelection = useWatch<CheckInFormValues, "brandSelection">({
    name: "brandSelection",
  });
  const modelSelection = useWatch<CheckInFormValues, "modelSelection">({
    name: "modelSelection",
  });

  const catalogBrandId =
    brandSelection !== "" && brandSelection !== OTHER_OPTION
      ? brandSelection
      : "";

  const brandsQuery = useQuery({
    queryKey: vehicleCatalogKeys.brands(),
    queryFn: vehicleApi.listBrands,
  });

  const modelsQuery = useQuery({
    queryKey: vehicleCatalogKeys.models(catalogBrandId),
    queryFn: () => vehicleApi.listModels(catalogBrandId),
    enabled: catalogBrandId !== "",
  });

  const brandIsCatalog =
    brandSelection !== "" && brandSelection !== OTHER_OPTION;

  const handleBrandChange = (value: string) => {
    setValue("brandSelection", value, { shouldValidate: true });
    setValue("modelSelection", "");
    setValue("modelName", "");
  };

  return (
    <fieldset className="grid gap-3 rounded-control border border-border/60 bg-card p-4">
      <legend className="mb-1 px-1 text-sm font-semibold text-foreground">
        <span className="flex items-center gap-1.5">
          <CarFront
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          Datos del vehículo
        </span>
      </legend>

      <div className="grid gap-2">
        <Label htmlFor="check-in-plate">Patente</Label>
        <Input
          id="check-in-plate"
          value={plate}
          readOnly
          aria-readonly="true"
          data-testid="check-in-plate"
        />
        <p className="text-xs text-muted-foreground">
          La patente viene de la búsqueda y no se puede editar acá.
        </p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor="check-in-brand">Marca (opcional)</Label>
        <Select
          id="check-in-brand"
          value={brandSelection}
          onChange={(event) => handleBrandChange(event.target.value)}
          disabled={brandsQuery.isLoading}
        >
          <option value="">
            {brandsQuery.isLoading ? "Cargando..." : "Seleccionar"}
          </option>
          {brandsQuery.data?.map((brand) => (
            <option key={brand.id} value={brand.id}>
              {brand.name}
            </option>
          ))}
          <option value={OTHER_OPTION}>Otra marca</option>
        </Select>
        {brandsQuery.isError && (
          <p className="text-xs text-muted-foreground" role="alert">
            No pudimos cargar el catálogo. Podés elegir &quot;Otra marca&quot; y
            escribirla.
          </p>
        )}
        {brandSelection === OTHER_OPTION && (
          <div className="grid gap-2">
            <Label htmlFor="check-in-brand-name">Escribí la marca</Label>
            <Input
              id="check-in-brand-name"
              placeholder="Ej. Toyota"
              autoComplete="off"
              maxLength={100}
              aria-invalid={!!errors.brandName}
              {...register("brandName")}
            />
            {errors.brandName && (
              <FieldError>{errors.brandName.message}</FieldError>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="check-in-model">Modelo (opcional)</Label>
        {brandSelection === OTHER_OPTION ? (
          <>
            <Input
              id="check-in-model"
              placeholder="Ej. Corolla"
              autoComplete="off"
              maxLength={100}
              aria-invalid={!!errors.modelName}
              {...register("modelName")}
            />
            {errors.modelName && (
              <FieldError>{errors.modelName.message}</FieldError>
            )}
          </>
        ) : (
          <>
            <Select
              id="check-in-model"
              value={modelSelection}
              onChange={(event) =>
                setValue("modelSelection", event.target.value, {
                  shouldValidate: true,
                })
              }
              disabled={!brandIsCatalog || modelsQuery.isLoading}
            >
              <option value="">
                {modelsQuery.isLoading ? "Cargando..." : "Seleccionar"}
              </option>
              {modelsQuery.data?.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
              <option value={OTHER_OPTION}>Otro modelo</option>
            </Select>
            {modelsQuery.isError && (
              <p className="text-xs text-muted-foreground" role="alert">
                No pudimos cargar los modelos. Podés elegir &quot;Otro
                modelo&quot; y escribirlo.
              </p>
            )}
            {modelSelection === OTHER_OPTION && (
              <div className="grid gap-2">
                <Label htmlFor="check-in-model-name">Escribí el modelo</Label>
                <Input
                  id="check-in-model-name"
                  placeholder="Ej. Corolla"
                  autoComplete="off"
                  maxLength={100}
                  aria-invalid={!!errors.modelName}
                  {...register("modelName")}
                />
                {errors.modelName && (
                  <FieldError>{errors.modelName.message}</FieldError>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="check-in-vin">VIN (opcional)</Label>
        <Input
          id="check-in-vin"
          placeholder="Número de chasis"
          autoComplete="off"
          maxLength={17}
          aria-invalid={!!errors.vin}
          {...register("vin")}
        />
        {errors.vin ? (
          <FieldError>{errors.vin.message}</FieldError>
        ) : (
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            El VIN tiene 17 caracteres, sin las letras I, O ni Q. Mejora la
            trazabilidad de la historia del vehículo.
          </p>
        )}
      </div>
    </fieldset>
  );
}
