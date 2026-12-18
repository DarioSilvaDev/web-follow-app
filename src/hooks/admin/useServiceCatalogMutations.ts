"use client";

/**
 * Mutations del catálogo de atención en el workspace admin.
 *
 * Invalidación centralizada en `invalidateServiceCatalogViews`: cubre las
 * listas admin, el catálogo público de especialidades del taller y los tipos
 * de atención del check-in (se derivan de las especialidades).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { invalidateServiceCatalogViews } from "@/lib/query-keys";
import type {
  CreateAdminServiceTypeInput,
  CreateAdminSpecialtyInput,
  UpdateAdminServiceTypeInput,
  UpdateAdminSpecialtyInput,
} from "@/types/admin";

export function useCreateAdminSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAdminSpecialtyInput) =>
      adminApi.createSpecialty(input),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}

export function useUpdateAdminSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdateAdminSpecialtyInput;
    }) => adminApi.updateSpecialty(id, input),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}

export function useDeleteAdminSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteSpecialty(id),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}

export function useCreateAdminServiceType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAdminServiceTypeInput) =>
      adminApi.createServiceType(input),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}

export function useUpdateAdminServiceType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdateAdminServiceTypeInput;
    }) => adminApi.updateServiceType(id, input),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}

export function useDeleteAdminServiceType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteServiceType(id),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}

export function useSetAdminServiceTypeSpecialties() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      specialtyIds,
    }: {
      id: string;
      specialtyIds: string[];
    }) => adminApi.setServiceTypeSpecialties(id, specialtyIds),
    onSuccess: () => {
      void invalidateServiceCatalogViews(queryClient);
    },
    retry: false,
  });
}
