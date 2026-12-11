import { NextRequest, NextResponse } from "next/server";

// ---------------------------------------------------------------------------
// Route protection proxy (Next.js 16 — replaces middleware.ts)
//
// Edge-only cookie check. Does NOT validate JWT — that's backend's job.
// This is purely navigation UX protection (D-001, RF-5).
// ---------------------------------------------------------------------------

// Fase 1 (D-078): /transferencias es ruta protegida (panel de transferencias).
// Milestone consignación: /dealerships (rutas del módulo, D-102); /escaneo es
// deuda conocida del escáner QR (Fase 3 / D-090) — un usuario sin sesión no
// debe poder escanear.
// Onboarding administrado de concesionaria: /admin (workspace admin) queda
// protegido; /invitations/[token] NO se agrega — el wizard público debe
// permanecer accesible sin sesión.
const protectedRoutes = [
  "/dashboard",
  "/profile",
  "/vehicles",
  "/atenciones",
  "/transferencias",
  "/dealerships",
  "/reclamos",
  "/workshops",
  "/escaneo",
  "/admin",
];
const authRoutes = ["/login", "/register"];

function isProtectedRoute(pathname: string): boolean {
  return protectedRoutes.some(
    (route) => pathname === route || pathname.startsWith(route + "/"),
  );
}

function isAuthRoute(pathname: string): boolean {
  return authRoutes.some(
    (route) => pathname === route || pathname.startsWith(route + "/"),
  );
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasAccessToken = request.cookies.has("access_token");
  // La cookie de refresh puede recuperar la sesión: el backend responde
  // ACCESS_TOKEN_EXPIRED (no AUTH_REQUIRED) cuando falta el access token pero
  // hay refresh cookie, y el cliente hace POST /auth/refresh al bootstrapear.
  // Redirigir acá antes de ese intento mostraba /login con la sesión sana.
  const canBootstrapSession =
    hasAccessToken || request.cookies.has("refresh_token");

  // Protected routes: sin access token ni forma de refrescar → /login?next=<path>
  if (isProtectedRoute(pathname) && !canBootstrapSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Auth routes (/login, /register): has cookie → redirect to /dashboard.
  // Solo access_token: redirigir con un refresh token posiblemente vencido
  // devolvería al usuario a /login desde el layout (sin cookie nueva) y
  // rebotaría en cada recarga.
  if (isAuthRoute(pathname) && hasAccessToken) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all paths except:
     * - api routes
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - public files
     */
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
