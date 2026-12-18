"use client";

/**
 * Estado compartido de búsqueda/filtros del catálogo de tipos de atención
 * (admin). Una sola fuente para la vista mobile y la tabla desktop: si se
 * filtra en una, la otra muestra el mismo resultado.
 *
 * Todo el filtrado es client-side porque `GET /admin/service-types` no tiene
 * query params. Los conteos de las pills siempre se calculan sobre la lista
 * COMPLETA (no sobre el resultado filtrado).
 */
import { useMemo, useState } from "react";
import type { AdminServiceTypeItem } from "@/types/admin";

export type ServiceTypeStatusFilter = "all" | "active" | "inactive";

export interface ServiceTypeSpecialtyOption {
  id: string;
  code: string;
  name: string;
}

export interface ServiceTypeFilterCounts {
  all: number;
  active: number;
  inactive: number;
}

export function useServiceTypeFilters(serviceTypes: AdminServiceTypeItem[]) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<ServiceTypeStatusFilter>("all");
  const [specialtyFilter, setSpecialtyFilter] = useState<string | null>(null);

  const counts = useMemo<ServiceTypeFilterCounts>(() => {
    const active = serviceTypes.filter((item) => item.isActive).length;
    return {
      all: serviceTypes.length,
      active,
      inactive: serviceTypes.length - active,
    };
  }, [serviceTypes]);

  // Especialidades derivadas de los propios serviceTypes (sin endpoints nuevos).
  const specialties = useMemo<ServiceTypeSpecialtyOption[]>(() => {
    const byId = new Map<string, ServiceTypeSpecialtyOption>();
    for (const serviceType of serviceTypes) {
      for (const specialty of serviceType.specialties) {
        byId.set(specialty.id, specialty);
      }
    }
    return Array.from(byId.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [serviceTypes]);

  const term = search.trim().toLowerCase();

  const filtered = useMemo(() => {
    return serviceTypes.filter((serviceType) => {
      if (statusFilter === "active" && !serviceType.isActive) return false;
      if (statusFilter === "inactive" && serviceType.isActive) return false;
      if (
        specialtyFilter &&
        !serviceType.specialties.some(
          (specialty) => specialty.id === specialtyFilter,
        )
      ) {
        return false;
      }
      if (!term) return true;
      return (
        serviceType.name.toLowerCase().includes(term) ||
        serviceType.code.toLowerCase().includes(term) ||
        serviceType.specialties.some((specialty) =>
          specialty.name.toLowerCase().includes(term),
        )
      );
    });
  }, [serviceTypes, statusFilter, specialtyFilter, term]);

  const selectedSpecialty =
    specialties.find((specialty) => specialty.id === specialtyFilter) ?? null;

  const hasActiveFilters =
    term.length > 0 || statusFilter !== "all" || specialtyFilter !== null;

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setSpecialtyFilter(null);
  };

  return {
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    specialtyFilter,
    setSpecialtyFilter,
    selectedSpecialty,
    specialties,
    counts,
    filtered,
    hasActiveFilters,
    clearFilters,
  };
}

/** Estado devuelto por el hook (para props de componentes presentacionales). */
export type ServiceTypeFiltersState = ReturnType<typeof useServiceTypeFilters>;
