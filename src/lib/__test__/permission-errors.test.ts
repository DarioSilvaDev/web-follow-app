/**
 * Mapeo de errores del PATCH de roles de tenant (D-8).
 * El 409 de recuperación del Owner compite con el 409 de código duplicado:
 * se distingue por mensaje del backend, nunca se muestra texto crudo.
 */
import { describe, it, expect } from "vitest";
import { resolveUpdateTenantRoleError } from "@/lib/permission-errors";

describe("resolveUpdateTenantRoleError", () => {
  it("409 de recuperación del Owner: copy propio, no código duplicado", () => {
    const error = {
      status: 409,
      message: "Cannot remove owner recovery permissions: member.invite",
    };

    expect(resolveUpdateTenantRoleError(error)).toBe(
      "No se pueden quitar los permisos de recuperación del Owner.",
    );
  });

  it("409 genérico sigue siendo código duplicado", () => {
    expect(
      resolveUpdateTenantRoleError({ status: 409, message: "duplicate code" }),
    ).toBe("Ya existe un rol con ese código.");
  });

  it("403 sigue siendo error de permisos de UI", () => {
    expect(resolveUpdateTenantRoleError({ status: 403 })).toBe(
      "No tenés permisos para editar roles.",
    );
  });
});
