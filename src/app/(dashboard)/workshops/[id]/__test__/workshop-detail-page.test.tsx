/**
 * Tests de la página "Mi taller" (`/workshops/[id]`) — wiring de la pestaña
 * Especialidades (DECISION-REGISTER PROD-001 / PROD-003).
 *
 * El comportimiento fino de la sección (alta, baja, permisos, estados,
 * invalidación del check-in) vive en
 * `src/components/workshop/__test__/workshop-specialties-section.test.tsx`;
 * acá se cubre que la pestaña exista, que la sección se monte al abrirla y
 * que lea `GET /workshops/:id/specialties`. También se verifica que el
 * header exponga los CTAs operativos (incl. `/reclamos`, F-2).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import WorkshopDetailPage from "@/app/(dashboard)/workshops/[id]/page";
import { ContextChip } from "@/components/layout/context-chip";
import { selectWorkshop } from "@/lib/active-context";
import type { SessionUser } from "@/types/auth";
import type {
  WorkshopBranch,
  WorkshopDetail,
  WorkshopInvitation,
  WorkshopMember,
  WorkshopRole,
  WorkshopSpecialty,
} from "@/types/workshop";

const mockGetWorkshop = vi.fn();
const mockListSpecialties = vi.fn();
const mockListCatalog = vi.fn();
const mockAddSpecialty = vi.fn();
const mockRemoveSpecialty = vi.fn();
const mockListEpisodes = vi.fn();
const mockGetVerifications = vi.fn();
const mockListPhotos = vi.fn();
const mockUpdateBranch = vi.fn();
const mockAdminUpdateBranch = vi.fn();
const mockListMembers = vi.fn();
const mockListInvitations = vi.fn();
const mockListRoles = vi.fn();

let mockUser: SessionUser | null = null;

vi.mock("@/lib/api", () => ({
  workshopApi: {
    getWorkshop: (id: string) => mockGetWorkshop(id),
    listSpecialties: (id: string) => mockListSpecialties(id),
    listSpecialtyCatalog: () => mockListCatalog(),
    addSpecialty: (id: string, specialtyId: string) =>
      mockAddSpecialty(id, specialtyId),
    removeSpecialty: (id: string, specialtyId: string) =>
      mockRemoveSpecialty(id, specialtyId),
    // Contexto miembro (Equipo / Roles y permisos).
    listMembers: (id: string) => mockListMembers(id),
    listInvitations: (id: string) => mockListInvitations(id),
    listRoles: (id: string) => mockListRoles(id),
    // Solo se invocan en submit; no se ejercitan en este archivo.
    updateWorkshop: () => Promise.reject(new Error("not used")),
    createBranch: () => Promise.reject(new Error("not used")),
    updateBranch: (
      workshopId: string,
      branchId: string,
      input: unknown,
    ) => mockUpdateBranch(workshopId, branchId, input),
  },
  adminApi: {
    updateWorkshopBranch: (
      workshopId: string,
      branchId: string,
      input: unknown,
    ) => mockAdminUpdateBranch(workshopId, branchId, input),
  },
  careEpisodeApi: {
    listCareEpisodes: (args: unknown) => mockListEpisodes(args),
    getCareEpisodeVerifications: () => mockGetVerifications(),
  },
  vehicleApi: {
    listPhotos: (vehicleId: string) => mockListPhotos(vehicleId),
  },
}));

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "w1" }),
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  // La página lee `?tab=...` para el tab inicial (Suspense en prod).
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

// El Link real necesita router context → mock funcional (patrón del repo).
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: React.ComponentProps<"a"> & { href: string }) => (
    <a href={String(href)} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: mockUser }),
}));

// El checklist de onboarding del Resumen consume este contexto; en este test
// solo interesa el listado de atenciones, así que se provee un stub estable.
vi.mock("@/components/onboarding/onboarding-tour-provider", () => ({
  useOnboardingTour: () => ({
    isTourVisible: false,
    showTour: vi.fn(),
    hideTour: vi.fn(),
  }),
}));

// Permisos de UI: permitir todas las acciones en tests de esta página.
vi.mock("@/hooks/use-session-permissions", () => ({
  useSessionPermissions: () => ({
    can: () => true,
    isSessionLoading: false,
    permissions: new Set<string>(),
    canAll: vi.fn(),
    canAny: vi.fn(),
  }),
}));

const workshop: WorkshopDetail = {
  id: "w1",
  name: "Taller Centro",
  legalName: null,
  taxId: null,
  email: null,
  phone: null,
  website: null,
  logoUrl: null,
  description: null,
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const frenos: WorkshopSpecialty = {
  id: "s1",
  code: "FRE",
  name: "Frenos",
  description: null,
};

const branchFixture: WorkshopBranch = {
  id: "b1",
  workshopId: "w1",
  name: "Sede central",
  phone: "3511234567",
  email: "sede@taller.com",
  street: "Av. Colón",
  streetNumber: "123",
  city: "Córdoba",
  state: "Córdoba",
  country: "Argentina",
  postalCode: "5000",
  isHeadquarters: true,
  isActive: true,
};

function makeUser(
  permissions: string[],
  role: { id: string; code: string; name: string } = {
    id: "role-owner",
    code: "owner",
    name: "Owner",
  },
): SessionUser {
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
          id: role.id,
          code: role.code,
          name: role.name,
          permissions,
        },
      },
    ],
  };
}

/** Item del listado con la miniatura aditiva D-213 (o sin ella). */
function makeEpisodeItem(
  primaryPhoto?: { url: string; expiresAt: string } | null,
) {
  return {
    id: "e1",
    vehicleId: "v1",
    title: "Cambio de aceite",
    status: "delivered" as const,
    source: "workshop" as const,
    verification: null,
    canonicalDate: "2026-11-26T12:00:00.000Z",
    canonicalDateOnly: "2026-11-26",
    mileageIn: 120000,
    vehicle: {
      licensePlate: "AB123CD",
      brand: "Ford",
      model: "Mustang",
      manufactureYear: 2020,
      ...(primaryPhoto !== undefined ? { primaryPhoto } : {}),
    },
  };
}

function mockEpisodesWith(primaryPhoto?: { url: string; expiresAt: string } | null) {
  mockListEpisodes.mockResolvedValue({
    data: [makeEpisodeItem(primaryPhoto)],
    meta: { total: 1, page: 1, limit: 5, totalPages: 1 },
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <WorkshopDetailPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mockUser = makeUser(["workshop.specialties.manage"]);
  // El tab Resumen es el default: siempre monta el overview y consulta estos
  // endpoints. Defaults vacíos para que los tests no dependan de ellos.
  mockListEpisodes.mockResolvedValue({
    data: [],
    meta: { total: 0, page: 1, limit: 5, totalPages: 0 },
  });
  mockGetVerifications.mockResolvedValue([]);
  mockListPhotos.mockResolvedValue([]);
});

describe("WorkshopDetailPage — tab Resumen (default)", () => {
  it("abre en Resumen y muestra el estado vacío de atenciones", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Taller Centro" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Resumen" })).toBeInTheDocument();
    expect(await screen.findByText("Atenciones recientes")).toBeInTheDocument();
    expect(
      await screen.findByText("Todavía no hay atenciones registradas"),
    ).toBeInTheDocument();
    expect(screen.getByText("Primeros pasos del taller")).toBeInTheDocument();
    expect(screen.getByTestId("workshop-overview-grid").className).toContain(
      "lg:grid-cols-[minmax(0,2.2fr)",
    );
    // KPIs en grilla de 2 columnas (la de sucursales ocupa el ancho completo).
    expect(screen.getByTestId("workshop-overview-stats").className).toContain(
      "grid-cols-2",
    );
    // 0 verificaciones pendientes → badge de estado en lugar del hint.
    expect(await screen.findByText("Todo al día")).toBeInTheDocument();
  });

  it("con verificaciones pendientes muestra el hint y no el badge 'Todo al día'", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockGetVerifications.mockResolvedValue([{ id: "v1" }]);
    renderPage();

    expect(await screen.findByText("Para revisar hoy")).toBeInTheDocument();
    expect(screen.queryByText("Todo al día")).not.toBeInTheDocument();
  });

  it("con el checklist completo oculta 'Primeros pasos' y la tabla ocupa todo el ancho", async () => {
    mockGetWorkshop.mockResolvedValue({
      ...workshop,
      legalName: "Taller Centro SRL",
      taxId: "30-12345678-9",
      email: "taller@example.com",
      phone: "3511234567",
      description: "Taller de autos",
      branches: [
        {
          id: "b1",
          workshopId: "w1",
          name: "Sede",
          phone: null,
          email: null,
          street: null,
          streetNumber: null,
          city: null,
          state: null,
          country: null,
          postalCode: null,
          isHeadquarters: true,
          isActive: true,
        },
      ],
    });
    mockListSpecialties.mockResolvedValue([frenos]);
    mockEpisodesWith();

    renderPage();

    expect(await screen.findByText("Atenciones recientes")).toBeInTheDocument();
    // El checklist se deriva de queries: mientras cargan se muestra, y se
    // oculta cuando el estado real ya está completo.
    await waitFor(() => {
      expect(
        screen.queryByText("Primeros pasos del taller"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("workshop-overview-grid").className).not.toContain(
      "lg:grid-cols-[",
    );
  });

  it("lista las atenciones recientes con patente y estado", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockListEpisodes.mockResolvedValue({
      data: [
        {
          id: "e1",
          vehicleId: "v1",
          title: "Cambio de aceite",
          status: "open",
          source: "workshop",
          verification: null,
          canonicalDate: "2026-11-20T12:00:00.000Z",
          canonicalDateOnly: "2026-11-20",
          mileageIn: 120000,
          vehicle: {
            licensePlate: "AB123CD",
            brand: "Toyota",
            model: "Corolla",
            manufactureYear: 2019,
          },
        },
      ],
      meta: { total: 1, page: 1, limit: 5, totalPages: 1 },
    });
    renderPage();

    expect(await screen.findByText(/AB123CD/)).toBeInTheDocument();
    expect(screen.getByText("Cambio de aceite")).toBeInTheDocument();
    // D-213: se pide el campo aditivo de la miniatura en el mismo listado.
    expect(mockListEpisodes).toHaveBeenCalledWith({
      page: 1,
      limit: 5,
      signed: true,
    });
  });

  it("muestra la foto principal del vehículo como miniatura cuando existe (D-213)", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockEpisodesWith({
      url: "https://signed.example/principal.webp",
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    const { container } = renderPage();

    expect(await screen.findByText(/AB123CD/)).toBeInTheDocument();
    await waitFor(() => {
      expect(container.querySelector("img")).toHaveAttribute(
        "src",
        "https://signed.example/principal.webp",
      );
    });
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
    // D-024 A1.4: /vehicles/:id/photos sigue en modo estricto (403 en el
    // taller). La miniatura debe venir del listado, sin request extra.
    expect(mockListPhotos).not.toHaveBeenCalled();
  });

  it("mantiene el placeholder cuando no hay foto o la URL está vencida", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockEpisodesWith({
      url: "https://signed.example/vencida.webp",
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    });

    const { container } = renderPage();
    await screen.findByText(/AB123CD/);

    expect(container.querySelector("img")).toBeNull();
    expect(mockListPhotos).not.toHaveBeenCalled();
  });

  it("mantiene el placeholder cuando el vehículo no tiene fotos", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockEpisodesWith(null);

    const { container } = renderPage();
    await screen.findByText(/AB123CD/);

    expect(container.querySelector("img")).toBeNull();
  });

  it("cae al placeholder si la imagen falla (404/403) sin reintentarla", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockEpisodesWith({
      url: "https://signed.example/rota.webp",
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });

    const { container } = renderPage();
    await screen.findByText(/AB123CD/);
    const image = await waitFor(() => {
      const img = container.querySelector("img");
      expect(img).not.toBeNull();
      return img!;
    });

    fireEvent.error(image);

    await waitFor(() => {
      expect(container.querySelector("img")).toBeNull();
    });
  });
});

describe("WorkshopDetailPage — CTAs del header", () => {
  it("expone los CTAs operativos, incl. Reclamos (F-2)", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    renderPage();

    await screen.findByRole("heading", { name: "Taller Centro" });
    // El CTA del header convive con el del empty state del Resumen.
    const registrarLinks = screen.getAllByRole("link", {
      name: "Registrar servicio",
    });
    expect(
      registrarLinks.some(
        (link) => link.getAttribute("href") === "/atenciones/nueva",
      ),
    ).toBe(true);
    expect(
      screen.getByRole("link", { name: "Ver atenciones" }),
    ).toHaveAttribute("href", "/atenciones");
    expect(
      screen.getByRole("link", { name: "Verificaciones" }),
    ).toHaveAttribute("href", "/atenciones/verificaciones");
    expect(screen.getByRole("link", { name: "Reclamos" })).toHaveAttribute(
      "href",
      "/reclamos",
    );
  });

  it("el menú secundario mobile no queda recortado por el Card del header", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    renderPage();

    await screen.findByRole("heading", { name: "Taller Centro" });

    const trigger = screen.getByRole("button", { name: "Más acciones" });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    // El menú se posiciona con `absolute top-full` dentro del header: si el
    // Card conserva su `overflow-hidden` default, las opciones se recortan.
    const menu = trigger.nextElementSibling as HTMLElement | null;
    expect(menu?.className).toContain("absolute");
    const card = menu?.closest('[data-slot="card"]') as HTMLElement | null;
    expect(card?.className).toContain("overflow-visible");
    expect(card?.className).not.toContain("overflow-hidden");
  });
});

describe("WorkshopDetailPage — pestaña Especialidades", () => {
  it("expone la pestaña y monta la sección con lo cargado", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([frenos]);
    const user = userEvent.setup();
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Taller Centro" }),
    ).toBeInTheDocument();

    await user.click(
      await screen.findByRole("tab", { name: "Especialidades" }),
    );

    // La sección lee GET /workshops/:id/specialties y muestra el chip.
    expect(
      await screen.findByRole("button", { name: "Quitar Frenos" }),
    ).toBeInTheDocument();
    expect(mockListSpecialties).toHaveBeenCalledWith("w1");
    // El catálogo público solo se pide al abrir el selector, no al montar.
    expect(mockListCatalog).not.toHaveBeenCalled();
  });

  it("sin permiso de gestión: la pestaña se ve pero sin controles de alta", async () => {
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([frenos]);
    mockUser = makeUser([]);
    const user = userEvent.setup();
    renderPage();

    await user.click(
      await screen.findByRole("tab", { name: "Especialidades" }),
    );

    expect(await screen.findByText("Frenos")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Quitar Frenos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /añadir especialidad/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/necesitás permiso de administrador del taller/i),
    ).toBeInTheDocument();
  });
});

// ── Contexto miembro: Equipo / Roles y permisos ─────────────────────────────

const adminRole: WorkshopRole = {
  id: "role-admin",
  workshopId: "w1",
  code: "admin",
  name: "Administrador de taller",
  description: null,
  isSystem: false,
  priority: 80,
  createdAt: "2026-01-01T00:00:00.000Z",
  permissions: [
    { id: "rp1", permission: { code: "member.list" } },
    { id: "rp2", permission: { code: "member.invitation.list" } },
    { id: "rp3", permission: { code: "workshop.roles.list" } },
  ],
};

const mechanicRole: WorkshopRole = {
  ...adminRole,
  id: "role-mechanic",
  code: "mechanic",
  name: "Mechanic",
  isSystem: true,
  priority: 50,
  permissions: [],
};

const memberFixture: WorkshopMember = {
  id: "m1",
  userId: "u1",
  workshopId: "w1",
  roleId: "role-admin",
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
  role: { id: "role-admin", code: "admin", name: "Administrador de taller" },
};

const invitationFixture: WorkshopInvitation = {
  id: "i1",
  workshopId: "w1",
  roleId: "role-admin",
  invitedById: "u1",
  email: "nuevo@taller.com",
  expiresAt: "2026-12-31T00:00:00.000Z",
  status: "pending",
  acceptedAt: null,
  createdAt: "2026-12-01T00:00:00.000Z",
  role: { id: "role-admin", code: "admin", name: "Administrador de taller" },
};

function renderPageWithChip() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ContextChip />
      <WorkshopDetailPage />
    </QueryClientProvider>,
  );
}

const ADMIN_PERMISSIONS = [
  "member.list",
  "member.invitation.list",
  "workshop.roles.list",
];

const MECHANIC_ROLE = {
  id: "role-mechanic",
  code: "mechanic",
  name: "Mechanic",
};

describe("WorkshopDetailPage — deep-links Equipo / Roles y gate por prioridad", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
  });

  it("?tab=equipo abre Equipo para un administrador y conserva el ContextChip", async () => {
    window.history.pushState({}, "", "/workshops/w1?tab=equipo");
    mockUser = makeUser(ADMIN_PERMISSIONS, {
      id: "role-admin",
      code: "admin",
      name: "Administrador de taller",
    });
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockListRoles.mockResolvedValue([adminRole]);
    mockListMembers.mockResolvedValue([memberFixture]);
    mockListInvitations.mockResolvedValue([invitationFixture]);
    // Contexto WORKSHOP activo, como lo deja useRouteDerivedContext en la app.
    selectWorkshop("w1");

    renderPageWithChip();

    expect(await screen.findByText("Taller: Taller Centro")).toBeInTheDocument();
    expect(
      await screen.findByRole("list", { name: "Miembros del taller" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ana Pérez")).toBeInTheDocument();
    expect(mockListMembers).toHaveBeenCalledWith("w1");
    expect(
      screen.queryByText(
        "Solo los administradores del taller pueden ver el equipo.",
      ),
    ).not.toBeInTheDocument();
  });

  it("?tab=roles abre Roles y permisos", async () => {
    window.history.pushState({}, "", "/workshops/w1?tab=roles");
    mockUser = makeUser(ADMIN_PERMISSIONS, {
      id: "role-admin",
      code: "admin",
      name: "Administrador de taller",
    });
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockListRoles.mockResolvedValue([adminRole]);

    renderPage();

    expect(
      await screen.findByRole("list", { name: "Roles del taller" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Administrador de taller")).toBeInTheDocument();
  });

  it("?tab=sucursales permite editar una sucursal al owner", async () => {
    window.history.pushState({}, "", "/workshops/w1?tab=sucursales");
    mockUser = makeUser(["workshop.branch.update"]);
    mockGetWorkshop.mockResolvedValue({
      ...workshop,
      branches: [branchFixture],
    });
    mockListSpecialties.mockResolvedValue([]);
    mockUpdateBranch.mockResolvedValue({ ...branchFixture, name: "Sede Norte" });
    const user = userEvent.setup();

    renderPage();

    // Ver: el miembro ve los datos de la sucursal.
    expect(await screen.findByText("Sede central")).toBeInTheDocument();
    expect(screen.getByText("sede@taller.com")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Editar sucursal Sede central" }),
    );
    const nameInput = await screen.findByLabelText(/Nombre/);
    await user.clear(nameInput);
    await user.type(nameInput, "Sede Norte");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(mockUpdateBranch).toHaveBeenCalledWith(
      "w1",
      "b1",
      expect.objectContaining({ name: "Sede Norte" }),
    );
    expect(
      await screen.findByText("La sucursal se actualizó."),
    ).toBeInTheDocument();
  });

  it("?tab=sucursales permite editar al superadmin sin membresía vía endpoint admin", async () => {
    window.history.pushState({}, "", "/workshops/w1?tab=sucursales");
    mockUser = {
      ...makeUser([]),
      roles: [
        {
          id: "r-sa",
          type: "super_admin",
          name: "Superadmin",
          permissions: ["*"],
        },
      ],
      workshopMemberships: [],
    };
    mockGetWorkshop.mockResolvedValue({
      ...workshop,
      branches: [branchFixture],
    });
    mockListSpecialties.mockResolvedValue([]);
    mockAdminUpdateBranch.mockResolvedValue({
      ...branchFixture,
      phone: "3510000000",
    });
    const user = userEvent.setup();

    renderPage();

    await user.click(
      await screen.findByRole("button", {
        name: "Editar sucursal Sede central",
      }),
    );
    const phoneInput = await screen.findByLabelText(/Teléfono/);
    await user.clear(phoneInput);
    await user.type(phoneInput, "3510000000");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(mockAdminUpdateBranch).toHaveBeenCalledWith(
      "w1",
      "b1",
      expect.objectContaining({ phone: "3510000000" }),
    );
    expect(mockUpdateBranch).not.toHaveBeenCalled();
  });

  it.each([80, 100])(
    "prioridad %i ve ambos tabs y dispara las 3 queries al abrirlos",
    async (priority) => {
      mockUser = makeUser(ADMIN_PERMISSIONS, {
        id: "role-admin",
        code: "admin",
        name: "Administrador de taller",
      });
      mockGetWorkshop.mockResolvedValue(workshop);
      mockListSpecialties.mockResolvedValue([]);
      mockListRoles.mockResolvedValue([{ ...adminRole, priority }]);
      mockListMembers.mockResolvedValue([memberFixture]);
      mockListInvitations.mockResolvedValue([invitationFixture]);
      const user = userEvent.setup();

      renderPage();

      expect(
        await screen.findByRole("tab", { name: "Equipo" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("tab", { name: "Roles y permisos" }),
      ).toBeInTheDocument();

      await user.click(screen.getByRole("tab", { name: "Equipo" }));
      await screen.findByRole("list", { name: "Miembros del taller" });

      await user.click(screen.getByRole("tab", { name: "Roles y permisos" }));
      await screen.findByRole("list", { name: "Roles del taller" });

      expect(mockListMembers).toHaveBeenCalledTimes(1);
      expect(mockListInvitations).toHaveBeenCalledTimes(1);
      // La clave de roles se comparte con el gate: un único fetch.
      expect(mockListRoles).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { priority: 50, role: MECHANIC_ROLE },
    {
      priority: 30,
      role: { id: "role-employee", code: "employee", name: "Employee" },
    },
  ])(
    "prioridad $priority: ve Equipo, no ve Roles, sin queries y con estado informativo",
    async ({ role }) => {
      mockUser = makeUser([], role);
      mockGetWorkshop.mockResolvedValue(workshop);
      mockListSpecialties.mockResolvedValue([]);
      const user = userEvent.setup();

      renderPage();

      await screen.findByRole("heading", { name: "Taller Centro" });
      expect(
        await screen.findByRole("tab", { name: "Equipo" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("tab", { name: "Roles y permisos" }),
      ).not.toBeInTheDocument();
      expect(mockListMembers).not.toHaveBeenCalled();
      expect(mockListInvitations).not.toHaveBeenCalled();
      expect(mockListRoles).not.toHaveBeenCalled();

      await user.click(screen.getByRole("tab", { name: "Equipo" }));
      expect(
        await screen.findByText(
          "Solo los administradores del taller pueden ver el equipo.",
        ),
      ).toBeInTheDocument();
    },
  );

  it("prioridad 50 con acceso a roles: la prioridad real manda y oculta Roles", async () => {
    // Fuente alcanzable (rol con workshop.roles.list) pero prioridad 50:
    // la visibilidad de Roles se decide por priority, no por el permiso.
    mockUser = makeUser(["workshop.roles.list"], MECHANIC_ROLE);
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);
    mockListRoles.mockResolvedValue([mechanicRole]);

    renderPage();

    await screen.findByRole("heading", { name: "Taller Centro" });
    await waitFor(() => expect(mockListRoles).toHaveBeenCalledWith("w1"));
    expect(screen.getByRole("tab", { name: "Equipo" })).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Roles y permisos" }),
    ).not.toBeInTheDocument();
    expect(mockListMembers).not.toHaveBeenCalled();
    expect(mockListInvitations).not.toHaveBeenCalled();
  });

  it("?tab=equipo abre Equipo con prioridad 50 (sin queries del equipo)", async () => {
    window.history.pushState({}, "", "/workshops/w1?tab=equipo");
    mockUser = makeUser([], MECHANIC_ROLE);
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);

    renderPage();

    expect(
      await screen.findByText(
        "Solo los administradores del taller pueden ver el equipo.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Equipo" })).toHaveAttribute(
      "data-active",
    );
    expect(mockListMembers).not.toHaveBeenCalled();
    expect(mockListInvitations).not.toHaveBeenCalled();
  });

  it("?tab=roles con prioridad 50 cae a Resumen", async () => {
    window.history.pushState({}, "", "/workshops/w1?tab=roles");
    mockUser = makeUser([], MECHANIC_ROLE);
    mockGetWorkshop.mockResolvedValue(workshop);
    mockListSpecialties.mockResolvedValue([]);

    renderPage();

    expect(await screen.findByText("Atenciones recientes")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Resumen" })).toHaveAttribute(
      "data-active",
    );
    expect(
      screen.queryByRole("tab", { name: "Roles y permisos" }),
    ).not.toBeInTheDocument();
  });
});
