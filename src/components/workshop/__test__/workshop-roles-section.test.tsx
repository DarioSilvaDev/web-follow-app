/**
 * Tests de WorkshopRolesSection (Roles y permisos del taller).
 *
 * Cubre:
 * - Estados: carga (skeleton role="status"), vacío, error mapeado (sin texto
 *   crudo del backend) y reintento.
 * - Datos: nombre, badge "Sistema" solo para `isSystem` (sin slug técnico),
 *   prioridad y cantidad de permisos (singular/plural).
 * - Orden `priority desc` aunque la API responda desordenada.
 * - Fase 2: "Editar permisos" solo en roles del sistema Y con
 *   `workshop.roles.update`; flujo de guardado con banner de éxito,
 *   invalidación de la lista y refresh de sesión.
 * - Gate cerrado: no se dispara la query.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WorkshopRolesSection } from "@/components/workshop/workshop-roles-section";
import type { SessionUser } from "@/types/auth";
import type {
  WorkshopAssignablePermission,
  WorkshopRole,
} from "@/types/workshop";

const mockListRoles = vi.fn();
const mockUpdateWorkshopRole = vi.fn();
const mockListAssignablePermissions = vi.fn();
const mockRefreshSession = vi.fn();

let mockUser: SessionUser | null = null;

vi.mock("@/lib/api", () => ({
  workshopApi: {
    listRoles: (workshopId: string) => mockListRoles(workshopId),
    updateWorkshopRole: (
      workshopId: string,
      roleId: string,
      input: { permissionCodes: string[] },
    ) => mockUpdateWorkshopRole(workshopId, roleId, input),
    listAssignablePermissions: (workshopId: string) =>
      mockListAssignablePermissions(workshopId),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: mockUser, refreshSession: mockRefreshSession }),
}));

const ownerRole: WorkshopRole = {
  id: "role-owner",
  workshopId: "w1",
  code: "owner",
  name: "Owner",
  description: null,
  isSystem: true,
  priority: 100,
  createdAt: "2026-01-01T00:00:00.000Z",
  permissions: [
    { id: "rp1", permission: { code: "member.list" } },
    { id: "rp2", permission: { code: "workshop.roles.list" } },
  ],
};

const mechanicRole: WorkshopRole = {
  id: "role-mechanic",
  workshopId: "w1",
  code: "mechanic",
  name: "Mechanic",
  description: null,
  isSystem: false,
  priority: 50,
  createdAt: "2026-01-01T00:00:00.000Z",
  permissions: [{ id: "rp3", permission: { code: "care-episode.create" } }],
};

/** Rol del sistema NO owner: sin chips bloqueados, ideal para el flujo de guardado. */
const supervisorRole: WorkshopRole = {
  id: "role-supervisor",
  workshopId: "w1",
  code: "supervisor",
  name: "Supervisor",
  description: null,
  isSystem: true,
  priority: 80,
  createdAt: "2026-01-01T00:00:00.000Z",
  permissions: [{ id: "rp4", permission: { code: "member.list" } }],
};

const catalog: WorkshopAssignablePermission[] = [
  {
    id: "p1",
    module: "members",
    resource: "member",
    action: "list",
    code: "member.list",
    description: "Ver miembros",
  },
  {
    id: "p2",
    module: "care-episode",
    resource: "care-episode",
    action: "create",
    code: "care-episode.create",
    description: "Crear atención",
  },
];

function makeUser(permissions: string[]): SessionUser {
  return {
    id: "u1",
    email: "dueno@taller.com",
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
  };
}

function renderSection(isWorkshopAdmin = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkshopRolesSection
        workshopId="w1"
        isWorkshopAdmin={isWorkshopAdmin}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockUser = makeUser(["workshop.roles.list", "workshop.roles.update"]);
  mockRefreshSession.mockResolvedValue(null);
});

describe("WorkshopRolesSection", () => {
  it("muestra el skeleton accesible mientras carga", () => {
    mockListRoles.mockReturnValue(new Promise(() => {}));

    renderSection();

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Cargando roles…")).toBeInTheDocument();
  });

  it("muestra el estado vacío", async () => {
    mockListRoles.mockResolvedValue([]);

    renderSection();

    expect(
      await screen.findByText("Todavía no hay roles"),
    ).toBeInTheDocument();
  });

  it("lista los roles ordenados por prioridad desc, con badge Sistema y N permisos", async () => {
    // La API responde desordenado a propósito.
    mockListRoles.mockResolvedValue([mechanicRole, ownerRole]);

    renderSection();

    const rows = await screen.findAllByRole("listitem");
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual([
      "Rol: Owner",
      "Rol: Mechanic",
    ]);

    const ownerRow = screen.getByLabelText("Rol: Owner");
    // El slug técnico no se muestra: el nombre legible alcanza.
    expect(within(ownerRow).queryByText("owner")).not.toBeInTheDocument();
    expect(within(ownerRow).getByText("Sistema")).toBeInTheDocument();
    expect(within(ownerRow).getByText(/Prioridad: 100/)).toBeInTheDocument();
    expect(within(ownerRow).getByText(/2 permisos/)).toBeInTheDocument();

    const mechanicRow = screen.getByLabelText("Rol: Mechanic");
    expect(within(mechanicRow).queryByText("Sistema")).not.toBeInTheDocument();
    expect(within(mechanicRow).getByText(/Prioridad: 50/)).toBeInTheDocument();
    expect(within(mechanicRow).getByText(/1 permiso/)).toBeInTheDocument();
  });

  it("muestra un error mapeado y reintenta sin exponer el texto del backend", async () => {
    mockListRoles
      .mockRejectedValueOnce({
        status: 403,
        message: "Forbidden resource: workshop.roles.list",
      })
      .mockResolvedValueOnce([ownerRole]);

    renderSection();

    expect(
      await screen.findByText("No tenés permiso para ver los roles de este taller."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Forbidden resource/),
    ).not.toBeInTheDocument();

    await userEvent.setup().click(
      screen.getByRole("button", { name: /reintentar/i }),
    );
    expect(await screen.findByLabelText("Rol: Owner")).toBeInTheDocument();
  });

  it("muestra Editar permisos solo en roles del sistema y con workshop.roles.update", async () => {
    mockListRoles.mockResolvedValue([ownerRole, mechanicRole]);

    renderSection();

    expect(
      await screen.findByRole("button", { name: "Editar permisos de Owner" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Editar permisos de Mechanic/ }),
    ).not.toBeInTheDocument();
  });

  it("sin workshop.roles.update no muestra la acción aunque el rol sea del sistema", async () => {
    mockUser = makeUser(["workshop.roles.list"]);
    mockListRoles.mockResolvedValue([ownerRole]);

    renderSection();

    expect(await screen.findByLabelText("Rol: Owner")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Editar permisos/ }),
    ).not.toBeInTheDocument();
  });

  it("al guardar permisos muestra el banner de éxito y refresca la sesión", async () => {
    mockListRoles.mockResolvedValue([supervisorRole]);
    mockListAssignablePermissions.mockResolvedValue(catalog);
    mockUpdateWorkshopRole.mockResolvedValue(supervisorRole);
    const user = userEvent.setup();

    renderSection();

    await user.click(
      await screen.findByRole("button", {
        name: "Editar permisos de Supervisor",
      }),
    );
    // Catálogo lazy: se pide recién con el diálogo abierto.
    expect(mockListAssignablePermissions).toHaveBeenCalledWith("w1");
    // El catálogo arranca colapsado por módulo: se expande Atenciones.
    await user.click(await screen.findByRole("button", { name: /Atenciones/ }));
    await user.click(
      await screen.findByRole("checkbox", { name: /care-episode\.create/ }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar permisos" }));

    expect(
      await screen.findByText("Permisos actualizados para Supervisor."),
    ).toBeInTheDocument();
    expect(mockUpdateWorkshopRole).toHaveBeenCalledWith(
      "w1",
      "role-supervisor",
      { permissionCodes: ["care-episode.create", "member.list"] },
    );
    expect(mockRefreshSession).toHaveBeenCalled();
    // La lista de roles se invalida y se vuelve a pedir.
    expect(mockListRoles).toHaveBeenCalledTimes(2);
  });

  it("con el gate cerrado no dispara la query", () => {
    renderSection(false);

    expect(mockListRoles).not.toHaveBeenCalled();
  });
});
