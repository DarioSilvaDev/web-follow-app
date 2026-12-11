/**
 * Interceptor global de 403: el cliente HTTP emite el evento que consume
 * `SessionGuardProvider` (aviso + revalidación de la sesión).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { subscribeForbidden } from "@/lib/session-events";

function forbidden() {
  return new Response(JSON.stringify({ statusCode: 403, message: "Forbidden" }), {
    status: 403,
    headers: { "Content-Type": "application/json" },
  });
}

describe("API client — interceptor 403", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => forbidden()));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("emite forbidden para un endpoint protegido", async () => {
    const paths: string[] = [];
    const unsubscribe = subscribeForbidden((event) => paths.push(event.path));

    await expect(api.get("vehicles")).rejects.toBeDefined();
    expect(paths).toContain("vehicles");

    unsubscribe();
  });

  it("NO emite para auth/* (evita loop con /auth/me)", async () => {
    const paths: string[] = [];
    const unsubscribe = subscribeForbidden((event) => paths.push(event.path));

    await expect(api.get("auth/me")).rejects.toBeDefined();
    expect(paths).toEqual([]);

    unsubscribe();
  });

  it("NO emite para APIs públicas", async () => {
    const paths: string[] = [];
    const unsubscribe = subscribeForbidden((event) => paths.push(event.path));

    await expect(api.get("vehicle-claims/public/bootstrap")).rejects.toBeDefined();
    expect(paths).toEqual([]);

    unsubscribe();
  });
});
