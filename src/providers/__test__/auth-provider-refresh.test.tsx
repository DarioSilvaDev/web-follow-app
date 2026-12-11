/**
 * AuthProvider + cliente API REAL: bootstrap de sesión con access_token
 * vencido/borrado.
 *
 * Regresión del redirect prematuro a /login: cuando GET /auth/me responde 401
 * recuperable (ACCESS_TOKEN_EXPIRED), `lib/api.ts` hace POST /auth/refresh y
 * reintenta; la sesión resultante es sana y el layout protegido NO debe ver un
 * estado "unauthenticated" transitorio. Si el refresh falla, la sesión sí
 * queda en "unauthenticated" (el layout redirige a /login).
 *
 * A diferencia de auth-provider.test.tsx (mockea `@/lib/api`), acá se stubea
 * `fetch` para ejercitar el flujo completo 401 → refresh → retry.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/providers/auth-provider";
import { useAuth } from "@/hooks/use-auth";
import { clearWorkshop } from "@/lib/active-context";
import type { SessionUser } from "@/types/auth";

function makeResponse(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function extractFetchInfo(
  input: RequestInfo | URL,
  init?: RequestInit,
): { url: string; method: string } {
  if (input instanceof Request) {
    return { url: input.url, method: input.method };
  }
  if (input instanceof URL) {
    return { url: input.href, method: init?.method ?? "GET" };
  }
  return { url: input, method: init?.method ?? "GET" };
}

const mockUser: SessionUser = {
  id: "u1",
  email: "u@example.com",
  firstName: "U",
  lastName: "One",
  alias: null,
  avatarUrl: null,
  language: "es",
  status: "ACTIVE",
  isVehicleOwner: true,
  phone: null,
  roles: [],
  workshopMemberships: [],
  dealershipMemberships: [],
};

let observedStatuses: string[];

function StatusProbe() {
  const { status, isSessionError } = useAuth();
  observedStatuses.push(status);
  return (
    <p data-testid="status">
      {status}
      {isSessionError ? " (error)" : ""}
    </p>
  );
}

function renderProvider() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity, retryDelay: 0 },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <StatusProbe />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

describe("AuthProvider — refresh del access_token vencido", () => {
  beforeEach(() => {
    observedStatuses = [];
  });

  afterEach(() => {
    clearWorkshop();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("un 401 transitorio recuperado por refresh NO expone 'unauthenticated'", async () => {
    let meCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url, method } = extractFetchInfo(input, init);
        if (url.includes("auth/refresh")) {
          expect(method).toBe("POST");
          return makeResponse(201, { success: true });
        }
        meCalls++;
        if (meCalls === 1) {
          return makeResponse(401, {
            message: "El token de acceso expiró o es inválido",
            code: "ACCESS_TOKEN_EXPIRED",
          });
        }
        return makeResponse(200, mockUser);
      }),
    );

    renderProvider();

    expect(await screen.findByText("authenticated")).toBeInTheDocument();
    expect(observedStatuses).not.toContain("unauthenticated");
  });

  it("si el refresh falla la sesión queda 'unauthenticated' (redirige a /login)", async () => {
    let meCalls = 0;
    let refreshCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const { url } = extractFetchInfo(input, init);
        if (url.includes("auth/refresh")) {
          refreshCalls++;
          return makeResponse(401, { message: "refresh token inválido" });
        }
        meCalls++;
        return makeResponse(401, {
          message: "El token de acceso expiró o es inválido",
          code: "ACCESS_TOKEN_EXPIRED",
        });
      }),
    );

    renderProvider();

    await waitFor(
      () => {
        expect(screen.getByTestId("status")).toHaveTextContent(
          "unauthenticated (error)",
        );
      },
      { timeout: 10_000 },
    );

    // Un 401 definitivo NO se reintenta a nivel query (lib/api.ts ya hizo el
    // único intento de refresh): 1 GET /auth/me + 1 POST /auth/refresh.
    expect(meCalls).toBe(1);
    expect(refreshCalls).toBe(1);
  });
});
