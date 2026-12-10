import { describe, expect, it } from "vitest";
import { resolvePermissions, checkPermissions, hasPermission, hasAdminWorkspaceAccess } from "@/lib/permissions";
import type { SessionUser } from "@/types/auth";

function user(overrides: Partial<SessionUser> = {}): SessionUser {
  return {
    id: "u1",
    email: "u@test.com",
    firstName: "U",
    lastName: "T",
    alias: null,
    avatarUrl: null,
    language: "es",
    status: "active",
    isVehicleOwner: false,
    phone: null,
    roles: [],
    workshopMemberships: [],
    ...overrides,
  };
}

const workshopContext = { type: "WORKSHOP" as const, workshopId: "w1" };
const dealershipContext = { type: "DEALERSHIP" as const, dealershipId: "d1" };

describe("resolvePermissions", () => {
  it("aplica permisos de roles de sistema y la forma plana", () => {
    const result = resolvePermissions(
      user({
        roles: [{ id: "r1", type: "admin", name: "Admin", permissions: ["admin.users.list"] }],
        permissions: ["vehicle.read"],
      }),
    );
    expect(result.has("admin.users.list")).toBe(true);
    expect(result.has("vehicle.read")).toBe(true);
  });

  it("solo aplica permisos del taller dentro de su contexto", () => {
    const withMembership = user({
      workshopMemberships: [
        {
          workshopId: "w1",
          workshop: { id: "w1", name: "Taller" },
          role: { id: "role1", code: "employee", name: "Employee", permissions: ["care-episode.close"] },
        },
      ],
    });
    expect(resolvePermissions(withMembership).has("care-episode.close")).toBe(false);
    expect(resolvePermissions(withMembership, workshopContext).has("care-episode.close")).toBe(true);
    expect(resolvePermissions(withMembership, { ...workshopContext, workshopId: "w2" }).has("care-episode.close")).toBe(false);
  });

  it("aplica permisos de la concesionaria en contexto DEALERSHIP", () => {
    const withMembership = user({
      dealershipMemberships: [
        {
          dealershipId: "d1",
          dealershipName: "Concesionaria",
          role: { id: "r1", code: "seller", name: "Seller", permissions: ["dealership.vehicle.sell"] },
        },
      ],
    });
    expect(resolvePermissions(withMembership, dealershipContext).has("dealership.vehicle.sell")).toBe(true);
  });
});

describe("hasPermission / checkPermissions", () => {
  const employee = user({
    workshopMemberships: [
      {
        workshopId: "w1",
        workshop: { id: "w1", name: "Taller" },
        role: { id: "r1", code: "employee", name: "Employee", permissions: ["appointment.create", "care-episode.close"] },
      },
    ],
  });

  it("employee NO puede crear atenciones pero SÍ cerrarlas", () => {
    expect(hasPermission(employee, "care-episode.create", workshopContext)).toBe(false);
    expect(hasPermission(employee, "care-episode.close", workshopContext)).toBe(true);
  });

  it("super_admin y '*' habilitan todo", () => {
    const superAdmin = user({ roles: [{ id: "r", type: "super_admin", name: "SA" }] });
    expect(hasPermission(superAdmin, "admin.permissions.delete")).toBe(true);
    const wildcard = user({ roles: [{ id: "r", type: "admin", name: "A", permissions: ["*"] }] });
    expect(hasPermission(wildcard, "admin.permissions.delete")).toBe(true);
  });

  it("requireAll=false = alguno; requireAll=true = todos", () => {
    expect(checkPermissions(employee, ["care-episode.close", "care-episode.create"], false, workshopContext)).toBe(true);
    expect(checkPermissions(employee, ["care-episode.close", "care-episode.create"], true, workshopContext)).toBe(false);
  });

  it("sesión inexistente nunca concede permisos", () => {
    expect(hasPermission(null, "care-episode.close", workshopContext)).toBe(false);
  });
});

describe("hasAdminWorkspaceAccess", () => {
  it("reconoce roles de plataforma y el permiso admin.dashboard", () => {
    expect(hasAdminWorkspaceAccess(user({ roles: [{ id: "r", type: "admin", name: "Admin" }] }))).toBe(true);
    expect(hasAdminWorkspaceAccess(user({ roles: [{ id: "r", type: "support", name: "Support", permissions: ["admin.dashboard"] }] }))).toBe(true);
    expect(hasAdminWorkspaceAccess(user())).toBe(false);
  });
});
