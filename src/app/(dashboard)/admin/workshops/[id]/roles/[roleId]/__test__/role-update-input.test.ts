/**
 * D-8 — payload del PATCH de roles de taller.
 *
 * Los roles isSystem se envían SOLO con `permissionCodes`: el backend rechaza
 * 403 si el PATCH trae identity fields y 400 si no trae permisos.
 * Los roles custom conservan el PATCH parcial anterior.
 */
import { describe, it, expect } from "vitest";
import { buildWorkshopRoleUpdateInput } from "../role-update-input";

const identity = {
  code: "owner",
  name: "Dueño",
  description: "Identidad protegida",
  priority: 100 as const,
};

describe("buildWorkshopRoleUpdateInput", () => {
  it("isSystem: descarta identidad y envía únicamente permissionCodes", () => {
    const input = buildWorkshopRoleUpdateInput(true, {
      ...identity,
      permissionCodes: ["member.invite", "member.list"],
    });

    expect(input).toEqual({
      permissionCodes: ["member.invite", "member.list"],
    });
    expect(input).not.toHaveProperty("code");
    expect(input).not.toHaveProperty("name");
    expect(input).not.toHaveProperty("description");
    expect(input).not.toHaveProperty("priority");
    // El backend no expone isSystem/workshopId en el DTO; aun así no deben
    // filtrarse al contrato del PATCH.
    expect(input).not.toHaveProperty("isSystem");
    expect(input).not.toHaveProperty("workshopId");
  });

  it("isSystem: siempre incluye el array de permisos (el backend lo exige)", () => {
    expect(buildWorkshopRoleUpdateInput(true, {})).toEqual({
      permissionCodes: [],
    });
  });

  it("rol custom: conserva el PATCH parcial con todos los campos", () => {
    const data = {
      ...identity,
      permissionCodes: ["vehicles.read"],
    };

    expect(buildWorkshopRoleUpdateInput(false, data)).toEqual(data);
  });
});
