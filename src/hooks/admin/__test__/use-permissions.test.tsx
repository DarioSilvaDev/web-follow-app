/**
 * Pruebas del hook usePermissions (CRUD de permisos de plataforma).
 * Mockea @/lib/api para aislar la lógica de React Query (keys, enabled, retry).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { usePermissions } from "@/hooks/admin/usePermissions";
import type { Permission } from "@/types/permission";

const mockListPermissions = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listPermissions: (...args: unknown[]) => mockListPermissions(...args),
  },
}));

function permission(id: string): Permission {
  return {
    id,
    module: "admin",
    resource: "permisos",
    action: "list",
    code: "admin.permisos.list",
    description: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  } as unknown as Permission;
}

function renderPermissionsHook(module?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    ...renderHook(() => usePermissions({ module }), { wrapper }),
    queryClient,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("usePermissions", () => {
  it("consulta todos los permisos sin filtro de módulo", async () => {
    mockListPermissions.mockResolvedValue([permission("p1")]);

    const { result, queryClient } = renderPermissionsHook();
    await waitFor(() => expect(result.current.data?.length).toBe(1));

    expect(mockListPermissions).toHaveBeenCalledWith({ module: undefined });
    expect(queryClient.getQueryData(["permissions", "list", ""])).toEqual([
      permission("p1"),
    ]);
  });

  it("consulta permisos filtrados por módulo", async () => {
    mockListPermissions.mockResolvedValue([permission("p2")]);

    const { result, queryClient } = renderPermissionsHook("vehicles");
    await waitFor(() => expect(result.current.data?.length).toBe(1));

    expect(mockListPermissions).toHaveBeenCalledWith({ module: "vehicles" });
    expect(queryClient.getQueryData(["permissions", "list", "vehicles"])).toEqual([
      permission("p2"),
    ]);
  });

  it("error de API se propaga a isError", async () => {
    mockListPermissions.mockRejectedValue(new Error("boom"));

    const { result } = renderPermissionsHook();
    await waitFor(() => expect(result.current.isError).toBe(true));
  });

  it("no reintenta ante error (retry: false)", async () => {
    mockListPermissions.mockRejectedValue(new Error("boom"));

    const { result } = renderPermissionsHook();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockListPermissions).toHaveBeenCalledTimes(1);
  });
});
