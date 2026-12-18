/**
 * Pruebas de hooks del catálogo de atención (admin).
 * Mockea @/lib/api para aislar la lógica de React Query: query keys,
 * `enabled` y la invalidación centralizada tras las mutaciones.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  useAdminServiceTypes,
  useAdminSpecialties,
} from "@/hooks/admin/useServiceCatalog";
import {
  useCreateAdminSpecialty,
  useDeleteAdminServiceType,
  useSetAdminServiceTypeSpecialties,
} from "@/hooks/admin/useServiceCatalogMutations";

const mockListSpecialties = vi.fn();
const mockListServiceTypes = vi.fn();
const mockCreateSpecialty = vi.fn();
const mockDeleteServiceType = vi.fn();
const mockSetServiceTypeSpecialties = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listSpecialties: (...args: unknown[]) => mockListSpecialties(...args),
    listServiceTypes: (...args: unknown[]) => mockListServiceTypes(...args),
    createSpecialty: (...args: unknown[]) => mockCreateSpecialty(...args),
    deleteServiceType: (...args: unknown[]) => mockDeleteServiceType(...args),
    setServiceTypeSpecialties: (...args: unknown[]) =>
      mockSetServiceTypeSpecialties(...args),
  },
}));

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

describe("queries del catálogo", () => {
  it("useAdminSpecialties consulta GET /admin/specialties con su key", async () => {
    mockListSpecialties.mockResolvedValue([
      { id: "s1", code: "mec", name: "Mecánica", description: null },
    ]);

    const { result, queryClient } = renderWithClient(() =>
      useAdminSpecialties(),
    );
    await waitFor(() => expect(result.current.data?.length).toBe(1));

    expect(mockListSpecialties).toHaveBeenCalledTimes(1);
    expect(
      queryClient.getQueryData(["service-catalog", "specialties"]),
    ).toEqual([
      { id: "s1", code: "mec", name: "Mecánica", description: null },
    ]);
  });

  it("useAdminSpecialties con enabled=false no consulta", () => {
    renderWithClient(() => useAdminSpecialties({ enabled: false }));
    expect(mockListSpecialties).not.toHaveBeenCalled();
  });

  it("useAdminServiceTypes consulta GET /admin/service-types", async () => {
    mockListServiceTypes.mockResolvedValue([]);

    const { result } = renderWithClient(() => useAdminServiceTypes());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockListServiceTypes).toHaveBeenCalledTimes(1);
  });

  it("no reintenta ante error (retry: false)", async () => {
    mockListServiceTypes.mockRejectedValue(new Error("boom"));

    const { result } = renderWithClient(() => useAdminServiceTypes());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockListServiceTypes).toHaveBeenCalledTimes(1);
  });
});

describe("mutations del catálogo", () => {
  it("useCreateAdminSpecialty llama al alta e invalida las vistas del catálogo", async () => {
    mockCreateSpecialty.mockResolvedValue({
      id: "s1",
      code: "mec",
      name: "Mecánica",
      description: null,
    });

    const { result, queryClient } = renderWithClient(() =>
      useCreateAdminSpecialty(),
    );
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    await act(async () => {
      result.current.mutate({ code: "mec", name: "Mecánica" });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockCreateSpecialty).toHaveBeenCalledWith({
      code: "mec",
      name: "Mecánica",
    });
    // Una sola invalidación raíz cubre especialidades y tipos de atención.
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["service-catalog"],
    });
    // Superficies derivadas del catálogo compartido.
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["specialty-catalog"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["care-episode-service-types"],
    });
  });

  it("useDeleteAdminServiceType llama a la baja", async () => {
    mockDeleteServiceType.mockResolvedValue(undefined);

    const { result } = renderWithClient(() => useDeleteAdminServiceType());

    await act(async () => {
      result.current.mutate("st1");
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockDeleteServiceType).toHaveBeenCalledWith("st1");
  });

  it("useSetAdminServiceTypeSpecialties envía el set completo", async () => {
    mockSetServiceTypeSpecialties.mockResolvedValue({
      id: "st1",
      code: "service",
      name: "Service",
      description: null,
      isActive: true,
      usageCount: 0,
      specialties: [],
    });

    const { result } = renderWithClient(() =>
      useSetAdminServiceTypeSpecialties(),
    );

    await act(async () => {
      result.current.mutate({ id: "st1", specialtyIds: ["s1", "s2"] });
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(mockSetServiceTypeSpecialties).toHaveBeenCalledWith("st1", [
      "s1",
      "s2",
    ]);
  });
});
