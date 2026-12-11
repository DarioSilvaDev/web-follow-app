/**
 * `sessionQueryOptions().retry` — política de reintento de la query de sesión.
 *
 * lib/api.ts ya maneja refresh/retry del 401; la query solo debe reintentar
 * errores transitorios de red. El chequeo de 4xx debe reconocer las DOS formas
 * de error que circulan: el ApiError mapeado por toApiError (`{ status }`) y el
 * HTTPError crudo de ky (`response.status`).
 */
import { describe, it, expect } from "vitest";
import { HTTPError } from "ky";
import { sessionQueryOptions } from "@/hooks/use-session-query";

const retry = sessionQueryOptions().retry as (
  failureCount: number,
  error: unknown,
) => boolean;

function httpError(status: number) {
  return new HTTPError(
    new Response("{}", { status }),
    new Request("http://localhost/api/x"),
    {} as never,
  );
}

describe("sessionQueryOptions.retry", () => {
  it("NO reintenta un 401 mapeado ({ status } top-level)", () => {
    expect(retry(0, { status: 401, message: "expiró" })).toBe(false);
  });

  it("NO reintenta un 4xx en forma HTTPError cruda (response.status)", () => {
    expect(retry(0, httpError(401))).toBe(false);
    expect(retry(0, httpError(403))).toBe(false);
  });

  it("reintenta UNA vez errores sin status (red)", () => {
    expect(retry(0, new TypeError("Failed to fetch"))).toBe(true);
    expect(retry(1, new TypeError("Failed to fetch"))).toBe(false);
  });

  it("no reintenta errores no-HTTP sin status infinitamente", () => {
    expect(retry(5, {})).toBe(false);
  });
});
