import { describe, expect, it } from "vitest";
import { resolveRoutePermission } from "@/lib/route-permissions";

describe("resolveRoutePermission", () => {
  it("elige la regla más específica (nueva sobre listado)", () => {
    expect(resolveRoutePermission("/atenciones/nueva")?.permission).toBe("care-episode.create");
    expect(resolveRoutePermission("/atenciones/verificaciones")?.permission).toBe("care-episode.verify");
    expect(resolveRoutePermission("/atenciones")?.permission).toBe("care-episode.list");
  });

  it("elige admin/permissions sobre el gate general de /admin", () => {
    expect(resolveRoutePermission("/admin/permissions/abc")?.permission).toBe("admin.permissions.list");
    expect(resolveRoutePermission("/admin")?.permission).toBe("admin.dashboard");
  });

  it("rutas sin regla son fail-open", () => {
    expect(resolveRoutePermission("/dashboard")).toBeNull();
    expect(resolveRoutePermission("/403")).toBeNull();
    expect(resolveRoutePermission("/vehicles/123")).toBeNull();
  });

  it("tolera trailing slash y query", () => {
    expect(resolveRoutePermission("/atenciones/nueva/?foo=1")?.permission).toBe("care-episode.create");
  });
});
