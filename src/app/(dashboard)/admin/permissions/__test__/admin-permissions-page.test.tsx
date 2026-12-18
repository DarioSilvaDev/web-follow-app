/**
 * Tests de /admin/permissions: el FAB "Nuevo permiso" es la única CTA y abre
 * el diálogo de alta (el trigger interno del diálogo queda oculto).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminPermissionsPage from "../page";

const mockListPermissions = vi.fn();
const mockPush = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listPermissions: (...args: unknown[]) => mockListPermissions(...args),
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

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
}));

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminPermissionsPage />
    </QueryClientProvider>,
  );
}

describe("AdminPermissionsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListPermissions.mockResolvedValue([]);
  });

  it("el FAB Nuevo permiso abre el diálogo de alta como única CTA", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mockListPermissions).toHaveBeenCalled();
    });

    // Sin el trigger interno ni el botón del listado: solo el FAB.
    expect(
      screen.queryByRole("button", { name: "Crear permiso" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Nuevo permiso" }));

    expect(
      await screen.findByRole("heading", { name: "Crear permiso" }),
    ).toBeInTheDocument();
  });

  it("filtra por módulo, limpia el filtro y busca por código", async () => {
    mockListPermissions.mockResolvedValue([
      {
        id: "p1",
        module: "admin",
        resource: "dashboard",
        action: "read",
        code: "admin.dashboard",
        description: "Consulta el panel.",
      },
      {
        id: "p2",
        module: "workshop",
        resource: "members",
        action: "list",
        code: "workshop.members.list",
        description: "Lista miembros.",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText("admin.dashboard")).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText("Módulo"), "workshop");
    expect(screen.getByText("workshop.members.list")).toBeInTheDocument();
    expect(screen.queryByText("admin.dashboard")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Limpiar filtro de módulo" }),
    );
    expect(screen.getByText("admin.dashboard")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Buscar"), "admin.dash");
    expect(screen.getByText("admin.dashboard")).toBeInTheDocument();
    expect(screen.queryByText("workshop.members.list")).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText("Buscar"));
    await user.type(screen.getByLabelText("Buscar"), "zzz");
    expect(screen.getByText("No hay permisos que coincidan")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(screen.getByText("workshop.members.list")).toBeInTheDocument();
  });

  it("abre la edición al tocar la fila y deja el borrado como ícono", async () => {
    mockListPermissions.mockResolvedValue([
      {
        id: "p1",
        module: "admin",
        resource: "dashboard",
        action: "read",
        code: "admin.dashboard",
        description: "Consulta el panel de administración.",
      },
    ]);
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText("admin.dashboard")).toBeInTheDocument();
    });

    const row = screen.getByText("admin.dashboard").closest("article");
    expect(row).not.toBeNull();
    const scoped = within(row as HTMLElement);

    // Sin botones de texto: el borrado es ícono y la edición vive en la fila.
    expect(scoped.queryByText("Editar")).not.toBeInTheDocument();
    expect(scoped.queryByText("Eliminar")).not.toBeInTheDocument();
    expect(
      scoped.getByRole("button", {
        name: "Eliminar permiso admin.dashboard",
      }),
    ).toBeInTheDocument();

    const [editButton] = scoped.getAllByRole("button");
    await user.click(editButton);

    expect(mockPush).toHaveBeenCalledWith("/admin/permissions/p1");
  });
});
