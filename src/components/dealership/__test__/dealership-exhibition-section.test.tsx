/**
 * Milestone consignación — Tests de la sección de exhibición (D-105 / spec §8).
 *
 * Cubre:
 * - Lista los vehículos de GET /dealerships/:id/vehicles.
 * - La patente enlaza al detalle del vehículo (/vehicles/[id]) — acceso al
 *   historial desde la concesionaria.
 * - Acciones por vehículo: Vender (QR sale) y Devolver (QR return).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DealershipExhibitionSection } from "@/components/dealership/dealership-exhibition-section";

const mockListVehicles = vi.fn();

vi.mock("@/lib/api", () => ({
  dealershipApi: {
    listVehicles: (...args: unknown[]) => mockListVehicles(...args),
  },
}));

function pageOf<T>(data: T[], meta?: Partial<{ total: number; page: number; limit: number; totalPages: number }>) {
  return {
    data,
    meta: {
      total: data.length,
      page: 1,
      limit: 20,
      totalPages: data.length > 0 ? 1 : 0,
      ...meta,
    },
  };
}

// El panel QR solo se monta al accionar Vender/Devolver; fuera de alcance acá.
vi.mock("@/components/transfer/qr-transfer-panel", () => ({
  QrTransferPanel: () => null,
}));

function renderSection() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DealershipExhibitionSection dealershipId="d1" registerHref="/vehicles/new" />
    </QueryClientProvider>,
  );
}

const VEHICLE = {
  id: "v1",
  licensePlate: "BCD234",
  brand: "Renault",
  model: "Sandero",
  manufactureYear: 2022,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("DealershipExhibitionSection", () => {
  it("lista los vehículos en exhibición y enlaza la patente al detalle del vehículo", async () => {
    mockListVehicles.mockResolvedValue(pageOf([VEHICLE]));
    renderSection();

    const link = await screen.findByRole("link", { name: "BCD234" });
    expect(link).toHaveAttribute("href", "/vehicles/v1");
    expect(
      screen.getByText(/Renault Sandero/),
    ).toBeInTheDocument();

    expect(mockListVehicles).toHaveBeenCalledWith("d1", {
      page: 1,
      limit: 20,
    });
  });

  it("expone las acciones Vender y Devolver por vehículo", async () => {
    mockListVehicles.mockResolvedValue(pageOf([VEHICLE]));
    renderSection();

    expect(
      await screen.findByRole("button", { name: /vender/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /devolver/i }),
    ).toBeInTheDocument();
  });

  it("muestra empty state cuando no hay vehículos en exhibición", async () => {
    mockListVehicles.mockResolvedValue(pageOf([]));
    renderSection();

    expect(
      await screen.findByText(/no hay vehículos en exhibición todavía/i),
    ).toBeInTheDocument();
  });

  it("pagina con la meta del backend (page/limit en la query)", async () => {
    mockListVehicles
      .mockResolvedValueOnce(
        pageOf([VEHICLE], { total: 21, page: 1, totalPages: 2 }),
      )
      .mockResolvedValueOnce(
        pageOf([{ ...VEHICLE, id: "v2", licensePlate: "EFG456" }], {
          total: 21,
          page: 2,
          totalPages: 2,
        }),
      );
    renderSection();

    await screen.findByText("BCD234");
    await userEvent.click(screen.getByRole("button", { name: /siguiente/i }));

    await waitFor(() => {
      expect(mockListVehicles).toHaveBeenLastCalledWith("d1", {
        page: 2,
        limit: 20,
      });
    });
    expect(await screen.findByText("EFG456")).toBeInTheDocument();
  });
});
