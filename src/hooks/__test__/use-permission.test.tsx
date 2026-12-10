import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActiveContext } from "@/lib/active-context";
import type { SessionUser } from "@/types/auth";

const mocks = vi.hoisted(() => ({
  user: null as SessionUser | null,
  context: null as ActiveContext,
  status: "authenticated" as "loading" | "authenticated" | "unauthenticated",
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    status: mocks.status,
    user: mocks.user,
    refreshSession: vi.fn(),
    loadSession: vi.fn(),
    clearSession: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-active-context", () => ({
  useActiveContext: () => mocks.context,
}));

import { usePermission } from "@/hooks/use-permission";

function employee(): SessionUser {
  return {
    id: "u1",
    email: "u@t.com",
    firstName: "U",
    lastName: "T",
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
        workshop: { id: "w1", name: "Taller" },
        role: {
          id: "r1",
          code: "employee",
          name: "Employee",
          permissions: ["appointment.create", "care-episode.close"],
        },
      },
    ],
  };
}

beforeEach(() => {
  mocks.user = employee();
  mocks.context = { type: "WORKSHOP", workshopId: "w1" };
  mocks.status = "authenticated";
});

describe("usePermission", () => {
  it("can() con un código", () => {
    const { result } = renderHook(() => usePermission());
    expect(result.current.can("care-episode.close")).toBe(true);
    expect(result.current.can("care-episode.create")).toBe(false);
  });

  it("can() con array: alguno por defecto, todos con requireAll", () => {
    const { result } = renderHook(() => usePermission());
    const codes = ["care-episode.close", "care-episode.create"] as const;
    expect(result.current.can(codes)).toBe(true);
    expect(result.current.can(codes, true)).toBe(false);
    expect(result.current.canAll(codes)).toBe(false);
    expect(result.current.canAny(codes)).toBe(true);
  });

  it("los permisos de taller NO aplican fuera del contexto", () => {
    mocks.context = null;
    const { result } = renderHook(() => usePermission());
    expect(result.current.can("care-episode.close")).toBe(false);
  });

  it("expone isLoading durante el bootstrap", () => {
    mocks.status = "loading";
    const { result } = renderHook(() => usePermission());
    expect(result.current.isLoading).toBe(true);
  });
});
