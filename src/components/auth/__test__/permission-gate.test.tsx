import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PermissionGate } from "@/components/auth/permission-gate";

const mocks = vi.hoisted(() => ({
  pathname: "/dashboard",
  status: "authenticated" as "loading" | "authenticated" | "unauthenticated",
  allowed: true,
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: mocks.replace, push: vi.fn() }),
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ status: mocks.status, user: null, clearSession: vi.fn() }),
}));

vi.mock("@/hooks/use-session-permissions", () => ({
  useSessionPermissions: () => ({
    can: () => mocks.allowed,
    isSessionLoading: mocks.status === "loading",
    permissions: new Set<string>(),
    canAll: vi.fn(),
    canAny: vi.fn(),
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.pathname = "/dashboard";
  mocks.status = "authenticated";
  mocks.allowed = true;
});

describe("<PermissionGate />", () => {
  it("renderiza children en rutas sin regla", () => {
    render(
      <PermissionGate>
        <div>Contenido</div>
      </PermissionGate>,
    );
    expect(screen.getByText("Contenido")).toBeInTheDocument();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("redirige a /403 si falta el permiso de la ruta", async () => {
    mocks.pathname = "/atenciones/nueva";
    mocks.allowed = false;
    render(
      <PermissionGate>
        <div>Contenido</div>
      </PermissionGate>,
    );
    await waitFor(() =>
      expect(mocks.replace).toHaveBeenCalledWith(
        "/403?from=%2Fatenciones%2Fnueva",
      ),
    );
    expect(screen.queryByText("Contenido")).not.toBeInTheDocument();
  });

  it("no redirige mientras la sesión carga", () => {
    mocks.pathname = "/atenciones";
    mocks.status = "loading";
    mocks.allowed = false;
    render(
      <PermissionGate>
        <div>Contenido</div>
      </PermissionGate>,
    );
    expect(screen.queryByText("Contenido")).not.toBeInTheDocument();
    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
