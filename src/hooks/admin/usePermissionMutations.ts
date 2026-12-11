"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api";
import { permissionKeys } from "@/lib/query-keys";
import type { CreatePermissionInput, UpdatePermissionInput } from "@/types/permission";

export function useCreatePermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreatePermissionInput) =>
      adminApi.createPermission(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: permissionKeys.all });
    },
    retry: false,
  });
}

export function useUpdatePermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdatePermissionInput;
    }) => adminApi.updatePermission(id, input),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: permissionKeys.all });
      queryClient.invalidateQueries({ queryKey: permissionKeys.detail(id) });
    },
    retry: false,
  });
}

export function useDeletePermission() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminApi.deletePermission(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: permissionKeys.all });
      queryClient.invalidateQueries({ queryKey: permissionKeys.detail(id) });
    },
    retry: false,
  });
}
