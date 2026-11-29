/**
 * Gate de sucursales activas: una sola regla para todos los consumidores.
 * Cubre que se usen SOLO `branches` (activas), que el permiso venga de
 * `canInWorkshop` y que la query comparta la key del detalle del taller.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { clearWorkshop, selectWorkshop } from "@/lib/active-context";
import { useWorkshopBranchReadiness } from "@/hooks/use-workshop-branch-readiness";
import type { SessionUser } from "@/types/auth";

const mockGetWorkshop = vi.fn();
let mockUser: SessionUser | null = null;

vi.mock("@/lib/api", () => ({
  workshopApi: {
    getWorkshop: (...args: unknown[]) => mockGetWorkshop(...args),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: mockUser }),
}));

function makeUser(permissions: string[]): SessionUser {
  return {
    id: "u1",
    email: "owner@taller.com",
    firstName: "Ana",
    lastName: "Pérez",
    alias: null,
    avatarUrl: null,
    language: "es",
    status: "active",
    isVehicleOwner: false,
    phone: null,
    roles: [],
    workshopMemberships: [
      {
        workshopId: "w1",
        workshop: { id: "w1", name: "Taller Centro" },
        role: {
          id: "role-owner",
          code: "owner",
          name: "Owner",
          permissions,
        },
      },
    ],
  } as unknown as SessionUser;
}

function branch(id: string) {
  return {
    id,
    workshopId: "w1",
    name: "Sede",
    phone: null,
    email: null,
    street: null,
    streetNumber: null,
    city: null,
    state: null,
    country: null,
    postalCode: null,
    isHeadquarters: true,
    isActive: true,
  };
}

function renderReadiness() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useWorkshopBranchReadiness(), { wrapper }), queryClient };
}

beforeEach(() => {
  vi.clearAllMocks();
  clearWorkshop();
  mockUser = makeUser([]);
});

describe("useWorkshopBranchReadiness", () => {
  it("sin contexto WORKSHOP no aplica gate y no consulta la API", () => {
    const { result } = renderReadiness();

    expect(result.current.status).toBe("personal");
    expect(result.current.activeBranchCount).toBe(0);
    expect(mockGetWorkshop).not.toHaveBeenCalled();
  });

  it("ready con 1 branch activa aunque branchCount incluya inactivas", async () => {
    selectWorkshop("w1");
    mockGetWorkshop.mockResolvedValue({
      id: "w1",
      name: "Taller Centro",
      branches: [branch("b1")],
      branchCount: 4,
    });

    const { result, queryClient } = renderReadiness();
    await waitFor(() => expect(result.current.status).toBe("ready"));

    expect(result.current.activeBranchCount).toBe(1);
    expect(queryClient.getQueryData(["workshop", "w1"])).toBeTruthy();
    expect(mockGetWorkshop).toHaveBeenCalledWith("w1");
  });

  it("0 activas con permiso → blocked-can-manage", async () => {
    selectWorkshop("w1");
    mockUser = makeUser(["workshop.branch.create"]);
    mockGetWorkshop.mockResolvedValue({ id: "w1", branches: [], branchCount: 2 });

    const { result } = renderReadiness();
    await waitFor(() =>
      expect(result.current.status).toBe("blocked-can-manage"),
    );

    expect(result.current).toMatchObject({
      activeBranchCount: 0,
      canManageBranches: true,
    });
  });

  it("0 activas sin permiso → blocked-read-only", async () => {
    selectWorkshop("w1");
    mockGetWorkshop.mockResolvedValue({ id: "w1", branches: [] });

    const { result } = renderReadiness();
    await waitFor(() =>
      expect(result.current.status).toBe("blocked-read-only"),
    );

    expect(result.current.canManageBranches).toBe(false);
  });

  it("error de API → error (sin afirmar que no hay sucursales)", async () => {
    selectWorkshop("w1");
    mockGetWorkshop.mockRejectedValue(new Error("boom"));

    const { result } = renderReadiness();
    await waitFor(() => expect(result.current.status).toBe("error"));
  });
});
