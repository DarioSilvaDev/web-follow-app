/**
 * AuthProvider — fachada de la sesión sobre la query única `["session"]`.
 *
 * Cubre:
 * - bootstrap no bloqueante (children visibles con /auth/me pendiente);
 * - clearSession() resetea el contexto activo (F-020 / RF-3);
 * - una sola identidad cacheada compartida con useSessionPermissions;
 * - logout deja `["session"]` en null (sin data reutilizable).
 */
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/providers/auth-provider";
import { useAuth } from "@/hooks/use-auth";
import { useSessionPermissions } from "@/hooks/use-session-permissions";
import { sessionQueryKey } from "@/hooks/use-session-query";
import { authApi } from "@/lib/api";
import {
  clearWorkshop,
  getActiveContext,
  selectWorkshop,
} from "@/lib/active-context";
import type { SessionUser } from "@/types/auth";

vi.mock("@/lib/api", () => ({
  authApi: {
    me: vi.fn(),
  },
}));

/** 401 con la forma del HTTPError de ky: no se reintenta. */
function unauthorizedError() {
  return Object.assign(new Error("no session"), {
    response: { status: 401 },
  });
}

const mockUser: SessionUser = {
  id: "u1",
  email: "u@example.com",
  firstName: "U",
  lastName: "One",
  alias: null,
  avatarUrl: null,
  language: "es",
  status: "ACTIVE",
  isVehicleOwner: true,
  phone: null,
  roles: [],
  workshopMemberships: [],
  dealershipMemberships: [],
};

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
}

function renderWithQuery(ui: React.ReactNode, client = makeClient()) {
  return {
    client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
}

beforeEach(() => {
  vi.mocked(authApi.me).mockRejectedValue(unauthorizedError());
});

afterEach(() => {
  clearWorkshop();
  vi.restoreAllMocks();
});

describe("AuthProvider — bootstrap no bloqueante", () => {
  it("renderiza children mientras /auth/me sigue pendiente", () => {
    // Promesa que nunca resuelve: simula el roundtrip en curso.
    vi.mocked(authApi.me).mockReturnValueOnce(new Promise(() => {}));

    renderWithQuery(
      <AuthProvider>
        <p>contenido público</p>
      </AuthProvider>,
    );

    expect(screen.getByText("contenido público")).toBeInTheDocument();
  });
});

describe("AuthProvider — clearSession resets active context (RF-3)", () => {
  it("resets the active context to null on logout", async () => {
    selectWorkshop("w1");
    expect(getActiveContext()).toEqual({ type: "WORKSHOP", workshopId: "w1" });

    const user = userEvent.setup();

    function LogoutHarness() {
      const { clearSession } = useAuth();
      return <button onClick={clearSession}>Cerrar sesión</button>;
    }

    renderWithQuery(
      <AuthProvider>
        <LogoutHarness />
      </AuthProvider>,
    );

    await user.click(
      await screen.findByRole("button", { name: /cerrar sesión/i }),
    );

    expect(getActiveContext()).toBeNull();
  });
});

describe("AuthProvider + useSessionPermissions — fuente única de sesión", () => {
  it("comparte un solo GET /auth/me entre useAuth y useSessionPermissions", async () => {
    vi.mocked(authApi.me).mockResolvedValueOnce(mockUser);

    function Harness() {
      const { user } = useAuth();
      const { user: sessionUser } = useSessionPermissions();
      return (
        <p>
          {user?.id} / {sessionUser?.id}
        </p>
      );
    }

    renderWithQuery(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    expect(await screen.findByText("u1 / u1")).toBeInTheDocument();
    expect(authApi.me).toHaveBeenCalledTimes(1);
  });

  it("clearSession deja ['session'] en null y sin identidad reutilizable", async () => {
    vi.mocked(authApi.me).mockResolvedValueOnce(mockUser);

    function Harness() {
      const { user, clearSession } = useAuth();
      return (
        <div>
          <p>{user ? user.id : "sin sesión"}</p>
          <button onClick={clearSession}>Cerrar sesión</button>
        </div>
      );
    }

    const { client } = renderWithQuery(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    expect(await screen.findByText("u1")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: /cerrar sesión/i }),
    );

    expect(screen.getByText("sin sesión")).toBeInTheDocument();
    expect(client.getQueryData(sessionQueryKey)).toBeNull();
  });
});
