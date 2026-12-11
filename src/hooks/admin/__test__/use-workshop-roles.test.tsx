/**
 * Pruebas del hook useWorkshopRoles (roles de taller).
 * Mockea @/lib/api para aislar la lógica de React Query (enabled por workshopId).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useWorkshopRoles } from "@/hooks/admin/useWorkshopRoles";
import type { TenantRole } from "@/types/permission";

const mockListWorkshopRoles = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listWorkshopRoles: (...args: unknown[]) => mockListWorkshopRoles(...args),
  },
}));

function role(id: string): TenantRole {
  return {
    id,
    code: "mecanico",
    name: "Mecánico",
    description: null,
    priority: 50,
    permissionCodes: ["vehicles.write"],
    isSystem: false,
  } as unknown as TenantRole;
}

function renderWorkshopRolesHook(workshopId: string | null | undefined) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    ...renderHook(() => useWorkshopRoles(workshopId), { wrapper }),
    queryClient,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useWorkshopRoles", () => {
  it("no consulta cuando no hay workshopId (enabled: false)", () => {
    const { result, queryClient } = renderWorkshopRolesHook(null);

    expect(result.current.data).toBeUndefined();
    expect(mockListWorkshopRoles).not.toHaveBeenCalled();
    expect(
      queryClient.getQueryCache().find({ queryKey: ["workshop-roles", "", "admin", "list"] }),
    ).toBeTruthy();
  });

  it("consulta roles del taller cuando hay workshopId", async () => {
    mockListWorkshopRoles.mockResolvedValue([role("r1")]);

    const { result, queryClient } = renderWorkshopRolesHook("w1");
    await waitFor(() => expect(result.current.data?.length).toBe(1));

    expect(mockListWorkshopRoles).toHaveBeenCalledWith("w1");
    expect(queryClient.getQueryData(["workshop-roles", "w1", "admin", "list"])).toEqual([
      role("r1"),
    ]);
  });

  it("error de API se propaga a isError", async () => {
    mockListWorkshopRoles.mockRejectedValue(new Error("boom"));

    const { result } = renderWorkshopRolesHook("w1");
    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
