/**
 * Panel admin de roles de taller — D-8.
 *
 * Verifica que los roles isSystem sean EDITABLES (solo permisos), que Eliminar
 * quede deshabilitado y que el gate siga siendo por permiso (`can`), no por
 * `role.code`.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import AdminWorkshopRolesPage from "../page";

interface TestRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priority: number;
  permissionCodes: string[];
  isSystem?: boolean;
}

const state = vi.hoisted(() => ({
  roles: [] as TestRole[],
  user: null as unknown,
}));

interface TestUser {
  id: string;
  roles: Array<{ type: string; permissions: string[] }>;
}

const superAdmin: TestUser = {
  id: "root-1",
  roles: [{ type: "super_admin", permissions: ["*"] }],
};

const readOnlyAdmin: TestUser = {
  id: "admin-1",
  roles: [{ type: "admin", permissions: ["admin.workshops.roles"] }],
};

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "w1" }),
  useRouter: () => ({ replace: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.ComponentProps<"a">) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: state.user, status: "authenticated" }),
}));

vi.mock("@/hooks/admin", () => ({
  useWorkshopRoles: () => ({
    data: state.roles,
    isLoading: false,
    isError: false,
  }),
  usePermissions: () => ({ data: [], isLoading: false }),
  useCreateWorkshopRole: () => ({
    mutate: vi.fn(),
    isSuccess: false,
    isError: false,
    error: null,
  }),
  useUpdateWorkshopRole: () => ({
    mutate: vi.fn(),
    isSuccess: false,
    isError: false,
    error: null,
  }),
  useDeleteWorkshopRole: () => ({
    mutate: vi.fn(),
    isPending: false,
    isSuccess: false,
    isError: false,
    error: null,
  }),
}));

vi.mock("@/components/admin", () => ({
  EntityRoleHeader: () => <div data-testid="entity-header" />,
  RoleFormDialog: () => null,
  ConfirmDialog: () => null,
}));

const systemRole: TestRole = {
  id: "r-owner",
  code: "owner",
  name: "Dueño",
  description: null,
  priority: 100,
  permissionCodes: ["member.invite", "member.list"],
  isSystem: true,
};

const customRole: TestRole = {
  id: "r-custom",
  code: "supervisor",
  name: "Supervisor",
  description: null,
  priority: 50,
  permissionCodes: ["vehicles.read"],
};

function renderPage() {
  return render(<AdminWorkshopRolesPage />);
}

function rowFor(name: string) {
  const row = screen.getByText(name).closest("li");
  if (!row) throw new Error(`No se encontró la fila de ${name}`);
  return within(row);
}

beforeEach(() => {
  state.roles = [systemRole, customRole];
  state.user = superAdmin;
});

describe("AdminWorkshopRolesPage — roles isSystem (D-8)", () => {
  it("permite Editar el rol isSystem y vincula la ruta de edición", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Dueño")).toBeInTheDocument());

    const row = rowFor("Dueño");
    const edit = row.getByRole("link", { name: "Editar" });
    expect(edit).toHaveAttribute(
      "href",
      "/admin/workshops/w1/roles/r-owner",
    );
  });

  it("mantiene Eliminar deshabilitado para isSystem; habilitado para custom", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Dueño")).toBeInTheDocument());

    expect(
      rowFor("Dueño").getByRole("button", { name: "Eliminar rol Dueño" }),
    ).toBeDisabled();
    expect(
      rowFor("Supervisor").getByRole("button", {
        name: "Eliminar rol Supervisor",
      }),
    ).toBeEnabled();
  });

  it("reemplaza el copy obsoleto de solo lectura", async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText("Sistema")).toBeInTheDocument());

    expect(screen.queryByText(/solo lectura/)).not.toBeInTheDocument();
    expect(screen.getByText("Sistema")).toHaveAttribute(
      "title",
      "Rol del sistema: podés cambiar sus permisos. Su identidad no se puede modificar.",
    );
  });

  it("respeta el gate por permiso: sin manage no hay acciones de edición", async () => {
    state.user = readOnlyAdmin;
    renderPage();
    await waitFor(() => expect(screen.getByText("Dueño")).toBeInTheDocument());

    expect(screen.queryByRole("link", { name: "Editar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Eliminar rol/ })).not.toBeInTheDocument();
  });
});
