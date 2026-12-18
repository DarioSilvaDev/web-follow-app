/**
 * Tests de /admin/service-types (vista mobile de filas + tabla desktop).
 *
 * Critical behaviors:
 * - Búsqueda instantánea COMPARTIDA: filtra la lista mobile Y la tabla desktop
 *   por nombre, código y nombre de especialidad.
 * - Pills con conteos (Todos/Activos/Inactivos) y filtro por especialidad:
 *   mismo estado para ambas vistas.
 * - Fila completa abre la edición; "⋯" abre el Bottom Sheet de acciones.
 * - En el sheet, Eliminar queda bloqueado con usageCount > 0 y se explica
 *   que conviene desactivar.
 * - FAB "Nuevo tipo" como única CTA: abre el alta.
 *
 * Ambas vistas conviven en el DOM (se alternan por CSS), por eso las queries
 * se acotan con `within`.
 *
 * Convención del repo (mock al borde: @/lib/api, @/hooks/use-auth).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminServiceTypesPage from "../page";

const mockListServiceTypes = vi.fn();
const mockListSpecialties = vi.fn();
const mockCreateServiceType = vi.fn();
const mockUpdateServiceType = vi.fn();
const mockDeleteServiceType = vi.fn();
const mockSetServiceTypeSpecialties = vi.fn();

vi.mock("@/lib/api", () => ({
  adminApi: {
    listServiceTypes: (...args: unknown[]) => mockListServiceTypes(...args),
    listSpecialties: (...args: unknown[]) => mockListSpecialties(...args),
    createServiceType: (...args: unknown[]) => mockCreateServiceType(...args),
    updateServiceType: (...args: unknown[]) => mockUpdateServiceType(...args),
    deleteServiceType: (...args: unknown[]) => mockDeleteServiceType(...args),
    setServiceTypeSpecialties: (...args: unknown[]) =>
      mockSetServiceTypeSpecialties(...args),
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

const SERVICE_OFICIAL = {
  id: "st1",
  code: "service",
  name: "Service oficial",
  description: null,
  isActive: true,
  usageCount: 2,
  specialties: [{ id: "s1", code: "mecanica", name: "Mecánica general" }],
};

const CAMBIO_ACEITE = {
  id: "st2",
  code: "aceite",
  name: "Cambio de aceite",
  description: null,
  isActive: false,
  usageCount: 0,
  specialties: [{ id: "s2", code: "electricidad", name: "Electricidad" }],
};

const SPECIALTIES = [
  { id: "s1", code: "mecanica", name: "Mecánica general", description: null },
  { id: "s2", code: "electricidad", name: "Electricidad", description: null },
];

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminServiceTypesPage />
    </QueryClientProvider>,
  );
}

/** Lista mobile (la tabla desktop también está en el DOM). */
function rowList() {
  return screen.getByRole("list", { name: "Tipos de atención" });
}

/** Tabla desktop (también está en el DOM; se alterna por CSS). */
function desktopTable() {
  return within(screen.getByRole("table"));
}

/** Nombre accesible de la fila principal (empieza con el estado sr-only). */
function rowButton(status: "Activo" | "Inactivo", name: string) {
  return within(rowList()).getByRole("button", {
    name: new RegExp(`^${status} ${name}`),
  });
}

async function openActionsSheet(name = "Service oficial") {
  const user = userEvent.setup();
  await user.click(
    within(rowList()).getByRole("button", {
      name: `Más acciones para ${name}`,
    }),
  );
  return user;
}

describe("AdminServiceTypesPage — filtros compartidos y acciones", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockListServiceTypes.mockResolvedValue([SERVICE_OFICIAL, CAMBIO_ACEITE]);
    mockListSpecialties.mockResolvedValue(SPECIALTIES);
    mockUpdateServiceType.mockResolvedValue({
      id: "st1",
      code: "service",
      name: "Service oficial",
      description: null,
      isActive: false,
    });
    mockSetServiceTypeSpecialties.mockResolvedValue({
      ...SERVICE_OFICIAL,
      specialties: [SPECIALTIES[1]],
    });
  });

  it("renderiza filas compactas con estado, especialidades resumidas y usos", async () => {
    renderPage();

    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    const list = within(rowList());
    expect(list.getByText("Activo")).toBeInTheDocument();
    expect(list.getByText("Mecánica general")).toBeInTheDocument();
    expect(list.getByText("2 usos · service")).toBeInTheDocument();
    expect(list.getByText("Sin usos · aceite")).toBeInTheDocument();
  });

  it("la búsqueda es instantánea y filtra por nombre, código y especialidad", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    const search = screen.getByRole("searchbox", {
      name: "Buscar tipos de atención",
    });

    // Por nombre.
    await user.type(search, "aceite");
    expect(within(rowList()).queryByText("Service oficial")).not.toBeInTheDocument();
    expect(within(rowList()).getByText("Cambio de aceite")).toBeInTheDocument();
    // La tabla desktop consume el MISMO estado filtrado.
    expect(desktopTable().queryByText("Service oficial")).not.toBeInTheDocument();
    expect(desktopTable().getByText("Cambio de aceite")).toBeInTheDocument();

    // Por código.
    await user.clear(search);
    await user.type(search, "service");
    expect(within(rowList()).getByText("Service oficial")).toBeInTheDocument();
    expect(within(rowList()).queryByText("Cambio de aceite")).not.toBeInTheDocument();
    expect(desktopTable().getByText("Service oficial")).toBeInTheDocument();
    expect(desktopTable().queryByText("Cambio de aceite")).not.toBeInTheDocument();

    // Por nombre de especialidad.
    await user.clear(search);
    await user.type(search, "electricidad");
    expect(within(rowList()).queryByText("Service oficial")).not.toBeInTheDocument();
    expect(within(rowList()).getByText("Cambio de aceite")).toBeInTheDocument();
    expect(desktopTable().queryByText("Service oficial")).not.toBeInTheDocument();
    expect(desktopTable().getByText("Cambio de aceite")).toBeInTheDocument();
  });

  it("muestra pills con conteos y filtra por estado", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: "Todos (2)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Activos (1)" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Inactivos (1)" }),
    ).toBeInTheDocument();

    // Las pills envuelven en varias filas: sin scroll horizontal.
    const pillsRow = screen.getByRole("button", { name: "Todos (2)" })
      .parentElement;
    expect(pillsRow).toHaveClass("flex-wrap");
    expect(pillsRow).not.toHaveClass("overflow-x-auto");

    await user.click(screen.getByRole("button", { name: "Activos (1)" }));
    expect(within(rowList()).getByText("Service oficial")).toBeInTheDocument();
    expect(within(rowList()).queryByText("Cambio de aceite")).not.toBeInTheDocument();
    expect(desktopTable().getByText("Service oficial")).toBeInTheDocument();
    expect(desktopTable().queryByText("Cambio de aceite")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Inactivos (1)" }));
    expect(within(rowList()).queryByText("Service oficial")).not.toBeInTheDocument();
    expect(within(rowList()).getByText("Cambio de aceite")).toBeInTheDocument();
    expect(desktopTable().queryByText("Service oficial")).not.toBeInTheDocument();
    expect(desktopTable().getByText("Cambio de aceite")).toBeInTheDocument();
  });

  it("filtra por especialidad desde el Bottom Sheet (con opción Todas)", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Especialidad" }));
    const sheet = await screen.findByRole("dialog");
    expect(
      within(sheet).getByText("Filtrar por especialidad"),
    ).toBeInTheDocument();

    await user.click(
      within(sheet).getByRole("button", { name: /Mecánica general/ }),
    );

    expect(within(rowList()).getByText("Service oficial")).toBeInTheDocument();
    expect(within(rowList()).queryByText("Cambio de aceite")).not.toBeInTheDocument();
    expect(desktopTable().getByText("Service oficial")).toBeInTheDocument();
    expect(desktopTable().queryByText("Cambio de aceite")).not.toBeInTheDocument();

    // La pill refleja el filtro activo; el cuerpo reabre el selector y "Todas" lo limpia.
    await user.click(
      screen.getByRole("button", { name: "Cambiar filtro Mecánica general" }),
    );
    const reopened = await screen.findByRole("dialog");
    await user.click(within(reopened).getByRole("button", { name: "Todas" }));

    expect(within(rowList()).getByText("Cambio de aceite")).toBeInTheDocument();
    expect(desktopTable().getByText("Cambio de aceite")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Especialidad" }),
    ).toBeInTheDocument();
  });

  it("limpia el filtro de especialidad con la X de la pill", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => {
      expect(within(rowList()).getByText("Service oficial")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Especialidad" }));
    const sheet = await screen.findByRole("dialog");
    await user.click(
      within(sheet).getByRole("button", { name: /Mecánica general/ }),
    );

    expect(
      within(rowList()).queryByText("Cambio de aceite"),
    ).not.toBeInTheDocument();
    expect(desktopTable().queryByText("Cambio de aceite")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Quitar filtro Mecánica general",
      }),
    );

    expect(within(rowList()).getByText("Cambio de aceite")).toBeInTheDocument();
    expect(desktopTable().getByText("Cambio de aceite")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Especialidad" }),
    ).toBeInTheDocument();
  });

  it("tocar la fila abre la edición", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    await user.click(rowButton("Activo", "Service oficial"));

    expect(await screen.findByText("Editar tipo de atención")).toBeInTheDocument();
  });

  it("el ⋯ abre el Bottom Sheet con las acciones ordenadas y Eliminar separado", async () => {
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    await openActionsSheet();

    const sheet = screen.getByRole("dialog");
    const labels = within(sheet)
      .getAllByRole("button")
      .map((button) => button.textContent?.trim())
      .filter(Boolean);
    expect(labels).toEqual([
      "Gestionar especialidades",
      "Desactivar",
      "Eliminar",
    ]);
    expect(within(sheet).getByRole("separator")).toBeInTheDocument();
  });

  it("con usageCount > 0, Eliminar queda bloqueado y se explica desactivar", async () => {
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    await openActionsSheet();

    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByRole("button", { name: "Eliminar" })).toBeDisabled();
    expect(
      within(sheet).getByText(/Desactivalo para no comprometer referencias históricas/i),
    ).toBeInTheDocument();
  });

  it("desactiva un tipo desde el Bottom Sheet con PATCH { isActive: false }", async () => {
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    const user = await openActionsSheet();
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Desactivar",
      }),
    );

    await waitFor(() => {
      expect(mockUpdateServiceType).toHaveBeenCalledWith("st1", {
        isActive: false,
      });
    });
    expect(mockDeleteServiceType).not.toHaveBeenCalled();
  });

  it("gestiona especialidades desde el Bottom Sheet", async () => {
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    const user = await openActionsSheet();
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Gestionar especialidades",
      }),
    );

    expect(
      await screen.findByText("Especialidades de Service oficial"),
    ).toBeInTheDocument();
  });

  it("el FAB Nuevo tipo es la única CTA y abre el alta en todos los breakpoints", async () => {
    const user = userEvent.setup();
    renderPage();
    await waitFor(() => {
      expect(
        within(rowList()).getByText("Service oficial"),
      ).toBeInTheDocument();
    });

    const fabButtons = screen.getAllByRole("button", { name: "Nuevo tipo" });
    expect(fabButtons).toHaveLength(1);
    expect(fabButtons[0]).toHaveClass("fixed");

    await user.click(fabButtons[0]);

    expect(await screen.findByText("Nuevo tipo de atención")).toBeInTheDocument();
  });
});
