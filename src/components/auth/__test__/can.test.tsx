import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Can } from "@/components/auth/can";

const mocks = vi.hoisted(() => ({
  granted: new Set<string>(),
  calls: [] as Array<{ codes: readonly string[]; requireAll: boolean }>,
}));

vi.mock("@/hooks/use-session-permissions", () => ({
  useSessionPermissions: () => ({
    can: (permission: string | readonly string[], requireAll = false) => {
      const codes = typeof permission === "string" ? [permission] : [...permission];
      mocks.calls.push({ codes, requireAll });
      return requireAll
        ? codes.every((code) => mocks.granted.has(code))
        : codes.some((code) => mocks.granted.has(code));
    },
    isSessionLoading: false,
    permissions: new Set<string>(),
    canAll: vi.fn(),
    canAny: vi.fn(),
  }),
}));

describe("<Can />", () => {
  it("muestra children cuando hay permiso", () => {
    mocks.granted = new Set(["care-episode.create"]);
    render(
      <Can perform="care-episode.create">
        <button>Registrar</button>
      </Can>,
    );
    expect(screen.getByRole("button", { name: "Registrar" })).toBeInTheDocument();
  });

  it("muestra fallback cuando no hay permiso", () => {
    mocks.granted = new Set();
    render(
      <Can perform="care-episode.create" fallback={<span>Sin permiso</span>}>
        <button>Registrar</button>
      </Can>,
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Sin permiso")).toBeInTheDocument();
  });

  it("el render-prop permite deshabilitar en vez de ocultar", () => {
    mocks.granted = new Set();
    render(
      <Can perform="care-episode.create">
        {(allowed) => <button disabled={!allowed}>Registrar</button>}
      </Can>,
    );
    expect(screen.getByRole("button", { name: "Registrar" })).toBeDisabled();
  });

  it("propaga requireAll al gate", () => {
    mocks.calls = [];
    mocks.granted = new Set(["a"]);
    render(
      <Can perform={["a", "b"]} requireAll>
        <button>Acción</button>
      </Can>,
    );
    expect(mocks.calls).toEqual([{ codes: ["a", "b"], requireAll: true }]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
