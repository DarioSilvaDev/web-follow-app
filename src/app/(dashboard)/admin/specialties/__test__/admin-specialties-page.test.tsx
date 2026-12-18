/**
 * Tests de /admin/specialties (CRUD del catálogo de especialidades).
 *
 * Critical behaviors:
 * - Lista las especialidades con código y descripción.
 * - Alta desde el diálogo → adminApi.createSpecialty con los datos.
 * - Baja con confirmación → adminApi.deleteSpecialty con el id.
 *
 * Convención del repo (mock al borde: @/lib/api, @/hooks/use-auth).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminSpecialtiesPage from "../page";

const mockListSpecialties = vi.fn();
const mockCreateSpecialty = vi.fn();
const mockUpdateSpecialty = vi.fn();
const mockDeleteSpecialty = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listSpecialties: (...args: unknown[]) => mockListSpecialties(...args),
    createSpecialty: (...args: unknown[]) => mockCreateSpecialty(...args),
    updateSpecialty: (...args: unknown[]) => mockUpdateSpecialty(...args),
    deleteSpecialty: (...args: unknown[]) => mockDeleteSpecialty(...args),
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

const SPECIALTY = {
  id: "s1",
  code: "mecanica",
  name: "Mecánica general",
  description: "Trabajos de motor y tren delantero",
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminSpecialtiesPage />
    </QueryClientProvider>,
  );
}

/** Lista mobile (la tabla desktop también está en el DOM; se alternan por CSS). */
function mobileList() {
  return within(screen.getByRole("list", { name: "Especialidades" }));
}

describe("AdminSpecialtiesPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListSpecialties.mockResolvedValue([SPECIALTY]);
    mockCreateSpecialty.mockResolvedValue({
      id: "s2",
      code: "chapa",
      name: "Chapa y pintura",
      description: null,
    });
    mockDeleteSpecialty.mockResolvedValue(undefined);
  });

  it("lista las especialidades con nombre, código y descripción", async () => {
    renderPage();

    await waitFor(() => {
      expect(mobileList().getByText("Mecánica general")).toBeInTheDocument();
    });
    expect(mobileList().getByText("mecanica")).toBeInTheDocument();
    expect(
      mobileList().getByText("Trabajos de motor y tren delantero"),
    ).toBeInTheDocument();
  });

  it("filtra por nombre con el buscador y permite limpiar", async () => {
    mockListSpecialties.mockResolvedValue([
      SPECIALTY,
      { id: "s2", code: "chapa", name: "Chapa y pintura", description: null },
    ]);
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mobileList().getByText("Mecánica general")).toBeInTheDocument();
    });

    const searchbox = screen.getByLabelText("Buscar especialidades");
    await user.type(searchbox, "chapa");

    expect(mobileList().getByText("Chapa y pintura")).toBeInTheDocument();
    expect(mobileList().queryByText("Mecánica general")).not.toBeInTheDocument();

    await user.clear(searchbox);
    await user.type(searchbox, "zzz");
    expect(
      screen.getByText("No hay especialidades que coincidan"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(mobileList().getByText("Mecánica general")).toBeInTheDocument();
    expect(mobileList().getByText("Chapa y pintura")).toBeInTheDocument();
  });

  it("crea una especialidad desde el diálogo", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mobileList().getByText("Mecánica general")).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole("button", { name: "Nueva especialidad" }),
    );
    await user.type(screen.getByLabelText("Código"), "chapa");
    await user.type(screen.getByLabelText("Nombre"), "Chapa y pintura");
    await user.click(
      screen.getByRole("button", { name: "Crear especialidad" }),
    );

    await waitFor(() => {
      expect(mockCreateSpecialty).toHaveBeenCalledWith({
        code: "chapa",
        name: "Chapa y pintura",
      });
    });
  });

  it("tocar la fila abre la edición (única vía de editar)", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mobileList().getByText("Mecánica general")).toBeInTheDocument();
    });

    // Sin lápiz: la fila es la acción de edición.
    expect(
      mobileList().queryByRole("button", {
        name: "Editar especialidad Mecánica general",
      }),
    ).not.toBeInTheDocument();

    await user.click(
      mobileList().getByRole("button", { name: /^Mecánica general/ }),
    );

    expect(await screen.findByText("Editar especialidad")).toBeInTheDocument();
  });

  it("elimina una especialidad tras confirmar", async () => {
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(mobileList().getByText("Mecánica general")).toBeInTheDocument();
    });

    await user.click(
      mobileList().getByRole("button", {
        name: "Eliminar especialidad Mecánica general",
      }),
    );
    await user.click(
      screen.getByRole("button", { name: "Eliminar especialidad" }),
    );

    await waitFor(() => {
      expect(mockDeleteSpecialty).toHaveBeenCalledWith("s1");
    });
  });
});
