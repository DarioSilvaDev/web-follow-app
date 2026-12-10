"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  CreateTenantRoleInput,
  TenantRole,
  UpdateTenantRoleInput,
} from "@/types/permission";

/**
 * Fábricas de hooks para el CRUD de roles de tenant (taller / concesionaria).
 *
 * Taller y concesionaria comparten el MISMO contrato de datos (TenantRole) y
 * la misma semántica de invalidación; solo cambian la API y la query key. Los
 * hooks concretos (`useWorkshopRoles`, `useDealershipRoles`, ...) son wrappers
 * finos que fijan esas dos piezas, para que las páginas no sepan de qué
 * entidad se trata.
 *
 * `keys` recibe el id ya normalizado (string) y devuelve el set de claves de
 * la entidad; el `scope` (admin/member) de taller queda encapsulado en el
 * wrapper que la provee.
 */

export interface TenantRoleKeySet {
  /** Prefijo raíz: invalida listado y detalle. */
  all: readonly unknown[];
  /** Listado de roles de la entidad. */
  list: () => readonly unknown[];
  /** Rol individual. */
  detail: (roleId: string) => readonly unknown[];
}

interface TenantRoleKeyConfig {
  keys: (tenantId: string) => TenantRoleKeySet;
}

export interface TenantRoleQueryConfig extends TenantRoleKeyConfig {
  list: (tenantId: string) => Promise<TenantRole[]>;
}

export interface TenantRoleMutationConfig extends TenantRoleKeyConfig {
  create: (tenantId: string, input: CreateTenantRoleInput) => Promise<TenantRole>;
  update: (
    tenantId: string,
    roleId: string,
    input: UpdateTenantRoleInput,
  ) => Promise<TenantRole>;
  remove: (tenantId: string, roleId: string) => Promise<void>;
}

/**
 * Query del listado de roles de una entidad tenant.
 * `enabled` depende del id: sin entidad no se consulta (y la clave usa "").
 */
export function useTenantRoles(
  tenantId: string | null | undefined,
  { keys, list }: TenantRoleQueryConfig,
) {
  const id = tenantId ?? "";
  return useQuery({
    queryKey: keys(id).list(),
    queryFn: () => list(id),
    enabled: Boolean(tenantId),
    retry: false,
  });
}

/** Alta de rol de tenant: invalida todo el namespace de la entidad. */
export function useCreateTenantRole(
  tenantId: string,
  { keys, create }: TenantRoleMutationConfig,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTenantRoleInput) => create(tenantId, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: keys(tenantId).all });
    },
    retry: false,
  });
}

/** Edición de rol de tenant: invalida listado y detalle del rol. */
export function useUpdateTenantRole(
  tenantId: string,
  { keys, update }: TenantRoleMutationConfig,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      roleId,
      input,
    }: {
      roleId: string;
      input: UpdateTenantRoleInput;
    }) => update(tenantId, roleId, input),
    onSuccess: (_data, { roleId }) => {
      const keySet = keys(tenantId);
      queryClient.invalidateQueries({ queryKey: keySet.all });
      queryClient.invalidateQueries({ queryKey: keySet.detail(roleId) });
    },
    retry: false,
  });
}

/** Baja de rol de tenant: invalida listado y detalle del rol. */
export function useDeleteTenantRole(
  tenantId: string,
  { keys, remove }: TenantRoleMutationConfig,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roleId: string) => remove(tenantId, roleId),
    onSuccess: (_, roleId) => {
      const keySet = keys(tenantId);
      queryClient.invalidateQueries({ queryKey: keySet.all });
      queryClient.invalidateQueries({ queryKey: keySet.detail(roleId) });
    },
    retry: false,
  });
}
