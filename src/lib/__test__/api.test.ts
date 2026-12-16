/**
 * Tests for the API client refresh interceptor behavior.
 *
 * These tests verify the critical auth contract:
 * - 401 triggers one POST /auth/refresh then retries the original request
 * - Public auth endpoints skip refresh on 401
 * - No infinite loops (max one retry)
 *
 * Strategy: Mock globalThis.fetch to control ky's HTTP behavior.
 * ky is built on fetch; by intercepting at the fetch level we can verify
 * the full retry/refresh flow without modifying api.ts.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeResponse(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Extract URL and method from fetch arguments.
 * ky may pass either (url, init) or (Request, init).
 */
function extractFetchInfo(
  input: RequestInfo | URL,
  init?: RequestInit,
): { url: string; method: string } {
  let url: string;
  let method: string;

  if (input instanceof Request) {
    url = input.url;
    method = input.method;
  } else if (input instanceof URL) {
    url = input.href;
    method = init?.method ?? "GET";
  } else {
    url = input;
    method = init?.method ?? "GET";
  }

  return { url, method };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("API client — refresh interceptor", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let capturedRequests: Array<{ url: string; method: string }>;

  beforeEach(() => {
    capturedRequests = [];
    vi.resetModules();

    fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });

      // Simulate: auth/refresh always returns 200
      if (url.includes("auth/refresh")) {
        return makeResponse(200, { message: "ok" });
      }

      // Everything else returns 200 (overridden per test via mockImplementation)
      return makeResponse(200, { data: "ok" });
    });

    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /**
   * Core contract: a 401 on a protected endpoint triggers one
   * POST /auth/refresh, then retries the original request (now succeeding).
   */
  it("retries once after refresh on 401 from a protected endpoint", async () => {
    let callCount = 0;
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });

        if (url.includes("auth/refresh")) {
          return makeResponse(200, { message: "ok" });
        }

        callCount++;
        if (callCount === 1) {
          // First call to /vehicles → 401
          return makeResponse(401, { message: "Unauthorized" });
        }
        // Retry after refresh → 200
        return makeResponse(200, { data: [{ id: "v1" }] });
      },
    );

    const { api } = await import("@/lib/api");
    const result = await api.get("vehicles").json();

    expect(result).toEqual({ data: [{ id: "v1" }] });

    // Verify refresh was called exactly once with POST
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(1);
    expect(refreshCalls[0].method).toBe("POST");

    // Verify original endpoint was called twice (401 + retry)
    const vehicleCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles"),
    );
    expect(vehicleCalls).toHaveLength(2);
  });

  /**
   * Public auth endpoints must NOT trigger refresh on 401.
   * The 401 should propagate directly to the caller.
   */
  it("does NOT refresh on 401 from public auth endpoints", async () => {
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });

        // auth/login returns 401
        if (url.includes("auth/login")) {
          return makeResponse(401, { message: "Invalid credentials" });
        }
        return makeResponse(200);
      },
    );

    const { authApi } = await import("@/lib/api");

    await expect(
      authApi.login("wrong@example.com", "badpassword"),
    ).rejects.toMatchObject({ status: 401 });

    // No refresh should have been called
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(0);
  });

  /**
   * Contrato backend (D-025): AUTH_REQUIRED (sin artefacto de sesión) y
   * SESSION_INVALID (usuario inexistente) son terminales: el refresh no puede
   * recuperarlos, así que no se llama a /auth/refresh.
   */
  it.each(["AUTH_REQUIRED", "SESSION_INVALID"])(
    "does NOT refresh on 401 with terminal code %s",
    async (code) => {
      fetchSpy.mockImplementation(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const { url, method } = extractFetchInfo(input, init);
          capturedRequests.push({ url, method });

          if (url.includes("auth/refresh")) {
            return makeResponse(200, { message: "ok" });
          }
          return makeResponse(401, { message: "Unauthorized", code });
        },
      );

      const { api } = await import("@/lib/api");

      await expect(api.get("auth/me").json()).rejects.toMatchObject({
        response: { status: 401 },
        data: { code },
      });

      const refreshCalls = capturedRequests.filter((r) =>
        r.url.includes("auth/refresh"),
      );
      expect(refreshCalls).toHaveLength(0);
    },
  );

  /**
   * ACCESS_TOKEN_EXPIRED (token vencido/inválido) SÍ debe intentar refresh:
   * el usuario puede tener una refresh cookie válida.
   */
  it("still refreshes on 401 with ACCESS_TOKEN_EXPIRED", async () => {
    let meCalls = 0;
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });

        if (url.includes("auth/refresh")) {
          return makeResponse(200, { message: "ok" });
        }

        meCalls++;
        if (meCalls === 1) {
          return makeResponse(401, {
            message: "El token de acceso expiró o es inválido",
            code: "ACCESS_TOKEN_EXPIRED",
          });
        }
        return makeResponse(200, { id: "u1" });
      },
    );

    const { api } = await import("@/lib/api");
    const result = await api.get("auth/me").json();

    expect(result).toEqual({ id: "u1" });
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(1);
  });

  /**
   * Verify that each concurrent 401 retries exactly once (no infinite loop).
   * Both requests should succeed after refresh; each request triggers at
   * most one refresh call (coordination may share or duplicate depending
   * on timing, but the critical contract is: no infinite loop).
   */
  it("no infinite loop — concurrent 401s each retry at most once", async () => {
    let callCount = 0;
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });

        if (url.includes("auth/refresh")) {
          return makeResponse(200, { message: "ok" });
        }

        callCount++;
        if (callCount <= 2) {
          // Both initial calls return 401
          return makeResponse(401, { message: "Unauthorized" });
        }
        // Retries succeed
        return makeResponse(200, { data: "ok" });
      },
    );

    const { api } = await import("@/lib/api");

    // Fire two concurrent requests
    const [r1, r2] = await Promise.all([
      api
        .get("workshops")
        .json()
        .catch(() => null),
      api
        .get("profile")
        .json()
        .catch(() => null),
    ]);

    // Both should succeed after refresh
    expect(r1).toEqual({ data: "ok" });
    expect(r2).toEqual({ data: "ok" });

    // Each request retried at most once: max 2 refresh calls (1 per request)
    // but NOT 3+ (which would indicate an infinite loop)
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls.length).toBeLessThanOrEqual(2);
    expect(refreshCalls.length).toBeGreaterThanOrEqual(1);

    // All refresh calls are POST
    for (const call of refreshCalls) {
      expect(call.method).toBe("POST");
    }

    // Original endpoints called at most 4 times (2 initial + 2 retries)
    const nonRefreshCalls = capturedRequests.filter(
      (r) => !r.url.includes("auth/refresh"),
    );
    expect(nonRefreshCalls.length).toBeLessThanOrEqual(4);
  });
});

// ── Refresh fallido: rechazo controlado ─────────────────────────────────────

/**
 * Cuando el refresh compartido falla, la request original debe RECHAZAR con el
 * 401 original (nunca resolver `undefined` por `ky.stop`) y no reintentarse de
 * más. Los waiters concurrentes comparten un único POST /auth/refresh.
 */
describe("API client — refresh fallido", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let capturedRequests: Array<{ url: string; method: string }>;

  beforeEach(() => {
    capturedRequests = [];
    vi.resetModules();

    fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, { data: "ok" });
    });

    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("rechaza con el 401 original y no reintenta el endpoint", async () => {
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });
        if (url.includes("auth/refresh")) {
          return makeResponse(401, { message: "refresh inválido" });
        }
        return makeResponse(401, {
          message: "El token de acceso expiró o es inválido",
          code: "ACCESS_TOKEN_EXPIRED",
        });
      },
    );

    const { authApi } = await import("@/lib/api");

    await expect(authApi.me()).rejects.toMatchObject({ status: 401 });

    const meCalls = capturedRequests.filter((r) => r.url.includes("auth/me"));
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(meCalls).toHaveLength(1);
    expect(refreshCalls).toHaveLength(1);
  });

  it("dos 401 concurrentes comparten UN refresh; si falla, ambos rechazan", async () => {
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });
        if (url.includes("auth/refresh")) {
          // Mantiene el refresh en vuelo mientras llega el segundo 401.
          await new Promise((resolve) => setTimeout(resolve, 20));
          return makeResponse(401, { message: "refresh inválido" });
        }
        return makeResponse(401, {
          message: "El token de acceso expiró o es inválido",
          code: "ACCESS_TOKEN_EXPIRED",
        });
      },
    );

    const { api } = await import("@/lib/api");

    const results = await Promise.allSettled([
      api.get("vehicles").json(),
      api.get("workshops").json(),
    ]);

    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    // Ninguno resuelve undefined: ambos rechazan con el HTTPError 401.
    for (const result of results) {
      expect(
        (result as PromiseRejectedResult).reason,
      ).toMatchObject({ response: { status: 401 } });
    }

    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(1);
  });

  it("un 401 de endpoint público rechaza con el 401 (no resuelve undefined)", async () => {
    fetchSpy.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        capturedRequests.push({ url, method });
        return makeResponse(401, { message: "token inválido" });
      },
    );

    const { authApi } = await import("@/lib/api");

    // Contrato documentado: 401 en validate → { valid: false }, no TypeError.
    await expect(authApi.validateResetToken("tok")).resolves.toEqual({
      valid: false,
    });
  });
});

// ── Active context headers (F-020 / RF-3) ──────────────────────────────────

/**
 * These tests verify the active-context header contract on the shared ky
 * instance WITHOUT modifying api.ts:
 * - null (PERSONAL) → no X-Context-Type / X-Context-Id headers (D-035).
 * - WORKSHOP selected → both headers injected on every non-auth request.
 * - `auth/*` requests NEVER carry context headers (RF-3) — a stale context on
 *   /auth/me breaks session bootstrap with 403 INVALID_CONTEXT (D-020).
 * - logout resets the context to null.
 */
describe("API client — active context headers (F-020 / RF-3)", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let capturedRequests: Array<{
    url: string;
    method: string;
    headers: Headers;
  }>;

  function extractRequestHeaders(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Headers {
    if (input instanceof Request) {
      return input.headers;
    }
    return new Headers(init?.headers);
  }

  beforeEach(() => {
    capturedRequests = [];
    vi.resetModules();

    fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({
        url,
        method,
        headers: new Headers(extractRequestHeaders(input, init)),
      });
      return makeResponse(200, { data: "ok" });
    });

    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("PERSONAL (default) → NO context headers (D-035)", async () => {
    const { api } = await import("@/lib/api");
    await api.get("vehicles").json();

    expect(capturedRequests).toHaveLength(1);
    const headers = capturedRequests[0].headers;
    expect(headers.get("X-Context-Type")).toBeNull();
    expect(headers.get("X-Context-Id")).toBeNull();
  });

  it("WORKSHOP → injects X-Context-Type + X-Context-Id", async () => {
    const { selectWorkshop } = await import("@/lib/active-context");
    selectWorkshop("w1");

    const { api } = await import("@/lib/api");
    await api
      .get("care-episodes/lookup", { searchParams: { plate: "ABC123" } })
      .json();

    expect(capturedRequests).toHaveLength(1);
    const headers = capturedRequests[0].headers;
    expect(headers.get("X-Context-Type")).toBe("WORKSHOP");
    expect(headers.get("X-Context-Id")).toBe("w1");
  });

  it("auth/* NEVER carries context headers (RF-3)", async () => {
    const { selectWorkshop } = await import("@/lib/active-context");
    selectWorkshop("w1");

    const { authApi } = await import("@/lib/api");
    await authApi.me();
    await authApi.login("test@example.com", "password123");
    await authApi.logout().catch(() => {});

    // Every captured request must be header-free (me/login/logout are auth/*)
    const contextRoutes = capturedRequests.filter((r) =>
      r.url.includes("auth/"),
    );
    expect(contextRoutes.length).toBeGreaterThanOrEqual(3);
    for (const request of contextRoutes) {
      expect(request.headers.get("X-Context-Type")).toBeNull();
      expect(request.headers.get("X-Context-Id")).toBeNull();
    }
  });

  it("logout resets the active context to null (RF-3)", async () => {
    const { selectWorkshop, getActiveContext } =
      await import("@/lib/active-context");
    selectWorkshop("w1");
    expect(getActiveContext()).toEqual({ type: "WORKSHOP", workshopId: "w1" });

    const { authApi } = await import("@/lib/api");
    await authApi.logout();

    expect(getActiveContext()).toBeNull();
  });

  it("logout resets the context even when the API call fails (RF-3)", async () => {
    fetchSpy.mockImplementation(async () =>
      makeResponse(500, { message: "Internal Server Error" }),
    );

    const { selectWorkshop, getActiveContext } =
      await import("@/lib/active-context");
    selectWorkshop("w1");

    const { authApi } = await import("@/lib/api");
    await authApi.logout().catch(() => {});

    expect(getActiveContext()).toBeNull();
  });
});

// ── Vehicle API ──────────────────────────────────────────────────────────────

describe("API client — vehicleApi", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let capturedRequests: Array<{ url: string; method: string }>;

  const emptyMeta = { total: 0, page: 1, limit: 20, totalPages: 0 };

  beforeEach(() => {
    capturedRequests = [];
    vi.resetModules();

    fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, { data: [] });
    });

    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("listVehicles parses the paginated response", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (url.includes("auth/refresh")) {
        return makeResponse(200, { message: "ok" });
      }
      return makeResponse(200, {
        data: [{ id: "v1", licensePlate: "ABC123" }],
        meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.listVehicles({ page: 1, limit: 20 });

    expect(result.meta.total).toBe(1);
    expect(result.data[0].licensePlate).toBe("ABC123");

    const vehicleCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles"),
    );
    expect(vehicleCalls).toHaveLength(1);
  });

  it("listVehicles sends q as a search param when provided (F-012 D-044)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, { data: [], meta: emptyMeta });
    });

    const { vehicleApi } = await import("@/lib/api");
    await vehicleApi.listVehicles({ page: 1, limit: 20, q: "SMK" });

    const vehicleCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles"),
    );
    expect(vehicleCalls).toHaveLength(1);
    expect(vehicleCalls[0].url).toContain("q=SMK");
  });

  it("listVehicles does NOT include q when it is empty (F-012)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, { data: [], meta: emptyMeta });
    });

    const { vehicleApi } = await import("@/lib/api");
    await vehicleApi.listVehicles({ page: 1, limit: 20, q: "" });

    const vehicleCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles"),
    );
    expect(vehicleCalls).toHaveLength(1);
    expect(vehicleCalls[0].url).toContain("page=1");
    expect(vehicleCalls[0].url).not.toContain("q=");
  });

  it("maps registerVehicle 409 to { status, message, code } without refresh", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (url.includes("auth/refresh")) {
        return makeResponse(200, { message: "ok" });
      }
      return makeResponse(409, {
        message: "Vehicle with plate 'ABC123' already exists",
        code: "VEHICLE_PLATE_EXISTS",
      });
    });

    const { vehicleApi } = await import("@/lib/api");

    await expect(
      vehicleApi.registerVehicle({ licensePlate: "ABC123" }),
    ).rejects.toMatchObject({
      status: 409,
      message: "Vehicle with plate 'ABC123' already exists",
      code: "VEHICLE_PLATE_EXISTS",
    });

    // 409 is not in the retry statusCodes → refresh must NOT be triggered
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(0);
  });

  it("correctVin POSTs { vin, reason } to the audited correction route (D-03)", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(200, {
        id: "v1",
        licensePlate: "ABC123",
        vin: "1HGCM82633A004352",
        createdAt: "2026-09-09T00:00:00.000Z",
        updatedAt: "2026-09-09T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.correctVin("v1", {
      vin: "1HGCM82633A004352",
      reason: "Error de tipeo en el alta",
    });

    expect(result.vin).toBe("1HGCM82633A004352");
    expect(capturedRequests[0].url).toContain("vehicles/v1/vin-correction");
    expect(capturedRequests[0].method).toBe("POST");
    expect(requestBody).toEqual({
      vin: "1HGCM82633A004352",
      reason: "Error de tipeo en el alta",
    });
  });

  it("listModels sends brandId as a query param", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, [{ id: "m1", brandId: "b1", name: "Corolla" }]);
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.listModels("b1");

    expect(result[0].name).toBe("Corolla");
    expect(capturedRequests[0].url).toContain("vehicle-models");
    expect(capturedRequests[0].url).toContain("brandId=b1");
  });

  it("getVehicle parses the denormalized detail response (F-011)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        id: "v1",
        licensePlate: "ABC123",
        brand: "Toyota",
        model: "Corolla",
        version: "XEI",
        createdAt: "2026-09-09T00:00:00.000Z",
        updatedAt: "2026-09-09T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.getVehicle("v1");

    expect(result.licensePlate).toBe("ABC123");
    expect(result.model).toBe("Corolla");

    const vehicleCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1"),
    );
    expect(vehicleCalls).toHaveLength(1);
    expect(vehicleCalls[0].method).toBe("GET");
  });

  it("maps getVehicle 404 to { status, message } (F-011 RF-6)", async () => {
    fetchSpy.mockImplementation(async () =>
      makeResponse(404, {
        message: "Vehicle not found",
        code: "VEHICLE_NOT_FOUND",
      }),
    );

    const { vehicleApi } = await import("@/lib/api");

    await expect(vehicleApi.getVehicle("nope")).rejects.toMatchObject({
      status: 404,
      message: "Vehicle not found",
      code: "VEHICLE_NOT_FOUND",
    });
  });

  it("updateVehicle PATCHes a partial body and parses the response (F-011 D-040)", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      // ky sends the JSON body inside the Request object (first argument).
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(200, {
        id: "v1",
        licensePlate: "ABC999",
        color: "Verde",
        createdAt: "2026-09-09T00:00:00.000Z",
        updatedAt: "2026-09-10T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.updateVehicle("v1", {
      licensePlate: "ABC999",
      color: "Verde",
    });

    expect(result.licensePlate).toBe("ABC999");
    const vehicleCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1"),
    );
    expect(vehicleCalls).toHaveLength(1);
    expect(vehicleCalls[0].method).toBe("PATCH");
    expect(requestBody).toEqual({ licensePlate: "ABC999", color: "Verde" });
  });

  it("maps updateVehicle 409 to { status, message, code } without refresh (F-011 D-041)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (url.includes("auth/refresh")) {
        return makeResponse(200, { message: "ok" });
      }
      return makeResponse(409, {
        message: "Ya existe un vehículo registrado con esa patente",
        code: "VEHICLE_PLATE_EXISTS",
      });
    });

    const { vehicleApi } = await import("@/lib/api");

    await expect(
      vehicleApi.updateVehicle("v1", { licensePlate: "ABC999" }),
    ).rejects.toMatchObject({
      status: 409,
      message: "Ya existe un vehículo registrado con esa patente",
      code: "VEHICLE_PLATE_EXISTS",
    });

    // 409 is not in the retry statusCodes → refresh must NOT be triggered
    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(0);
  });

  // ── F-013: Photos ────────────────────────────────────────────────────────

  it("listPhotos sends ?signed=true and parses the photo array (F-013)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, [
        {
          id: "p1",
          vehicleId: "v1",
          key: "vehicles/v1/photos/p1.webp",
          caption: null,
          isPrimary: true,
          createdAt: "2026-09-10T00:00:00.000Z",
          url: "https://signed.example/p1",
          expiresAt: "2026-09-10T01:00:00.000Z",
        },
      ]);
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.listPhotos("v1");

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("p1");
    expect(result[0].isPrimary).toBe(true);
    expect(result[0].url).toBe("https://signed.example/p1");

    const photoCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1/photos"),
    );
    expect(photoCalls).toHaveLength(1);
    expect(photoCalls[0].method).toBe("GET");
    expect(photoCalls[0].url).toContain("signed=true");
  });

  it("getPhotoSignedUrl fetches an individual signed URL (F-013 visualización)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        url: "https://signed.example/p1-fresh",
        expiresAt: "2026-09-10T01:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.getPhotoSignedUrl("v1", "p1");

    expect(result.url).toBe("https://signed.example/p1-fresh");
    const call = capturedRequests.find((r) =>
      r.url.includes("vehicles/v1/photos/p1"),
    );
    expect(call).toBeDefined();
    expect(call!.method).toBe("GET");
    expect(call!.url).toContain("signed=true");
  });

  it("getDocumentSignedUrl fetches an individual signed URL (F-013 visualización)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        url: "https://signed.example/d1-fresh",
        expiresAt: "2026-09-10T01:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.getDocumentSignedUrl("v1", "d1");

    expect(result.url).toBe("https://signed.example/d1-fresh");
    const call = capturedRequests.find((r) =>
      r.url.includes("vehicles/v1/documents/d1"),
    );
    expect(call).toBeDefined();
    expect(call!.method).toBe("GET");
    expect(call!.url).toContain("signed=true");
  });

  it("getDocumentTypes fetches the static document type catalog", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, [
        { value: "VTV", label: "VTV — Verificación Técnica Vehicular" },
      ]);
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.getDocumentTypes();

    expect(result).toEqual([
      { value: "VTV", label: "VTV — Verificación Técnica Vehicular" },
    ]);
    const call = capturedRequests.find((r) =>
      r.url.includes("vehicles/documents/types"),
    );
    expect(call).toBeDefined();
    expect(call!.method).toBe("GET");
    // El catálogo es un endpoint plano, sin vehicleId ni signed query.
    expect(call!.url).not.toContain("signed=");
  });

  it("uploadPhoto POSTs a multipart form with the file field (F-013)", async () => {
    let body: FormData | string | undefined;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        const contentType = input.headers.get("content-type") ?? "";
        body = contentType.includes("multipart/form-data")
          ? await input.clone().formData()
          : await input.clone().text();
      } else if (init?.body instanceof FormData) {
        body = init.body;
      } else {
        body = init?.body as string | undefined;
      }
      return makeResponse(200, {
        id: "p2",
        vehicleId: "v1",
        key: "vehicles/v1/photos/p2.webp",
        caption: null,
        isPrimary: false,
        createdAt: "2026-09-10T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const file = new File(["dummy"], "photo.jpg", { type: "image/jpeg" });
    const result = await vehicleApi.uploadPhoto("v1", file);

    expect(result.id).toBe("p2");
    const photoCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1/photos"),
    );
    expect(photoCalls).toHaveLength(1);
    expect(photoCalls[0].method).toBe("POST");

    expect(body).toBeDefined();
    if (body instanceof FormData) {
      expect(body.get("file")).toBeTruthy();
    } else {
      expect(String(body)).toContain('name="file"');
    }
  });

  it("setPrimaryPhoto PATCHes the primary route (F-013)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        id: "p1",
        vehicleId: "v1",
        key: "k",
        caption: null,
        isPrimary: true,
        createdAt: "2026-09-10T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.setPrimaryPhoto("v1", "p1");

    expect(result.isPrimary).toBe(true);
    expect(capturedRequests[0].url).toContain("vehicles/v1/photos/p1/primary");
    expect(capturedRequests[0].method).toBe("PATCH");
  });

  it("deletePhoto DELETEs the photo route and resolves on empty body (F-013)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200);
    });

    const { vehicleApi } = await import("@/lib/api");
    await expect(vehicleApi.deletePhoto("v1", "p1")).resolves.toBeUndefined();

    expect(capturedRequests[0].url).toContain("vehicles/v1/photos/p1");
    expect(capturedRequests[0].method).toBe("DELETE");
  });

  it("maps uploadPhoto 403 to { status, message } (D-048)", async () => {
    fetchSpy.mockImplementation(async () =>
      makeResponse(403, { message: "Forbidden", code: "FORBIDDEN" }),
    );

    const { vehicleApi } = await import("@/lib/api");

    await expect(
      vehicleApi.uploadPhoto(
        "v1",
        new File(["x"], "a.jpg", { type: "image/jpeg" }),
      ),
    ).rejects.toMatchObject({
      status: 403,
      message: "Forbidden",
      code: "FORBIDDEN",
    });
  });

  // ── F-013: Documents ─────────────────────────────────────────────────────

  it("listDocuments sends ?signed=true and parses document URLs (F-013)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, [
        {
          id: "d1",
          vehicleId: "v1",
          key: "vehicles/v1/documents/d1.pdf",
          name: "Cédula verde",
          documentType: "Cédula",
          expiresAt: null,
          createdAt: "2026-09-10T00:00:00.000Z",
          updatedAt: "2026-09-10T00:00:00.000Z",
          url: "https://signed.example/d1",
          urlExpiresAt: "2026-09-10T01:00:00.000Z",
        },
      ]);
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.listDocuments("v1");

    expect(result[0].name).toBe("Cédula verde");
    expect(result[0].url).toBe("https://signed.example/d1");
    expect(capturedRequests[0].url).toContain("vehicles/v1/documents");
    expect(capturedRequests[0].url).toContain("signed=true");
  });

  it("uploadDocument POSTs multipart with file + metadata fields (F-013)", async () => {
    let body: FormData | string | undefined;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        const contentType = input.headers.get("content-type") ?? "";
        body = contentType.includes("multipart/form-data")
          ? await input.clone().formData()
          : await input.clone().text();
      } else if (init?.body instanceof FormData) {
        body = init.body;
      } else {
        body = init?.body as string | undefined;
      }
      return makeResponse(200, {
        id: "d2",
        vehicleId: "v1",
        key: "vehicles/v1/documents/d2.pdf",
        name: "Seguro",
        documentType: "Seguro",
        expiresAt: null,
        createdAt: "2026-09-10T00:00:00.000Z",
        updatedAt: "2026-09-10T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const file = new File(["dummy"], "seguro.pdf", { type: "application/pdf" });
    await vehicleApi.uploadDocument("v1", file, {
      name: "Seguro",
      documentType: "Seguro",
      expiresAt: "2027-01-01",
    });

    expect(capturedRequests[0].method).toBe("POST");
    expect(capturedRequests[0].url).toContain("vehicles/v1/documents");
    expect(body).toBeDefined();
    if (body instanceof FormData) {
      expect(body.get("file")).toBeTruthy();
      expect(body.get("name")).toBe("Seguro");
      expect(body.get("documentType")).toBe("Seguro");
      expect(body.get("expiresAt")).toBe("2027-01-01");
    } else {
      const text = String(body);
      expect(text).toContain('name="file"');
      expect(text).toContain('name="name"');
      expect(text).toContain("Seguro");
      expect(text).toContain('name="documentType"');
      expect(text).toContain("2027-01-01");
    }
  });

  it("updateDocument PATCHes metadata and parses the response (F-013)", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(200, {
        id: "d1",
        vehicleId: "v1",
        key: "k",
        name: "Seguro actualizado",
        documentType: "Seguro",
        expiresAt: null,
        createdAt: "2026-09-10T00:00:00.000Z",
        updatedAt: "2026-09-11T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.updateDocument("v1", "d1", {
      name: "Seguro actualizado",
    });

    expect(result.name).toBe("Seguro actualizado");
    expect(capturedRequests[0].url).toContain("vehicles/v1/documents/d1");
    expect(capturedRequests[0].method).toBe("PATCH");
    expect(requestBody).toEqual({ name: "Seguro actualizado" });
  });

  it("deleteDocument DELETEs and resolves on empty body (F-013)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200);
    });

    const { vehicleApi } = await import("@/lib/api");
    await expect(
      vehicleApi.deleteDocument("v1", "d1"),
    ).resolves.toBeUndefined();

    expect(capturedRequests[0].url).toContain("vehicles/v1/documents/d1");
    expect(capturedRequests[0].method).toBe("DELETE");
  });

  // ── F-013: Mileage ───────────────────────────────────────────────────────

  it("recordMileage POSTs { mileage, notes } (D-11 — source lo deriva el backend)", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(201, {
        id: "m1",
        vehicleId: "v1",
        mileage: 25000,
        source: "owner",
        notes: "Cambio de aceite",
        recordedAt: "2026-09-11T00:00:00.000Z",
        createdAt: "2026-09-11T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.recordMileage("v1", {
      mileage: 25000,
      notes: "Cambio de aceite",
    });

    expect(result.mileage).toBe(25000);
    expect(result.source).toBe("owner");
    expect(capturedRequests[0].url).toContain("vehicles/v1/mileage");
    expect(capturedRequests[0].method).toBe("POST");
    expect(requestBody).toEqual({
      mileage: 25000,
      notes: "Cambio de aceite",
    });
  });

  it("maps recordMileage 400 (non-monotonic) to { status, message } (RF-5)", async () => {
    fetchSpy.mockImplementation(async () =>
      makeResponse(400, {
        message: "Mileage must be greater than or equal to last recorded",
        code: "VALIDATION_ERROR",
      }),
    );

    const { vehicleApi } = await import("@/lib/api");

    await expect(
      vehicleApi.recordMileage("v1", { mileage: 1000 }),
    ).rejects.toMatchObject({
      status: 400,
      code: "VALIDATION_ERROR",
    });
  });

  // ── F-014: Vehicle history ───────────────────────────────────────────────

  it("getVehicleHistory GETs the history route and parses the 4-source paginated response (F-014 + 2-3)", async () => {
    const page = <T,>(data: T[]) => ({
      data,
      meta: {
        total: data.length,
        page: 1,
        limit: 20,
        totalPages: data.length > 0 ? 1 : 0,
      },
    });
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        transfers: page([
          {
            id: "t1",
            vehicleId: "v1",
            fromUser: { id: "u1", firstName: "Juan", lastName: "Perez" },
            toUser: { id: "u2", firstName: "Maria", lastName: "Lopez" },
            status: "completed",
            requestedAt: "2026-09-09T00:00:00.000Z",
            respondedAt: "2026-09-10T00:00:00.000Z",
            completedAt: "2026-09-10T00:00:00.000Z",
            expiresAt: null,
            notes: null,
            createdAt: "2026-09-09T00:00:00.000Z",
          },
        ]),
        mileages: page([]),
        ownerships: page([]),
        careEpisodes: page([
          {
            id: "e1",
            vehicleId: "v1",
            title: "Cambio de aceite",
            serviceDate: "2026-09-12T00:00:00.000Z",
            status: "delivered",
            source: "owner",
            verification: "unverified",
            mileageIn: 68500,
            customerNotes: null,
            checkedInAt: null,
            createdAt: "2026-09-12T10:00:00.000Z",
            workshop: null,
            workshopName: null,
          },
        ]),
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.getVehicleHistory("v1");

    expect(result.transfers.data).toHaveLength(1);
    expect(result.transfers.data[0].fromUser.firstName).toBe("Juan");
    expect(result.mileages.data).toEqual([]);
    expect(result.ownerships.data).toEqual([]);
    expect(result.careEpisodes.data).toHaveLength(1);
    expect(result.careEpisodes.data[0]).toMatchObject({
      id: "e1",
      source: "owner",
      verification: "unverified",
      workshopName: null,
    });

    const historyCalls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1/history"),
    );
    expect(historyCalls).toHaveLength(1);
    expect(historyCalls[0].method).toBe("GET");
    // Defaults del backend viajan explícitos en el query string.
    expect(historyCalls[0].url).toContain("page=1");
    expect(historyCalls[0].url).toContain("limit=20");
  });

  it("getVehicleHistory tolera la forma vieja (arrays planos) y la normaliza", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        transfers: [],
        mileages: [
          {
            id: "m1",
            vehicleId: "v1",
            mileage: 1000,
            source: "owner",
            notes: null,
            recordedAt: "2026-09-10T00:00:00.000Z",
            createdAt: "2026-09-10T00:00:00.000Z",
          },
        ],
        ownerships: [],
        careEpisodes: [],
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.getVehicleHistory("v1");

    // Fallback de transición: array plano → única página sintetizada.
    expect(result.mileages.data).toHaveLength(1);
    expect(result.mileages.meta).toEqual({
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    });
  });

  // ── Fase 4: transferencia por email o alias ──────────────────────────────

  it("transferVehicle POSTs el contrato congelado { recipient, notes, confirmation } (email)", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(201, {
        id: "t1",
        status: "pending",
        requestedAt: "2026-09-17T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.transferVehicle("v1", {
      recipient: { type: "email", value: "ana@test.com" },
      notes: "Entrega",
      confirmation: true,
    });

    expect(result.status).toBe("pending");
    const calls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1/transfer"),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("POST");
    expect(requestBody).toEqual({
      recipient: { type: "email", value: "ana@test.com" },
      notes: "Entrega",
      confirmation: true,
    });
  });

  it("transferVehicle envía recipient alias sin '@', omite notes vacío y exige confirmation", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(201, {
        id: "t2",
        status: "pending",
        requestedAt: "2026-09-17T00:00:00.000Z",
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    await vehicleApi.transferVehicle("v2", {
      recipient: { type: "alias", value: "juan" },
      confirmation: true,
    });

    expect(requestBody).toEqual({
      recipient: { type: "alias", value: "juan" },
      confirmation: true,
    });
    const calls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v2/transfer"),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("POST");
  });

  it("previewTransferRecipient POSTs { recipient } a /transfer/preview y devuelve el resumen", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(200, {
        recipient: {
          id: "u-maria",
          firstName: "María",
          lastName: "Pérez",
          alias: "maria-p",
        },
        vehicle: {
          id: "v1",
          name: "Honda Civic",
          licensePlate: "AB029JW",
          manufactureYear: 2017,
          modelYear: 2018,
          color: "Rojo",
        },
      });
    });

    const { vehicleApi } = await import("@/lib/api");
    const result = await vehicleApi.previewTransferRecipient("v1", {
      recipient: { type: "alias", value: "maria-p" },
    });

    expect(result.recipient).toEqual({
      id: "u-maria",
      firstName: "María",
      lastName: "Pérez",
      alias: "maria-p",
    });
    expect(result.vehicle.licensePlate).toBe("AB029JW");
    // No viaja `confirmation`: el preview no crea nada.
    expect(requestBody).toEqual({
      recipient: { type: "alias", value: "maria-p" },
    });
    const calls = capturedRequests.filter((r) =>
      r.url.includes("vehicles/v1/transfer/preview"),
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe("POST");
  });
});

// ── Iteración 2-2: owner service + verification (spec 2-2 §7) ───────────────

/**
 * Nuevos contratos de la iteración 2-2:
 * - `POST /api/care-episodes/owner` (RF-1) — body del propietario, XOR taller.
 * - `GET /api/care-episodes/verifications` (RF-4) — cola del taller.
 * - `POST /api/care-episodes/:id/verify` (RF-5) — confirmar.
 * - `GET /api/workshops/search?q=` (RF-3) — búsqueda pública de talleres.
 */
describe("API client — iteración 2-2 (owner service + verification)", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let capturedRequests: Array<{ url: string; method: string }>;

  beforeEach(() => {
    capturedRequests = [];
    vi.resetModules();

    fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, { data: "ok" });
    });

    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("createOwnerCareEpisode POSTs the exact body to /care-episodes/owner", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(201, {
        id: "e1",
        vehicleId: "v1",
        workshopId: "w1",
        branchId: null,
        status: "delivered",
        source: "owner",
        verification: "unverified",
        title: "Cambio de aceite",
        serviceDate: "2026-06-15T00:00:00.000Z",
        mileageIn: 18500,
        notes: null,
        checkedInAt: null,
        createdAt: "2026-09-11T00:00:00.000Z",
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.createOwnerCareEpisode({
      vehicleId: "v1",
      title: "Cambio de aceite",
      serviceDate: "2026-06-15",
      workshopId: "w1",
      mileageIn: 18500,
      notes: "Aceite 5W30",
    });

    expect(result.source).toBe("owner");
    expect(result.verification).toBe("unverified");

    const ownerCalls = capturedRequests.filter((r) =>
      r.url.includes("care-episodes/owner"),
    );
    expect(ownerCalls).toHaveLength(1);
    expect(ownerCalls[0].method).toBe("POST");
    expect(requestBody).toEqual({
      vehicleId: "v1",
      title: "Cambio de aceite",
      serviceDate: "2026-06-15",
      workshopId: "w1",
      mileageIn: 18500,
      notes: "Aceite 5W30",
    });
  });

  it("createOwnerCareEpisode forwards workshopName when the owner chose free text (XOR)", async () => {
    let requestBody: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = JSON.parse(await input.clone().text());
      } else if (init?.body) {
        requestBody = JSON.parse(String(init.body));
      }
      return makeResponse(201, {
        id: "e2",
        vehicleId: "v1",
        workshopId: null,
        branchId: null,
        status: "delivered",
        source: "owner",
        verification: "unverified",
        title: "Cambio de aceite",
        serviceDate: "2026-06-10T00:00:00.000Z",
        mileageIn: null,
        notes: null,
        checkedInAt: null,
        createdAt: "2026-09-11T00:00:00.000Z",
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    await careEpisodeApi.createOwnerCareEpisode({
      vehicleId: "v1",
      title: "Cambio de aceite",
      serviceDate: "2026-06-10",
      workshopName: "Taller de la esquina",
    });

    expect(requestBody).toEqual({
      vehicleId: "v1",
      title: "Cambio de aceite",
      serviceDate: "2026-06-10",
      workshopName: "Taller de la esquina",
    });
    expect(requestBody).not.toHaveProperty("workshopId");
  });

  it("getCareEpisodeVerifications GETs /care-episodes/verifications and parses the queue", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, [
        {
          id: "e1",
          title: "Cambio de aceite",
          serviceDate: "2026-06-15T00:00:00.000Z",
          mileageIn: 18500,
          notes: "Aceite 5W30",
          vehicle: {
            licensePlate: "ABC123",
            brand: "Chevrolet",
            model: "Onix",
            version: "LT",
            manufactureYear: 2024,
          },
          owner: { firstName: "Pedro", lastName: "Gómez" },
        },
      ]);
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.getCareEpisodeVerifications();

    expect(result).toHaveLength(1);
    expect(result[0].vehicle.licensePlate).toBe("ABC123");
    expect(result[0].owner.firstName).toBe("Pedro");
    expect(result[0].mileageIn).toBe(18500);

    const queueCalls = capturedRequests.filter((r) =>
      r.url.includes("care-episodes/verifications"),
    );
    expect(queueCalls).toHaveLength(1);
    expect(queueCalls[0].method).toBe("GET");
  });

  it("listCareEpisodes envía signed=true solo cuando se pide (D-213)", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        data: [
          {
            id: "e1",
            vehicleId: "v1",
            title: "Cambio de aceite",
            status: "delivered",
            source: "owner",
            verification: "unverified",
            canonicalDate: "2026-11-26T12:00:00.000Z",
            canonicalDateOnly: "2026-11-26",
            mileageIn: 120000,
            vehicle: {
              licensePlate: "AB123CD",
              brand: "Ford",
              model: "Mustang",
              manufactureYear: 2020,
              primaryPhoto: {
                url: "https://signed.example/main.webp",
                expiresAt: "2026-11-28T05:03:13.388Z",
              },
            },
          },
        ],
        meta: { total: 1, page: 1, limit: 5, totalPages: 1 },
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const signed = await careEpisodeApi.listCareEpisodes({
      page: 1,
      limit: 5,
      signed: true,
    });
    await careEpisodeApi.listCareEpisodes({ page: 1, limit: 5 });

    expect(signed.data[0].vehicle.primaryPhoto?.url).toBe(
      "https://signed.example/main.webp",
    );

    const listCalls = capturedRequests.filter((r) =>
      r.url.includes("/care-episodes?"),
    );
    expect(listCalls).toHaveLength(2);
    expect(listCalls[0].url).toContain("signed=true");
    expect(listCalls[1].url).not.toContain("signed=");
  });

  it("verifyCareEpisode POSTs to /care-episodes/:id/verify", async () => {
    let requestBody: string | null = null;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (init?.body) requestBody = String(init.body);
      return makeResponse(200, {
        id: "e1",
        vehicleId: "v1",
        workshopId: "w1",
        branchId: null,
        status: "delivered",
        source: "owner",
        verification: "verified",
        verifiedAt: "2026-09-11T15:00:00.000Z",
        checkedInAt: null,
        createdAt: "2026-09-11T10:00:00.000Z",
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.verifyCareEpisode("e1");

    expect(result.verification).toBe("verified");
    const verifyCalls = capturedRequests.filter((r) =>
      r.url.includes("care-episodes/e1/verify"),
    );
    expect(verifyCalls).toHaveLength(1);
    expect(verifyCalls[0].method).toBe("POST");
    expect(requestBody).toBeNull(); // sin body: la confirmación no envía payload
  });

  it("maps verifyCareEpisode 409 to { status, message, code } without refresh", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(409, {
        message: "Care episode already verified by another workshop",
        code: "CARE_EPISODE_ALREADY_VERIFIED",
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");

    await expect(careEpisodeApi.verifyCareEpisode("e1")).rejects.toMatchObject({
      status: 409,
      code: "CARE_EPISODE_ALREADY_VERIFIED",
    });

    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(0);
  });

  it("rejectCareEpisode POSTs the reason body to /care-episodes/:id/reject", async () => {
    let requestBody: string | null = null;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = String(await input.clone().text());
      } else if (init?.body) {
        requestBody = String(init.body);
      }
      return makeResponse(200, {
        id: "e1",
        verification: "rejected",
        rejectedByMemberId: "m1",
        rejectedAt: "2026-09-11T15:00:00.000Z",
        rejectionReason: "No consta en nuestros registros",
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.rejectCareEpisode(
      "e1",
      "No consta en nuestros registros",
    );

    expect(result.verification).toBe("rejected");
    expect(result.rejectionReason).toBe("No consta en nuestros registros");

    const rejectCalls = capturedRequests.filter((r) =>
      r.url.includes("care-episodes/e1/reject"),
    );
    expect(rejectCalls).toHaveLength(1);
    expect(rejectCalls[0].method).toBe("POST");
    expect(JSON.parse(requestBody ?? "null")).toEqual({
      reason: "No consta en nuestros registros",
    });
  });

  it("rejectCareEpisode sin motivo envía { reason: undefined } (serializa a {})", async () => {
    let requestBody: string | null = null;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = String(await input.clone().text());
      } else if (init?.body) {
        requestBody = String(init.body);
      }
      return makeResponse(200, {
        id: "e1",
        verification: "rejected",
        rejectedByMemberId: "m1",
        rejectedAt: "2026-09-11T15:00:00.000Z",
        rejectionReason: null,
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.rejectCareEpisode("e1");

    expect(result.verification).toBe("rejected");
    expect(result.rejectionReason).toBeNull();

    const rejectCalls = capturedRequests.filter((r) =>
      r.url.includes("care-episodes/e1/reject"),
    );
    expect(rejectCalls).toHaveLength(1);
    expect(rejectCalls[0].method).toBe("POST");
    expect(JSON.parse(requestBody ?? "null")).toEqual({});
  });

  it("closeCareEpisode POSTs the exact body to /care-episodes/:id/close", async () => {
    let requestBody: string | null = null;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = String(await input.clone().text());
      } else if (init?.body) {
        requestBody = String(init.body);
      }
      return makeResponse(200, {
        data: {
          id: "e1",
          status: "delivered",
          closedAt: "2026-11-17T12:00:00.000Z",
          mileageOut: 45500,
          mileageOutUnreadable: false,
          mileageOutlier: false,
        },
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.closeCareEpisode("e1", {
      mileageOut: 45500,
      closeNotes: "Cambio de aceite y filtro, frenos revisados.",
    });

    expect(result.data.status).toBe("delivered");
    expect(result.data.mileageOut).toBe(45500);
    expect(result.data.mileageOutlier).toBe(false);

    const closeCalls = capturedRequests.filter((r) =>
      r.url.includes("care-episodes/e1/close"),
    );
    expect(closeCalls).toHaveLength(1);
    expect(closeCalls[0].method).toBe("POST");
    // Body EXACTO: ni serviceTypeIds ni campos derivados del contexto.
    expect(JSON.parse(requestBody ?? "null")).toEqual({
      mileageOut: 45500,
      closeNotes: "Cambio de aceite y filtro, frenos revisados.",
    });
  });

  it("closeCareEpisode envía la excepción 'no legible' y expone mileageOutlier", async () => {
    let requestBody: string | null = null;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (input instanceof Request) {
        requestBody = String(await input.clone().text());
      } else if (init?.body) {
        requestBody = String(init.body);
      }
      return makeResponse(200, {
        data: {
          id: "e1",
          status: "delivered",
          closedAt: "2026-11-17T15:00:00.000Z",
          mileageOut: null,
          mileageOutUnreadable: true,
          mileageOutlier: true,
        },
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");
    const result = await careEpisodeApi.closeCareEpisode("e1", {
      mileageOutUnreadable: true,
      mileageOutUnreadableReason: "Tablero sin display",
      closeNotes: "Se reemplazó el tablero, odómetro no legible al egreso.",
    });

    expect(result.data.mileageOutUnreadable).toBe(true);
    expect(result.data.mileageOutlier).toBe(true);
    expect(JSON.parse(requestBody ?? "null")).toEqual({
      mileageOutUnreadable: true,
      mileageOutUnreadableReason: "Tablero sin display",
      closeNotes: "Se reemplazó el tablero, odómetro no legible al egreso.",
    });
  });

  it("maps closeCareEpisode 409 to { status, message, code } without refresh", async () => {
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(409, {
        message: "La atención ya fue cerrada",
        code: "CARE_EPISODE_ALREADY_CLOSED",
      });
    });

    const { careEpisodeApi } = await import("@/lib/api");

    await expect(
      careEpisodeApi.closeCareEpisode("e1", {
        mileageOut: 45500,
        closeNotes: "Cambio de aceite y filtro, frenos revisados.",
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: "CARE_EPISODE_ALREADY_CLOSED",
    });

    const refreshCalls = capturedRequests.filter((r) =>
      r.url.includes("auth/refresh"),
    );
    expect(refreshCalls).toHaveLength(0);
  });

  it("searchWorkshops sends q as a query param (RF-3)", async () => {
    let requestBody: string | null = null;
    fetchSpy.mockImplementation(async (input, init) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      if (init?.body) requestBody = String(init.body);
      return makeResponse(200, [
        {
          id: "w1",
          name: "Lubricentro Central",
          logoUrl: null,
          city: "Córdoba",
        },
      ]);
    });

    const { workshopApi } = await import("@/lib/api");
    const result = await workshopApi.searchWorkshops("Lubricentro");

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Lubricentro Central");

    const searchCalls = capturedRequests.filter((r) =>
      r.url.includes("workshops/search"),
    );
    expect(searchCalls).toHaveLength(1);
    expect(searchCalls[0].method).toBe("GET");
    expect(searchCalls[0].url).toContain("q=Lubricentro");
    expect(requestBody).toBeNull();
  });

  it("searchWorkshops maps a 429 rate-limit to { status, message }", async () => {
    fetchSpy.mockImplementation(async () =>
      makeResponse(429, { message: "ThrottlerException: Too Many Requests" }),
    );

    const { workshopApi } = await import("@/lib/api");

    await expect(
      workshopApi.searchWorkshops("Lubricentro"),
    ).rejects.toMatchObject({
      status: 429,
    });
  });
});

// ── Regresión ERR_ALPN_NEGOTIATION_FAILED: uploads sin streaming ─────────────

/**
 * Los dos endpoints de subida de evidencia (`uploadAttachment` y
 * `createOwnerCareEpisodeWithFiles`) NO deben aceptar un callback de progreso.
 *
 * Motivo: en ky, `onUploadProgress` reemplaza el body por un ReadableStream con
 * `duplex: 'half'`, y Chromium solo permite streaming request bodies sobre
 * HTTP/2 o HTTP/3 — sobre HTTP/1.1 la request falla con
 * `net::ERR_ALPN_NEGOTIATION_FAILED`. El body debe viajar buffered (FormData).
 *
 * Nota (verificado contra ky 2.1.0 en node_modules): ky SIEMPRE marca
 * `duplex: 'half'` en el Request, aun sin progress, así que la única señal
 * fiable del problema es la ausencia del parámetro de progreso. Estos tests lo
 * protegen de forma estructural (aridad) y funcional (el multipart sigue
 * enviándose bien).
 */
describe("API client — uploads sin streaming (ERR_ALPN_NEGOTIATION_FAILED)", () => {
  let fetchSpy: ReturnType<typeof vi.fn>;
  let capturedRequests: Array<{ url: string; method: string }>;

  beforeEach(() => {
    capturedRequests = [];
    vi.resetModules();

    fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const { url, method } = extractFetchInfo(input, init);
      capturedRequests.push({ url, method });
      return makeResponse(200, {
        id: "e1",
        attachments: [],
        attachmentCount: 0,
      });
    });

    vi.stubGlobal("fetch", fetchSpy);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("uploadAttachment declara 2 parámetros (id, dto): sin callback de progreso", async () => {
    const { careEpisodeApi } = await import("@/lib/api");
    // Si alguien reintroduce `onProgress`, la aridad sube y este test falla.
    expect(careEpisodeApi.uploadAttachment.length).toBe(2);
  });

  it("createOwnerCareEpisodeWithFiles declara 3 parámetros: sin callback de progreso", async () => {
    const { careEpisodeApi } = await import("@/lib/api");
    expect(careEpisodeApi.createOwnerCareEpisodeWithFiles.length).toBe(3);
  });

  it("uploadAttachment sigue enviando el multipart (files + phase)", async () => {
    const { careEpisodeApi } = await import("@/lib/api");
    const file = new File(["a"], "evidencia.jpg", { type: "image/jpeg" });

    await careEpisodeApi.uploadAttachment("e1", {
      file,
      phase: "after",
      caption: "Frente",
    });

    expect(capturedRequests).toHaveLength(1);
    expect(capturedRequests[0].method).toBe("POST");
    expect(capturedRequests[0].url).toContain("care-episodes/e1/attachments");
  });

  it("createOwnerCareEpisodeWithFiles sigue enviando el multipart a /care-episodes/owner", async () => {
    const { careEpisodeApi } = await import("@/lib/api");
    const file = new File(["a"], "evidencia.jpg", { type: "image/jpeg" });

    await careEpisodeApi.createOwnerCareEpisodeWithFiles(
      {
        vehicleId: "v1",
        title: "Cambio de aceite",
        serviceDate: "2026-06-15",
      },
      [file],
    );

    expect(capturedRequests).toHaveLength(1);
    expect(capturedRequests[0].method).toBe("POST");
    expect(capturedRequests[0].url).toContain("care-episodes/owner");
  });
});
