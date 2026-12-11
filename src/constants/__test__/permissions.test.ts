import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSION_CODES,
  isKnownPermissionCode,
  PERMISSIONS,
} from "@/constants/permissions";

/**
 * Regresión: los gates de UI deben usar los códigos del backend.
 * `admin.*roles.create/update/delete` NO existen: el CRUD de roles de tenant
 * usa un único `*.roles.manage`.
 */
describe("catálogo de permisos", () => {
  it("expone los códigos de gestión de roles de tenant", () => {
    expect(PERMISSIONS.adminWorkshopsRolesManage).toBe(
      "admin.workshops.roles.manage",
    );
    expect(PERMISSIONS.adminDealershipsRolesManage).toBe(
      "admin.dealerships.roles.manage",
    );
    expect(isKnownPermissionCode("admin.workshops.roles.manage")).toBe(true);
    expect(isKnownPermissionCode("admin.dealerships.roles.manage")).toBe(true);
  });

  it("rechaza códigos inventados usados antes en la UI", () => {
    for (const code of [
      "admin.workshops.roles.create",
      "admin.workshops.roles.update",
      "admin.workshops.roles.delete",
      "admin.dealerships.roles.create",
      "admin.dealerships.roles.update",
      "admin.dealerships.roles.delete",
      "admin.dealerships.roles",
    ]) {
      expect(isKnownPermissionCode(code)).toBe(false);
      expect(ALL_PERMISSION_CODES).not.toContain(code);
    }
  });
});
