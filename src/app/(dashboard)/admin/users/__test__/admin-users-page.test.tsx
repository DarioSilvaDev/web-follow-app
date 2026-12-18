/**
 * Tests for /admin/users (listado de usuarios de plataforma).
 *
 * Critical behaviors:
 * - Header sticky con búsqueda compartida por NOMBRE o EMAIL (q server-side,
 *   mínimo 2 caracteres, debounce mockeado a identidad).
 * - Pills de Estado/Rol/Vínculo: Bottom Sheet → query param server-side.
 * - Mobile: filas compactas con nombre + email, estado, roles resumidos,
 *   contadores y link al detalle.
 * - Desktop: la tabla densa se conserva.
 * - FAB "Invitar usuario" como única CTA.
 *
 * Ambas vistas conviven en el DOM (se alternan por CSS), por eso las queries
 * se acotan con `within`.
 *
 * Convención del repo (mock al borde: @/lib/api, @/hooks/*, next/link).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminUsersPage from "../page";

// ─── Mocks (antes de los imports dinámicos) ──────────────────────────────────

const mockListUsers = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listUsers: (...args: unknown[]) => mockListUsers(...args),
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

// Debounce inmediato (los tests de búsqueda con timers viven en otros suites).
vi.mock("@/hooks/use-debounce", () => ({
  useDebounce: <T,>(value: T) => value,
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

// ─── Helpers ─────────────────────────────────────────────────────────────────

const meta = { total: 2, page: 1, limit: 10, totalPages: 1 };

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: "u-1",
    email: "ada@autentia.app",
    firstName: "Ada",
    lastName: "Lovelace",
    status: "active",
    createdAt: "2026-01-10T00:00:00.000Z",
    roles: [{ id: "r-1", type: "admin", name: "Administrador" }],
    workshopCount: 2,
    dealershipCount: 0,
    vehicleCount: 1,
    ...overrides,
  };
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminUsersPage />
    </QueryClientProvider>,
  );
}

/** Lista de filas mobile (la tabla desktop también está en el DOM). */
function rowList() {
  return screen.getByRole("list", { name: "Usuarios de la plataforma" });
}

describe("AdminUsersPage", () => {
  beforeEach(() => {
    mockListUsers.mockReset();
    mockListUsers.mockResolvedValue({
      data: [
        makeUser(),
        makeUser({
          id: "u-2",
          email: "grace@autentia.app",
          firstName: "Grace",
          lastName: "Hopper",
          status: "pending",
          roles: [
            { id: "r-1", type: "admin", name: "Administrador" },
            { id: "r-2", type: "support", name: "Soporte" },
            { id: "r-3", type: "user", name: "Usuario" },
          ],
          workshopCount: 0,
          dealershipCount: 3,
          vehicleCount: 0,
        }),
      ],
      meta: { ...meta },
    });
  });

  it("renderiza filas compactas mobile con email, estado, roles, contadores y link", async () => {
    renderPage();

    await waitFor(() => {
      expect(within(rowList()).getByText("Ada Lovelace")).toBeInTheDocument();
    });

    const rows = within(rowList());
    expect(rows.getByText("ada@autentia.app")).toBeInTheDocument();
    expect(rows.getByText("Activo")).toBeInTheDocument();
    expect(rows.getByText("Administrador")).toBeInTheDocument();
    // Roles resumidos: 2 nombres + "+1" para el segundo usuario.
    expect(rows.getByText("Administrador · Soporte +1")).toBeInTheDocument();
    // Contadores de vínculos.
    expect(rows.getAllByText("Talleres").length).toBeGreaterThan(0);
    expect(rows.getAllByText("Conces.").length).toBeGreaterThan(0);
    expect(rows.getAllByText("Vehículos").length).toBeGreaterThan(0);
    // La fila entera linkea al detalle.
    expect(
      rows.getByRole("link", { name: /Ada Lovelace/ }),
    ).toHaveAttribute("href", "/admin/users/u-1");
  });

  it("conserva la tabla densa en desktop", async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(table.getByText("Grace Hopper")).toBeInTheDocument();
  });

  it("busca por nombre o email con q server-side (mín. 2 caracteres)", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mockListUsers).toHaveBeenCalledTimes(1);
    });
    expect(mockListUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: undefined }),
    );

    const search = screen.getByRole("searchbox", {
      name: "Buscar usuarios por nombre o email",
    });

    // 1 carácter: no dispara búsqueda.
    await user.type(search, "a");
    expect(mockListUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: undefined }),
    );

    // 2+ caracteres: envía q tal cual (nombre o email los resuelve el backend).
    await user.type(search, "da@autentia");
    await waitFor(() => {
      expect(mockListUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "ada@autentia" }),
      );
    });
  });

  it("filtra por pills: Estado, Rol y Vínculo como query params", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mockListUsers).toHaveBeenCalledTimes(1);
    });

    // Estado.
    await user.click(screen.getByRole("button", { name: "Estado: Todos" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Pendiente",
      }),
    );
    await waitFor(() => {
      expect(mockListUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "pending" }),
      );
    });

    // Rol.
    await user.click(screen.getByRole("button", { name: "Rol: Todos" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Soporte",
      }),
    );
    await waitFor(() => {
      expect(mockListUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ role: "support" }),
      );
    });

    // Vínculo.
    await user.click(screen.getByRole("button", { name: "Vínculo: Todos" }));
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Taller",
      }),
    );
    await waitFor(() => {
      expect(mockListUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ membership: "workshop" }),
      );
    });
  });

  it("el FAB Invitar usuario es la única CTA y linkea al alta", async () => {
    renderPage();

    await waitFor(() => {
      expect(within(rowList()).getByText("Ada Lovelace")).toBeInTheDocument();
    });

    const fabLinks = screen.getAllByRole("link", { name: "Invitar usuario" });
    expect(fabLinks).toHaveLength(1);
    expect(fabLinks[0]).toHaveAttribute("href", "/admin/users/nueva");
    expect(fabLinks[0]).toHaveClass("fixed");
  });

  it("no ofrece sort client-side (orden pendientes-primero es server-side)", async () => {
    renderPage();
    await waitFor(() => {
      expect(within(rowList()).getByText("Ada Lovelace")).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("columnheader", { name: /ordenar/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/pendientes primero/i)).toBeInTheDocument();
  });
});
