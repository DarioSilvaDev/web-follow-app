/**
 * Contrato de `resolveApiBaseUrl`: la API nunca apunta en silencio a
 * localhost en producción y siempre se normaliza sin barra final.
 */
import { describe, it, expect } from "vitest";
import { resolveApiBaseUrl } from "@/lib/api-url";

describe("resolveApiBaseUrl", () => {
  it("usa la URL absoluta configurada y le quita la barra final", () => {
    expect(resolveApiBaseUrl("https://api.example.com/api", "production")).toBe(
      "https://api.example.com/api",
    );
    expect(resolveApiBaseUrl("https://api.example.com/api/", "production")).toBe(
      "https://api.example.com/api",
    );
    expect(resolveApiBaseUrl("http://localhost:3001/api///", "development")).toBe(
      "http://localhost:3001/api",
    );
  });

  it("acepta un path root-relative (/api, el usado con el rewrite de Next)", () => {
    expect(resolveApiBaseUrl("/api", "production")).toBe("/api");
    expect(resolveApiBaseUrl("/api/", "production")).toBe("/api");
  });

  it("en producción SIN URL falla explícitamente (no cae a localhost)", () => {
    expect(() => resolveApiBaseUrl(undefined, "production")).toThrow(
      /NEXT_PUBLIC_API_URL es obligatoria/,
    );
    expect(() => resolveApiBaseUrl("   ", "production")).toThrow(
      /NEXT_PUBLIC_API_URL es obligatoria/,
    );
  });

  it("en dev/test sin URL usa el fallback local", () => {
    expect(resolveApiBaseUrl(undefined, "development")).toBe(
      "http://localhost:3001/api",
    );
    expect(resolveApiBaseUrl(undefined, "test")).toBe(
      "http://localhost:3001/api",
    );
  });

  it("rechaza valores inválidos, protocol-relative o protocolo no http(s)", () => {
    expect(() => resolveApiBaseUrl("no-es-una-url", "development")).toThrow(
      /inválida/,
    );
    expect(() => resolveApiBaseUrl("//api.example.com", "development")).toThrow(
      /inválida/,
    );
    expect(() =>
      resolveApiBaseUrl("ftp://api.example.com", "development"),
    ).toThrow(/protocolo debe ser http\(s\)/);
  });
});
