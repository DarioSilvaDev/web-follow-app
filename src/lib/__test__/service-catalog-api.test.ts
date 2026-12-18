/**
 * Pruebas de las funciones de API del catálogo de atención (admin).
 * Mockea `ky` para verificar endpoint, método y cuerpo sin tocar la red.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { adminApi } from "@/lib/api";

const mockKyGet = vi.fn();
const mockKyPost = vi.fn();
const mockKyPatch = vi.fn();
const mockKyPut = vi.fn();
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
    put: (...args: unknown[]) => {
      const result = mockKyPut(...args);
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

describe("adminApi — especialidades", () => {
  it("listSpecialties llama a GET /admin/specialties", async () => {
    await adminApi.listSpecialties();
    expect(mockKyGet).toHaveBeenCalledWith("admin/specialties");
  });

  it("createSpecialty llama a POST /admin/specialties con el cuerpo", async () => {
    const input = { code: "mecanica", name: "Mecánica general" };
    await adminApi.createSpecialty(input);
    expect(mockKyPost).toHaveBeenCalledWith("admin/specialties", {
      json: input,
    });
  });

  it("updateSpecialty llama a PATCH /admin/specialties/:id", async () => {
    await adminApi.updateSpecialty("s1", { name: "Mecánica" });
    expect(mockKyPatch).toHaveBeenCalledWith("admin/specialties/s1", {
      json: { name: "Mecánica" },
    });
  });

  it("deleteSpecialty llama a DELETE /admin/specialties/:id", async () => {
    await adminApi.deleteSpecialty("s1");
    expect(mockKyDelete).toHaveBeenCalledWith("admin/specialties/s1");
  });
});

describe("adminApi — tipos de atención", () => {
  it("listServiceTypes llama a GET /admin/service-types", async () => {
    await adminApi.listServiceTypes();
    expect(mockKyGet).toHaveBeenCalledWith("admin/service-types");
  });

  it("createServiceType llama a POST /admin/service-types con el cuerpo", async () => {
    const input = { code: "service", name: "Service", isActive: true };
    await adminApi.createServiceType(input);
    expect(mockKyPost).toHaveBeenCalledWith("admin/service-types", {
      json: input,
    });
  });

  it("updateServiceType llama a PATCH /admin/service-types/:id", async () => {
    await adminApi.updateServiceType("st1", { isActive: false });
    expect(mockKyPatch).toHaveBeenCalledWith("admin/service-types/st1", {
      json: { isActive: false },
    });
  });

  it("deleteServiceType llama a DELETE /admin/service-types/:id", async () => {
    await adminApi.deleteServiceType("st1");
    expect(mockKyDelete).toHaveBeenCalledWith("admin/service-types/st1");
  });

  it("setServiceTypeSpecialties llama a PUT con el set completo", async () => {
    await adminApi.setServiceTypeSpecialties("st1", ["s1", "s2"]);
    expect(mockKyPut).toHaveBeenCalledWith(
      "admin/service-types/st1/specialties",
      { json: { specialtyIds: ["s1", "s2"] } },
    );
  });

  it("un set vacío desvincula todas las especialidades", async () => {
    await adminApi.setServiceTypeSpecialties("st1", []);
    expect(mockKyPut).toHaveBeenCalledWith(
      "admin/service-types/st1/specialties",
      { json: { specialtyIds: [] } },
    );
  });
});
