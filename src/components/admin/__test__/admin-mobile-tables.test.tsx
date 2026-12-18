/**
 * Regresión mobile de las tablas del admin: sin scroll horizontal.
 *
 * En mobile (< sm) las columnas secundarias se ocultan (`hidden
 * sm:table-cell`) y su información se apila dentro de la celda principal.
 * Estos tests verifican:
 * - Que no haya contenedores con `overflow-x-auto` montados.
 * - Que las columnas secundarias queden ocultas en mobile.
 * - Que la información apilada y las acciones (con aria-label) sigan
 *   presentes.
 *
 * Convención del repo: mocks al borde (@/lib/api, @/hooks/use-auth,
 * next/link) y QueryClientProvider real.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { UserWorkshopsSection } from "@/components/admin/user-workshops-section";
import { UserDealershipsSection } from "@/components/admin/user-dealerships-section";
import { InactiveMembershipsTable } from "@/components/admin/inactive-memberships-table";
import { EntityMembersAdminSection } from "@/components/admin/entity-members-admin-section";

const mockListWorkshopMembers = vi.fn();
const mockListDealershipMembers = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listWorkshopMembers: (...args: unknown[]) =>
      mockListWorkshopMembers(...args),
    listDealershipMembers: (...args: unknown[]) =>
      mockListDealershipMembers(...args),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: {
      id: "root-1",
      roles: [{ type: "super_admin", permissions: ["*"] }],
    },
    status: "authenticated",
  }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

const JOINED_AT = "2026-01-10T00:00:00.000Z";
const LEFT_AT = "2026-06-15T00:00:00.000Z";

const WORKSHOP_MEMBERSHIP = {
  id: "m1",
  workshopId: "w1",
  workshopName: "Taller Central",
  workshopStatus: "active",
  roleId: "r1",
  roleCode: "owner",
  roleName: "Dueño",
  defaultBranchId: "b1",
  defaultBranchName: "Sucursal Norte",
  status: "active",
  joinedAt: JOINED_AT,
};

const DEALERSHIP_MEMBERSHIP = {
  id: "m2",
  dealershipId: "d1",
  dealershipName: "Concesionaria Sur",
  dealershipStatus: "active",
  dealershipIsActive: true,
  roleId: "r2",
  roleCode: "vendedor",
  roleName: "Vendedor",
  status: "active",
  joinedAt: JOINED_AT,
};

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    ...render(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    ),
    queryClient,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("UserWorkshopsSection (mobile)", () => {
  it("no monta overflow-x-auto, oculta columnas secundarias y conserva acciones accesibles", async () => {
    mockListWorkshopMembers.mockResolvedValue([
      {
        id: "m1",
        userId: "u1",
        userName: "Ada Lovelace",
        userEmail: "ada@autentia.app",
        roleId: "r1",
        roleCode: "owner",
        roleName: "Dueño",
        status: "active",
        joinedAt: JOINED_AT,
      },
    ]);

    const { container } = renderWithClient(
      <UserWorkshopsSection
        memberships={[WORKSHOP_MEMBERSHIP]}
        userId="u1"
        userEmail="ada@autentia.app"
        displayName="Ada Lovelace"
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("Taller Central")).toBeInTheDocument();
    });

    expect(container.querySelector(".overflow-x-auto")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Sucursal" })).toHaveClass(
      "hidden",
    );
    expect(screen.getByRole("columnheader", { name: "Desde" })).toHaveClass(
      "hidden",
    );
    // Info secundaria apilada en mobile.
    expect(screen.getAllByText(/Sucursal Norte/).length).toBeGreaterThan(0);
    // Acciones accesibles por aria-label.
    expect(
      screen.getByRole("button", { name: "Cambiar rol de Ada Lovelace" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Quitar a Ada Lovelace" }),
    ).toBeInTheDocument();
  });
});

describe("UserDealershipsSection (mobile)", () => {
  it("no monta overflow-x-auto y apila rol/fecha en mobile", () => {
    const { container } = renderWithClient(
      <UserDealershipsSection
        memberships={[DEALERSHIP_MEMBERSHIP]}
        userId="u1"
        userEmail="ada@autentia.app"
        displayName="Ada Lovelace"
      />,
    );

    expect(screen.getByText("Concesionaria Sur")).toBeInTheDocument();
    expect(container.querySelector(".overflow-x-auto")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Rol" })).toHaveClass(
      "hidden",
    );
    expect(screen.getByRole("columnheader", { name: "Desde" })).toHaveClass(
      "hidden",
    );
    expect(
      screen.getByRole("button", { name: "Cambiar rol de Ada Lovelace" }),
    ).toBeInTheDocument();
  });
});

describe("InactiveMembershipsTable (mobile)", () => {
  it("no monta overflow-x-auto y muestra las fechas apiladas", () => {
    const { container } = renderWithClient(
      <InactiveMembershipsTable
        entityType="workshop"
        memberships={[
          {
            ...WORKSHOP_MEMBERSHIP,
            status: "inactive",
            leftAt: LEFT_AT,
          },
        ]}
      />,
    );

    expect(container.querySelector(".overflow-x-auto")).toBeNull();
    expect(screen.getByText(/^Desde .+ · Baja .+/)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Baja" })).toHaveClass(
      "hidden",
    );
  });
});

describe("EntityMembersAdminSection (fallback de solo lectura, mobile)", () => {
  it("no monta overflow-x-auto y apila el email sin columna propia", () => {
    const { container } = renderWithClient(
      <EntityMembersAdminSection
        entityType="workshop"
        entityId="w1"
        entityName="Taller Central"
        canManage={false}
        fallbackMembers={[
          {
            id: "m1",
            userName: "Ada Lovelace",
            userEmail: "ada@autentia.app",
            roleName: "Dueño",
            status: "active",
            joinedAt: JOINED_AT,
          },
        ]}
      />,
    );

    expect(container.querySelector(".overflow-x-auto")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Email" })).toHaveClass(
      "hidden",
    );
    expect(screen.getByRole("columnheader", { name: "Desde" })).toHaveClass(
      "hidden",
    );
    // El email sigue visible en mobile, apilado bajo el nombre.
    expect(screen.getAllByText("ada@autentia.app").length).toBeGreaterThan(0);
  });
});
