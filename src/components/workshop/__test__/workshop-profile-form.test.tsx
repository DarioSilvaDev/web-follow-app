/**
 * Tests del perfil del taller: rediseño UX + gate de permisos (PROD-003 / FR-004).
 *
 * El gate usa `canInWorkshop` sobre `workshopMemberships[].role.permissions`
 * (SEC-003), nunca `role.code`. Un mecánico VE los datos pero no puede
 * editarlos; el backend sigue siendo la frontera de enforcement.
 *
 * No se testea la API en sí: se mockea `updateWorkshop` y se verifica el payload
 * que sale del componente (sin inventar campos ni normalizar el CUIT).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { WorkshopProfileForm } from "@/components/workshop/workshop-profile-form";
import type { SessionUser } from "@/types/auth";
import type { WorkshopDetail } from "@/types/workshop";

const mockUpdate = vi.fn();
let mockUser: SessionUser | null = null;

vi.mock("@/lib/api", () => ({
  workshopApi: {
    updateWorkshop: (...args: unknown[]) => mockUpdate(...args),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: mockUser }),
}));

vi.mock("@/components/onboarding/tour-launcher", () => ({
  TourLauncher: () => null,
}));

const DESCRIPTION =
  "Somos los mejores en mecanica general. Trabajamos con vehículos a combustion, híbridos y eléctricos";

const workshop: WorkshopDetail = {
  id: "w1",
  name: "Lo de Darío",
  legalName: "Dario Silva",
  taxId: "30123456781",
  email: "dario@example.com",
  phone: "+543364687486",
  website: null,
  logoUrl: null,
  description: DESCRIPTION,
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

/** `rolePermissions: undefined` simula una sesión cacheada anterior a SEC-003. */
function makeUser(options: {
  roleCode?: string;
  workshopId?: string;
  rolePermissions?: string[] | null;
  systemRoles?: string[];
} = {}): SessionUser {
  const {
    roleCode = "owner",
    workshopId = "w1",
    rolePermissions = ["workshop.update"],
    systemRoles = [],
  } = options;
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
    roles: systemRoles.map((type) => ({
      id: `sys-${type}`,
      type,
      name: type,
      permissions: ["*"],
    })),
    workshopMemberships: [
      {
        workshopId,
        workshop: { id: workshopId, name: "Taller" },
        role: {
          id: `role-${roleCode}`,
          code: roleCode,
          name: roleCode,
          permissions: rolePermissions ?? undefined,
        },
      },
    ],
  };
}

function renderForm() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkshopProfileForm workshop={workshop} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockUser = makeUser();
});

describe("WorkshopProfileForm — rediseño UX", () => {
  it("muestra las tres secciones y marca como opcionales los 6 campos no obligatorios", () => {
    renderForm();

    for (const title of ["Identidad", "Contacto", "Presencia online"]) {
      expect(
        screen.getByRole("heading", { level: 3, name: title }),
      ).toBeInTheDocument();
    }
    expect(screen.getAllByText("(opcional)")).toHaveLength(6);
  });

  it("muestra el contador de descripción y lo actualiza al escribir", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByText(`${DESCRIPTION.length}/200`)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/descripción/i), "!");
    expect(
      screen.getByText(`${DESCRIPTION.length + 1}/200`),
    ).toBeInTheDocument();
  });

  it("Guardar arranca deshabilitado y se habilita cuando hay cambios", async () => {
    const user = userEvent.setup();
    renderForm();

    const save = screen.getByRole("button", { name: /guardar cambios/i });
    expect(save).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Sin cambios");

    await user.type(screen.getByLabelText(/^nombre/i), "!");
    expect(screen.getByRole("status")).toHaveTextContent("Cambios sin guardar");
    expect(save).toBeEnabled();
  });

  it("valida el email al salir del campo (blur), no mientras se escribe", async () => {
    const user = userEvent.setup();
    renderForm();

    const email = screen.getByLabelText(/^email/i);
    await user.clear(email);
    // El campo es opcional: vacío es válido. Se necesita un valor inválido.
    await user.type(email, "no-es-email");
    expect(
      screen.queryByText("Ingresá un email válido."),
    ).not.toBeInTheDocument();

    await user.tab();
    expect(
      await screen.findByText("Ingresá un email válido."),
    ).toBeInTheDocument();
  });

  it("guarda con el payload de 7 campos y muestra el banner de éxito", async () => {
    const user = userEvent.setup();
    mockUpdate.mockResolvedValue({ id: "w1" });
    renderForm();

    await user.type(screen.getByLabelText(/^nombre/i), "!");
    await user.click(screen.getByRole("button", { name: /guardar cambios/i }));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    const [id, payload] = mockUpdate.mock.calls[0];
    expect(id).toBe("w1");
    expect(payload).toEqual({
      name: "Lo de Darío!",
      legalName: "Dario Silva",
      // Sin normalizar (BE-005 sigue siendo un bug del backend).
      taxId: "30-12345678-1",
      email: "dario@example.com",
      phone: "+543364687486",
      website: null,
      description: DESCRIPTION,
    });
    expect(
      await screen.findByText("Los datos del taller se actualizaron."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /guardar cambios/i }),
    ).toBeDisabled();
  });
});

describe("WorkshopProfileForm — permisos (PROD-003 / FR-004)", () => {
  const READ_ONLY_HELP =
    "Estos datos son de solo lectura para tu rol. Si necesitás modificarlos, contactá al administrador del taller.";

  it("un mecánico ve los 7 datos en modo lectura: readOnly, ayuda y Guardar deshabilitado", () => {
    mockUser = makeUser({ roleCode: "mechanic", rolePermissions: [] });
    renderForm();

    for (const title of ["Identidad", "Contacto", "Presencia online"]) {
      expect(
        screen.getByRole("heading", { level: 3, name: title }),
      ).toBeInTheDocument();
    }
    // Los datos siguen visibles: PROD-003 prohíbe ocultar la sección.
    expect(screen.getByDisplayValue("Lo de Darío")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Dario Silva")).toBeInTheDocument();
    expect(screen.getByDisplayValue("dario@example.com")).toBeInTheDocument();

    for (const label of [
      /^nombre/i,
      /razón social/i,
      /^cuit/i,
      /^email/i,
      /^teléfono/i,
      /sitio web/i,
      /descripción/i,
    ]) {
      expect(screen.getByLabelText(label)).toHaveAttribute("readonly");
    }

    expect(screen.getByText(READ_ONLY_HELP)).toBeInTheDocument();
    const save = screen.getByRole("button", { name: /guardar cambios/i });
    expect(save).toBeDisabled();
    expect(save).toHaveAttribute("aria-describedby", "workshop-readonly-help");
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it("no habilita por otro rol ni otra membresía: el permiso es por workshop.id", () => {
    mockUser = makeUser({ workshopId: "w2", rolePermissions: ["workshop.update"] });
    renderForm();

    expect(screen.getByText(READ_ONLY_HELP)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /guardar cambios/i }),
    ).toBeDisabled();
  });

  it("super_admin conserva el acceso aunque su membresía sea de mecánico", async () => {
    const user = userEvent.setup();
    mockUser = makeUser({
      roleCode: "mechanic",
      rolePermissions: [],
      systemRoles: ["super_admin"],
    });
    renderForm();

    const save = screen.getByRole("button", { name: /guardar cambios/i });
    await user.type(screen.getByLabelText(/^nombre/i), "!");
    expect(save).toBeEnabled();
  });

  it("sesión cacheada sin permissions cae a lectura (fallback seguro)", () => {
    mockUser = makeUser({ rolePermissions: null });
    renderForm();

    expect(screen.getByLabelText(/^nombre/i)).toHaveAttribute("readonly");
    expect(
      screen.getByRole("button", { name: /guardar cambios/i }),
    ).toBeDisabled();
  });

  it("un 403 real entra en lectura SIN ocultar los datos y muestra el copy mapeado", async () => {
    const user = userEvent.setup();
    mockUpdate.mockRejectedValue({
      status: 403,
      message: "Missing required permissions",
    });
    renderForm();

    await user.type(screen.getByLabelText(/^nombre/i), "!");
    await user.click(screen.getByRole("button", { name: /guardar cambios/i }));

    expect(
      await screen.findByText(
        "Necesitás permiso de administrador del taller para editar estos datos.",
      ),
    ).toBeInTheDocument();
    // Antes del fix, el early return borraba el formulario entero.
    expect(screen.getByDisplayValue("Lo de Darío!")).toBeInTheDocument();
    expect(screen.getByLabelText(/^nombre/i)).toHaveAttribute("readonly");
    expect(
      screen.getByRole("button", { name: /guardar cambios/i }),
    ).toBeDisabled();
  });
});
