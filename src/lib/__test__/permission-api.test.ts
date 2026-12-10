/**
 * Pruebas de las funciones de API de permisos y roles de tenant.
 * Mockea `ky` para verificar endpoint, método y cuerpo sin tocar la red.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CreatePermissionInput } from "@/types/permission";
import { adminApi } from "@/lib/api";

const mockKyGet = vi.fn();
const mockKyPost = vi.fn();
const mockKyPatch = vi.fn();
const mockKyDelete = vi.fn();

function mockResponse(data: unknown) {
  // ky devuelve un ResponsePromise (thenable con .json()); no una Promise plana.
  const promise = Promise.resolve(data);
  return {
    json: async () => data,
    text: async () => JSON.stringify(data),
    then: <T1, T2>(
      onFulfilled?: ((value: unknown) => T1) | null,
      onRejected?: ((reason: unknown) => T2) | null,
    ) => promise.then(onFulfilled, onRejected),
    catch: <T>(onRejected: (reason: unknown) => T) => promise.catch(onRejected),
  } as unknown;
}

vi.mock("ky", () => {
  const kyClient = {
    get: (...args: unknown[]) => {
      const result = mockKyGet(...args);
      return (result ?? mockResponse([])) as unknown;
    },
    post: (...args: unknown[]) => {
      const result = mockKyPost(...args);
      return (result ?? mockResponse({})) as unknown;
    },
    patch: (...args: unknown[]) => {
      const result = mockKyPatch(...args);
      return (result ?? mockResponse({})) as unknown;
    },
    delete: (...args: unknown[]) => {
      const result = mockKyDelete(...args);
      return result ?? Promise.resolve(undefined);
    },
  };
  return {
    default: { create: () => kyClient },
    ky: { create: () => kyClient },
    HTTPError: class extends Error {},
    isHTTPError: () => false,
  };
});

beforeEach(() => {
  vi.clearAllMocks();
});

/** Permiso de plataforma mínimo para armar filas puente RolePermission. */
function permission(code: string) {
  const [module, resource, action] = code.split(".");
  return {
    id: `p-${code}`,
    module,
    resource: resource ?? "x",
    action: action ?? "x",
    code,
    description: null,
  };
}

describe("adminApi — permisos", () => {
  it("listPermissions llama a GET /admin/permissions con searchParams de módulo", async () => {
    await adminApi.listPermissions({ module: "vehicles" });
    expect(mockKyGet).toHaveBeenCalledWith("admin/permissions", {
      searchParams: { module: "vehicles" },
    });
  });

  it("listPermissions sin módulo omite el searchParams", async () => {
    await adminApi.listPermissions();
    expect(mockKyGet).toHaveBeenCalledWith("admin/permissions", {
      searchParams: {},
    });
  });

  it("createPermission llama a POST /admin/permissions con el cuerpo", async () => {
    const input: CreatePermissionInput = {
      module: "admin",
      resource: "permisos",
      action: "list",
      description: "Lista permisos",
    };
    await adminApi.createPermission(input);
    expect(mockKyPost).toHaveBeenCalledWith("admin/permissions", {
      json: input,
    });
  });

  it("updatePermission llama a PATCH /admin/permissions/:id", async () => {
    await adminApi.updatePermission("p1", { module: "admin" });
    expect(mockKyPatch).toHaveBeenCalledWith("admin/permissions/p1", {
      json: { module: "admin" },
    });
  });

  it("deletePermission llama a DELETE /admin/permissions/:id", async () => {
    await adminApi.deletePermission("p1");
    expect(mockKyDelete).toHaveBeenCalledWith("admin/permissions/p1");
  });
});

describe("adminApi — roles de taller", () => {
  it("createWorkshopRole llama a POST /admin/workshops/:id/roles", async () => {
    const input = {
      code: "mecanico",
      name: "Mecánico",
      priority: 50 as const,
      permissionCodes: ["vehicles.write"],
    };
    await adminApi.createWorkshopRole("w1", input);
    expect(mockKyPost).toHaveBeenCalledWith("admin/workshops/w1/roles", {
      json: input,
    });
  });

  it("updateWorkshopRole llama a PATCH /admin/workshops/:id/roles/:roleId", async () => {
    await adminApi.updateWorkshopRole("w1", "r1", { name: "Mecánico" });
    expect(mockKyPatch).toHaveBeenCalledWith("admin/workshops/w1/roles/r1", {
      json: { name: "Mecánico" },
    });
  });

  it("deleteWorkshopRole llama a DELETE /admin/workshops/:id/roles/:roleId", async () => {
    await adminApi.deleteWorkshopRole("w1", "r1");
    expect(mockKyDelete).toHaveBeenCalledWith("admin/workshops/w1/roles/r1");
  });

  it("listWorkshopRoles deriva permissionCodes desde permissions anidados", async () => {
    mockKyGet.mockImplementationOnce(() =>
      mockResponse([
        {
          id: "r1",
          workshopId: "w1",
          code: "mecanico",
          name: "Mecánico",
          priority: 50,
          permissions: [
            {
              id: "rp1",
              roleId: "r1",
              permissionId: "p1",
              permission: permission("vehicles.read"),
            },
            {
              id: "rp2",
              roleId: "r1",
              permissionId: "p2",
              permission: permission("vehicles.write"),
            },
          ],
        },
      ]),
    );
    const result = await adminApi.listWorkshopRoles("w1");
    expect(result[0].permissionCodes).toEqual([
      "vehicles.read",
      "vehicles.write",
    ]);
    expect(mockKyGet).toHaveBeenCalledWith("admin/workshops/w1/roles");
  });

  it("listWorkshopRoles descarta permisos nulos y deduplica códigos", async () => {
    mockKyGet.mockImplementationOnce(() =>
      mockResponse([
        {
          id: "r1",
          code: "mecanico",
          name: "Mecánico",
          permissions: [
            { permission: permission("vehicles.read") },
            { permission: null },
            {},
            { permission: permission("vehicles.read") },
          ],
        },
      ]),
    );
    const result = await adminApi.listWorkshopRoles("w1");
    expect(result[0].permissionCodes).toEqual(["vehicles.read"]);
  });

  it("listWorkshopRoles sin permissions → permissionCodes vacío", async () => {
    mockKyGet.mockImplementationOnce(() =>
      mockResponse([{ id: "r1", code: "mecanico", name: "Mecánico" }]),
    );
    const result = await adminApi.listWorkshopRoles("w1");
    expect(result[0].permissionCodes).toEqual([]);
  });
});

describe("adminApi — roles de concesionaria", () => {
  it("createDealershipRole llama a POST /admin/dealerships/:id/roles", async () => {
    await adminApi.createDealershipRole("d1", {
      code: "vendedor",
      name: "Vendedor",
      priority: 80,
      permissionCodes: ["vehicles.read"],
    });
    expect(mockKyPost).toHaveBeenCalledWith("admin/dealerships/d1/roles", {
      json: {
        code: "vendedor",
        name: "Vendedor",
        priority: 80,
        permissionCodes: ["vehicles.read"],
      },
    });
  });

  it("listDealershipRoles deriva permissionCodes desde permissions anidados", async () => {
    mockKyGet.mockImplementationOnce(() =>
      mockResponse([
        {
          id: "r1",
          dealershipId: "d1",
          code: "vendedor",
          name: "Vendedor",
          priority: 80,
          permissions: [
            {
              id: "rp1",
              roleId: "r1",
              permissionId: "p1",
              permission: permission("vehicles.read"),
            },
          ],
        },
      ]),
    );
    const result = await adminApi.listDealershipRoles("d1");
    expect(result[0].permissionCodes).toEqual(["vehicles.read"]);
    expect(mockKyGet).toHaveBeenCalledWith("admin/dealerships/d1/roles");
  });
});
