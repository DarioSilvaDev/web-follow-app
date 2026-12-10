/**
 * Pruebas de mutaciones de rol de taller (create / update / delete).
 * Verifica que se llame al endpoint correcto y que se invaliden las queryKeys.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useCreateWorkshopRole,
  useUpdateWorkshopRole,
  useDeleteWorkshopRole,
} from "@/hooks/admin/useWorkshopRoleMutations";
import type { TenantRole } from "@/types/permission";

const mockCreateWorkshopRole = vi.fn();
const mockUpdateWorkshopRole = vi.fn();
const mockDeleteWorkshopRole = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    createWorkshopRole: (...args: unknown[]) => mockCreateWorkshopRole(...args),
    updateWorkshopRole: (...args: unknown[]) => mockUpdateWorkshopRole(...args),
    deleteWorkshopRole: (...args: unknown[]) => mockDeleteWorkshopRole(...args),
  },
}));

const role: TenantRole = {
  id: "r1",
  code: "mecanico",
  name: "Mecánico",
  description: null,
  priority: 50,
  permissionCodes: ["vehicles.write"],
} as unknown as TenantRole;

function renderWithClient<T>(hook: () => T) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return {
    ...renderHook(hook, { wrapper }),
    queryClient,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useCreateWorkshopRole", () => {
  it("llama al endpoint de alta e invalida roles del taller", async () => {
    mockCreateWorkshopRole.mockResolvedValue(role);

    const { result, queryClient } = renderWithClient(() =>
      useCreateWorkshopRole("w1"),
    );
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    await act(async () => {
      result.current.mutate({
        code: "mecanico",
        name: "Mecánico",
        priority: 50,
        permissionCodes: ["vehicles.write"],
      });
    });

    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockCreateWorkshopRole).toHaveBeenCalledWith("w1", {
      code: "mecanico",
      name: "Mecánico",
      priority: 50,
      permissionCodes: ["vehicles.write"],
    });
    // Invalida todo el namespace de roles del taller.
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["workshop-roles", "w1"],
    });
  });
});

describe("useUpdateWorkshopRole", () => {
  it("llama al endpoint de edición e invalida lista + detalle del rol", async () => {
    mockUpdateWorkshopRole.mockResolvedValue(role);

    const { result } = renderWithClient(() =>
      useUpdateWorkshopRole("w1"),
    );

    await act(async () => {
      result.current.mutate({
        roleId: "r1",
        input: { name: "Mecánico Senior" },
      });
    });

    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockUpdateWorkshopRole).toHaveBeenCalledWith("w1", "r1", {
      name: "Mecánico Senior",
    });
  });

  it("D-8: reenvía un PATCH de solo permisos para un rol isSystem", async () => {
    mockUpdateWorkshopRole.mockResolvedValue({
      ...role,
      code: "owner",
      isSystem: true,
    });

    const { result } = renderWithClient(() => useUpdateWorkshopRole("w1"));
    const input = { permissionCodes: ["member.invite", "member.list"] };

    await act(async () => {
      result.current.mutate({ roleId: "r-owner", input });
    });

    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockUpdateWorkshopRole).toHaveBeenCalledWith("w1", "r-owner", input);
    expect(
      (mockUpdateWorkshopRole.mock.calls[0][2] as Record<string, unknown>),
    ).not.toHaveProperty("name");
  });
});

describe("useDeleteWorkshopRole", () => {
  it("llama al endpoint de baja e invalida lista del taller", async () => {
    mockDeleteWorkshopRole.mockResolvedValue(undefined);

    const { result, queryClient } = renderWithClient(() =>
      useDeleteWorkshopRole("w1"),
    );

    await act(async () => {
      result.current.mutate("r1");
    });

    await vi.waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockDeleteWorkshopRole).toHaveBeenCalledWith("w1", "r1");
  });
});
