/**
 * Tests de WorkshopSystemRolePermissionsDialog (Fase 2).
 *
 * Cubre:
 * - Identidad del rol como texto estático (sin inputs de código/nombre/prioridad).
 * - Filtro defensivo del módulo `admin` + callout explicativo.
 * - Owner: chips de recuperación bloqueados y no removibles.
 * - Submit: SOLO `{ permissionCodes }`, con el set completo.
 * - 409 de recuperación: copy mapeado y el diálogo NO se cierra.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WorkshopSystemRolePermissionsDialog } from "@/components/workshop/workshop-system-role-permissions-dialog";
import type {
  WorkshopAssignablePermission,
  WorkshopRole,
} from "@/types/workshop";

const mockListAssignablePermissions = vi.fn();
const mockUpdateWorkshopRole = vi.fn();
const mockRefreshSession = vi.fn();

vi.mock("@/lib/api", () => ({
  workshopApi: {
    listAssignablePermissions: (workshopId: string) =>
      mockListAssignablePermissions(workshopId),
    updateWorkshopRole: (
      workshopId: string,
      roleId: string,
      input: { permissionCodes: string[] },
    ) => mockUpdateWorkshopRole(workshopId, roleId, input),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ refreshSession: mockRefreshSession }),
}));

/** Espejo del set del backend (workshops.constants.ts). */
const OWNER_RECOVERY = [
  "member.role.update",
  "member.remove",
  "member.invite",
  "member.list",
  "workshop.roles.update",
  "workshop.roles.list",
] as const;

const ownerRole: WorkshopRole = {
  id: "role-owner",
  workshopId: "w1",
  code: "owner",
  name: "Owner",
  description: null,
  isSystem: true,
  priority: 100,
  createdAt: "2026-01-01T00:00:00.000Z",
  permissions: OWNER_RECOVERY.map((code, index) => ({
    id: `rp-${index}`,
    permission: { code },
  })),
};

const catalog: WorkshopAssignablePermission[] = [
  ...OWNER_RECOVERY.map((code, index) => ({
    id: `p-${index}`,
    module: code.split(".")[0],
    resource: "x",
    action: "y",
    code,
    description: `Permiso ${code}`,
  })),
  {
    id: "p-care",
    module: "care-episode",
    resource: "care-episode",
    action: "create",
    code: "care-episode.create",
    description: "Crear atención",
  },
  {
    id: "p-admin",
    module: "admin",
    resource: "users",
    action: "list",
    code: "admin.users.list",
    description: "Listar usuarios de plataforma",
  },
  {
    id: "p-dealership",
    module: "dealership",
    resource: "vehicle",
    action: "sell",
    code: "dealership.vehicle.sell",
    description: "Vender vehículo consignado",
  },
];

interface RenderOptions {
  role?: WorkshopRole;
  onOpenChange?: (open: boolean) => void;
  onSaved?: (roleName: string) => void;
}

function renderDialog({
  role = ownerRole,
  onOpenChange = vi.fn(),
  onSaved = vi.fn(),
}: RenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <WorkshopSystemRolePermissionsDialog
        open
        onOpenChange={onOpenChange}
        workshopId="w1"
        role={role}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  return { onOpenChange, onSaved };
}

beforeEach(() => {
  vi.resetAllMocks();
  mockListAssignablePermissions.mockResolvedValue(catalog);
  mockRefreshSession.mockResolvedValue(null);
});

describe("WorkshopSystemRolePermissionsDialog", () => {
  it("muestra la identidad como texto estático, sin inputs de edición", async () => {
    renderDialog();

    expect(await screen.findByText("Rol del sistema")).toBeInTheDocument();
    expect(screen.getByText("owner")).toBeInTheDocument();
    expect(screen.getByText("Owner")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Estos datos son fijos: identifican al rol. Solo podés cambiar sus permisos.",
      ),
    ).toBeInTheDocument();

    // No hay campos editables de identidad: el único input es la búsqueda.
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("searchbox", { name: "Buscar permisos" }),
    ).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Owner")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("owner")).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue("100")).not.toBeInTheDocument();
  });

  it("filtra defensivamente los módulos admin y dealership y avisa que no son asignables", async () => {
    renderDialog();

    expect(
      await screen.findByText(
        "Los permisos de plataforma y de concesionaria no se pueden asignar a roles del taller.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("admin.users.list")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Módulo admin" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("dealership.vehicle.sell"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Módulo dealership" }),
    ).not.toBeInTheDocument();
  });

  it("en el owner los permisos de recuperación están bloqueados y no son removibles", async () => {
    renderDialog();

    const recoveryList = await screen.findByRole("list", {
      name: "Permisos de recuperación bloqueados",
    });
    expect(within(recoveryList).getAllByRole("listitem")).toHaveLength(
      OWNER_RECOVERY.length,
    );
    for (const code of OWNER_RECOVERY) {
      expect(within(recoveryList).getByText(code)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: `Quitar permiso ${code}` }),
      ).not.toBeInTheDocument();
      expect(
        await screen.findByRole("checkbox", {
          name: new RegExp(code.replace(/\./g, "\\.")),
        }),
      ).toBeDisabled();
    }
  });

  it("al guardar envía SOLO permissionCodes con la selección completa", async () => {
    mockUpdateWorkshopRole.mockResolvedValue(ownerRole);
    const user = userEvent.setup();
    const { onOpenChange, onSaved } = renderDialog();

    await user.click(
      await screen.findByRole("checkbox", { name: /care-episode\.create/ }),
    );
    // El chip nuevo sí es removible (no es de recuperación).
    expect(
      screen.getByRole("button", {
        name: "Quitar permiso care-episode.create",
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Guardar permisos" }));

    const expectedCodes = [
      "care-episode.create",
      "member.invite",
      "member.list",
      "member.remove",
      "member.role.update",
      "workshop.roles.list",
      "workshop.roles.update",
    ];
    expect(mockUpdateWorkshopRole).toHaveBeenCalledTimes(1);
    expect(mockUpdateWorkshopRole).toHaveBeenCalledWith(
      "w1",
      "role-owner",
      { permissionCodes: expectedCodes },
    );
    const payload = mockUpdateWorkshopRole.mock.calls[0][2] as Record<
      string,
      unknown
    >;
    expect(Object.keys(payload)).toEqual(["permissionCodes"]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).toHaveBeenCalledWith("Owner");
  });

  it("un 409 de recuperación muestra el copy mapeado y NO cierra el diálogo", async () => {
    mockUpdateWorkshopRole.mockRejectedValue({
      status: 409,
      message: "Cannot remove owner recovery permissions: member.list",
    });
    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    await user.click(
      await screen.findByRole("checkbox", { name: /care-episode\.create/ }),
    );
    await user.click(screen.getByRole("button", { name: "Guardar permisos" }));

    expect(
      await screen.findByText(
        "No podés quitar los permisos de recuperación del Dueño: sin ellos nadie podría volver a administrar el taller.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Cannot remove owner recovery permissions/),
    ).not.toBeInTheDocument();
    // Sigue abierto: no se pidió cerrar y el formulario sigue montado.
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(
      screen.getByRole("button", { name: "Guardar permisos" }),
    ).toBeInTheDocument();
  });
});
