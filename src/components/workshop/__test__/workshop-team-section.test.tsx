/**
 * Tests de WorkshopTeamSection (Equipo del taller: miembros + invitaciones).
 *
 * Cubre:
 * - Estados de las DOS listas: carga (skeleton role="status"), vacío
 *   (EmptyState con copy rioplatense), error (Callout role="alert" con copy
 *   mapeado, NUNCA el mensaje crudo del backend) y reintento.
 * - Datos: nombre/email/rol/estado de miembros; email/rol/vencimiento/estado
 *   de invitaciones.
 * - Invitaciones: el token NUNCA se renderiza (el contrato de listado no lo
 *   incluye; se inyecta uno en el fixture para probar la regresión).
 * - Gate cerrado: no se disparan las queries.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WorkshopTeamSection } from "@/components/workshop/workshop-team-section";
import type { SessionUser } from "@/types/auth";
import type { WorkshopInvitation, WorkshopMember, WorkshopRole } from "@/types/workshop";

const mockListMembers = vi.fn();
const mockListInvitations = vi.fn();
const mockListRoles = vi.fn();

vi.mock("@/lib/api", () => ({
  workshopApi: {
    listMembers: (workshopId: string) => mockListMembers(workshopId),
    listInvitations: (workshopId: string) => mockListInvitations(workshopId),
    listRoles: (workshopId: string) => mockListRoles(workshopId),
  },
}));

let mockUser: SessionUser | null = null;

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: mockUser }),
}));

function makeMemberUser(): SessionUser {
  return {
    id: "u2",
    email: "meca@taller.com",
    firstName: "Mica",
    lastName: "Gómez",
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
          id: "role-mechanic",
          code: "mechanic",
          name: "Mechanic",
          permissions: [],
        },
      },
    ],
  };
}

function makeOwnerUser(): SessionUser {
  return {
    ...makeMemberUser(),
    id: "u1",
    email: "ana@taller.com",
    firstName: "Ana",
    lastName: "Pérez",
    workshopMemberships: [
      {
        workshopId: "w1",
        workshop: { id: "w1", name: "Taller Centro" },
        role: {
          id: "role-owner",
          code: "owner",
          name: "Owner",
          permissions: ["member.remove", "member.role.update", "member.invite"],
        },
      },
    ],
  };
}

function roleFixture(overrides: Partial<WorkshopRole>): WorkshopRole {
  return {
    id: "role-owner",
    workshopId: "w1",
    code: "owner",
    name: "Owner",
    description: null,
    isSystem: true,
    priority: 100,
    createdAt: "2026-01-01T00:00:00.000Z",
    permissions: [],
    ...overrides,
  };
}

const ownerRoleFixture = roleFixture({});
const mechanicRoleFixture = roleFixture({
  id: "role-mechanic",
  code: "mechanic",
  name: "Mechanic",
  priority: 50,
});

const memberFixture: WorkshopMember = {
  id: "m1",
  userId: "u1",
  workshopId: "w1",
  roleId: "role-owner",
  defaultBranchId: null,
  status: "active",
  joinedAt: "2026-01-01T00:00:00.000Z",
  leftAt: null,
  user: {
    id: "u1",
    firstName: "Ana",
    lastName: "Pérez",
    email: "ana@taller.com",
  },
  role: { id: "role-owner", code: "owner", name: "Owner" },
};

const invitationFixture: WorkshopInvitation = {
  id: "i1",
  workshopId: "w1",
  roleId: "role-owner",
  invitedById: "u1",
  email: "nuevo@taller.com",
  expiresAt: "2026-12-31T00:00:00.000Z",
  status: "pending",
  acceptedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  role: { id: "role-owner", code: "owner", name: "Owner" },
};

function renderSection(isWorkshopAdmin = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkshopTeamSection
        workshopId="w1"
        isWorkshopAdmin={isWorkshopAdmin}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockUser = makeMemberUser();
  mockListMembers.mockResolvedValue([]);
  mockListInvitations.mockResolvedValue([]);
  mockListRoles.mockResolvedValue([ownerRoleFixture, mechanicRoleFixture]);
});

describe("WorkshopTeamSection", () => {
  it("muestra skeletons accesibles mientras cargan ambas listas", () => {
    mockListMembers.mockReturnValue(new Promise(() => {}));
    mockListInvitations.mockReturnValue(new Promise(() => {}));

    renderSection();

    const statuses = screen.getAllByRole("status");
    expect(statuses).toHaveLength(2);
    expect(screen.getByText("Cargando miembros…")).toBeInTheDocument();
    expect(screen.getByText("Cargando invitaciones…")).toBeInTheDocument();
  });

  it("muestra los estados vacíos con copy rioplatense", async () => {
    mockListMembers.mockResolvedValue([]);
    mockListInvitations.mockResolvedValue([]);

    renderSection();

    expect(
      await screen.findByText("Todavía no hay miembros"),
    ).toBeInTheDocument();
    expect(await screen.findByText("No hay invitaciones")).toBeInTheDocument();
  });

  it("lista miembros e invitaciones con contadores", async () => {
    mockListMembers.mockResolvedValue([memberFixture]);
    mockListInvitations.mockResolvedValue([invitationFixture]);

    renderSection();

    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
    expect(screen.getByText("ana@taller.com")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(await screen.findByText("nuevo@taller.com")).toBeInTheDocument();
    expect(screen.getByLabelText("1 miembros")).toBeInTheDocument();
    expect(screen.getByLabelText("1 invitaciones")).toBeInTheDocument();
  });

  it("nunca renderiza el token de una invitación", async () => {
    // El DTO de listado no incluye token: si un cambio futuro lo filtrara,
    // este test falla antes de exponerlo en pantalla.
    const withToken = {
      ...invitationFixture,
      token: "tok-secreto-123",
      invitedBy: { id: "u1", email: "owner@taller.com" },
    } as unknown as WorkshopInvitation;
    mockListMembers.mockResolvedValue([]);
    mockListInvitations.mockResolvedValue([withToken]);

    renderSection();

    expect(await screen.findByText("nuevo@taller.com")).toBeInTheDocument();
    expect(screen.queryByText(/tok-secreto-123/)).not.toBeInTheDocument();
    expect(screen.queryByText(/owner@taller\.com/)).not.toBeInTheDocument();
  });

  it("muestra un error mapeado y permite reintentar sin exponer el texto del backend", async () => {
    mockListMembers
      .mockRejectedValueOnce({
        status: 500,
        message: "PrismaClientKnownRequestError en members.handler",
      })
      .mockResolvedValueOnce([memberFixture]);
    mockListInvitations.mockResolvedValue([]);

    renderSection();

    expect(
      await screen.findByText("Error interno del servidor. Intentá más tarde."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/PrismaClientKnownRequestError/),
    ).not.toBeInTheDocument();

    await userEvent.setup().click(
      screen.getByRole("button", { name: /reintentar/i }),
    );
    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
  });

  it("mapea el 403 sin afirmar si es membresía o permiso", async () => {
    mockListMembers.mockRejectedValue({ status: 403 });
    mockListInvitations.mockRejectedValue({ status: 403 });

    renderSection();

    expect(
      await screen.findByText(
        "No tenés permiso para ver el equipo de este taller.",
      ),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        "No tenés permiso para ver las invitaciones de este taller.",
      ),
    ).toBeInTheDocument();
  });

  it("oculta quitar para el único owner activo y lo muestra para el resto", async () => {
    mockUser = makeOwnerUser();
    const mechanicMember: WorkshopMember = {
      ...memberFixture,
      id: "m2",
      userId: "u2",
      roleId: "role-mechanic",
      user: { id: "u2", firstName: "Luis", lastName: "Paz", email: "luis@taller.com" },
      role: { id: "role-mechanic", code: "mechanic", name: "Mechanic" },
    };
    mockListMembers.mockResolvedValue([memberFixture, mechanicMember]);
    mockListInvitations.mockResolvedValue([]);

    renderSection();

    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
    expect(await screen.findByText("Luis Paz")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar a Ana Pérez" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar a Luis Paz" })).toBeInTheDocument();
  });

  it("muestra quitar para cada owner cuando hay dos owners activos", async () => {
    mockUser = makeOwnerUser();
    const secondOwner: WorkshopMember = {
      ...memberFixture,
      id: "m2",
      userId: "u2",
      user: { id: "u2", firstName: "Luis", lastName: "Paz", email: "luis@taller.com" },
    };
    mockListMembers.mockResolvedValue([memberFixture, secondOwner]);
    mockListInvitations.mockResolvedValue([]);

    renderSection();

    expect(await screen.findByText("Ana Pérez")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar a Ana Pérez" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar a Luis Paz" })).toBeInTheDocument();
  });

  it("sin gate no dispara ninguna query y muestra el estado informativo + membresía", () => {
    renderSection(false);

    expect(mockListMembers).not.toHaveBeenCalled();
    expect(mockListInvitations).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Solo los administradores del taller pueden ver el equipo.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Si necesitás ver o invitar a alguien, pedile al dueño del taller que lo haga.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Tu membresía")).toBeInTheDocument();
    expect(screen.getByText("Taller Centro")).toBeInTheDocument();
    expect(screen.getByText("Rol: Mechanic (mechanic)")).toBeInTheDocument();
    expect(screen.getByText("Activa")).toBeInTheDocument();
  });
});
