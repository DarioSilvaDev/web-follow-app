import { describe, expect, it } from "vitest";
import {
  findMembershipRolePriority,
  findSoleActiveOwnerMemberId,
  isWorkshopAdminPriority,
  WORKSHOP_ADMIN_MIN_PRIORITY,
} from "@/lib/workshop-access";
import type { WorkshopMember, WorkshopRole } from "@/types/workshop";

function role(overrides: Partial<WorkshopRole>): WorkshopRole {
  return {
    id: "role-1",
    workshopId: "w1",
    code: "owner",
    name: "Owner",
    description: null,
    isSystem: true,
    priority: 100,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function member(overrides: Partial<WorkshopMember>): WorkshopMember {
  return {
    id: "member-1",
    userId: "user-1",
    workshopId: "w1",
    roleId: "role-owner",
    defaultBranchId: null,
    status: "active",
    joinedAt: "2026-01-01T00:00:00.000Z",
    leftAt: null,
    user: { id: "user-1", firstName: "Ana", lastName: "Pérez", email: "ana@taller.com" },
    role: { id: "role-owner", code: "owner", name: "Owner" },
    ...overrides,
  };
}

describe("workshop-access", () => {
  it("considera administrador desde prioridad 80 (borde incluido)", () => {
    expect(WORKSHOP_ADMIN_MIN_PRIORITY).toBe(80);
    expect(isWorkshopAdminPriority(100)).toBe(true);
    expect(isWorkshopAdminPriority(80)).toBe(true);
    expect(isWorkshopAdminPriority(79)).toBe(false);
    expect(isWorkshopAdminPriority(50)).toBe(false);
  });

  it("fallback seguro sin prioridad", () => {
    expect(isWorkshopAdminPriority(null)).toBe(false);
    expect(isWorkshopAdminPriority(undefined)).toBe(false);
    expect(isWorkshopAdminPriority(Number.NaN)).toBe(false);
  });

  it("cruza por role.id, nunca por code", () => {
    const roles = [
      role({ id: "role-a", code: "owner", priority: 100 }),
      role({ id: "role-b", code: "owner", priority: 30 }),
    ];
    expect(findMembershipRolePriority(roles, "role-b")).toBe(30);
    expect(findMembershipRolePriority(roles, "role-inexistente")).toBeNull();
    expect(findMembershipRolePriority(roles, null)).toBeNull();
    expect(findMembershipRolePriority(undefined, "role-a")).toBeNull();
  });

  describe("findSoleActiveOwnerMemberId", () => {
    const systemOwnerRole = role({ id: "role-owner", code: "owner", isSystem: true });
    const mechanicRole = role({
      id: "role-mechanic",
      code: "mechanic",
      name: "Mechanic",
      isSystem: true,
      priority: 50,
    });
    const customAdminRole = role({
      id: "role-manager",
      code: "workshop_manager",
      name: "Administrador de taller",
      isSystem: false,
      priority: 80,
    });

    it("identifica al único owner activo cruzando el rol del sistema", () => {
      const owner = member({ id: "m-owner" });
      const mechanic = member({
        id: "m-mechanic",
        roleId: "role-mechanic",
        role: { id: "role-mechanic", code: "mechanic", name: "Mechanic" },
      });
      expect(
        findSoleActiveOwnerMemberId([owner, mechanic], [systemOwnerRole, mechanicRole]),
      ).toBe("m-owner");
    });

    it("devuelve null cuando hay dos owners activos", () => {
      const first = member({ id: "m-owner-1", userId: "u1" });
      const second = member({ id: "m-owner-2", userId: "u2" });
      expect(findSoleActiveOwnerMemberId([first, second], [systemOwnerRole])).toBeNull();
    });

    it("no cuenta owners pendientes ni roles custom de prioridad alta", () => {
      const owner = member({ id: "m-owner" });
      const pendingOwner = member({ id: "m-pending", status: "pending", userId: "u2" });
      const manager = member({
        id: "m-manager",
        roleId: "role-manager",
        role: { id: "role-manager", code: "workshop_manager", name: "Administrador de taller" },
      });
      expect(
        findSoleActiveOwnerMemberId([owner, pendingOwner, manager], [
          systemOwnerRole,
          customAdminRole,
        ]),
      ).toBe("m-owner");
    });

    it("sin listado de roles usa el code visible de la membresía", () => {
      const owner = member({ id: "m-owner" });
      expect(findSoleActiveOwnerMemberId([owner], [])).toBe("m-owner");
      expect(findSoleActiveOwnerMemberId([owner], undefined)).toBe("m-owner");
    });

    it("sin members devuelve null", () => {
      expect(findSoleActiveOwnerMemberId([], [systemOwnerRole])).toBeNull();
      expect(findSoleActiveOwnerMemberId(null, [systemOwnerRole])).toBeNull();
      expect(findSoleActiveOwnerMemberId(undefined, undefined)).toBeNull();
    });
  });
});
