# Plan de unificación de sesión (frontend)

> Estado: **EJECUTADO** (P1 cerrado). La API pública de `AuthProvider` se
> mantiene; la query `["session"]` es la única caché de identidad. Desvíos
> respecto del diseño original, documentados abajo: `clearSession()` no remueve
> la entrada activa (dispararía un GET /auth/me post-logout) y se agregó
> `isSessionError` al contexto (aditivo) para que `useSessionPermissions` no
> necesite un segundo observer.

## Resultado de la ejecución

- `src/hooks/use-session-query.ts` (nuevo): `sessionQueryKey` +
  `sessionQueryOptions()`; los 4xx no se reintentan (el 401 ya lo maneja
  `lib/api.ts`).
- `AuthProvider` es una fachada de esa query: `status` derivado, `loadSession`/
  `refreshSession` = `fetchQuery` con `staleTime 0`, `clearSession` =
  `setQueryData(null)` + reset del contexto activo.
- `useSessionPermissions` consume `useAuth()` (sin `initialData` ni query
  propia); `refresh` delega en `refreshSession`.
- `SessionGuardProvider` invalida todo salvo `["session"]` después del refresh;
  `useUpdateWorkshopRole` ya no invalida `["session"]` (solo `refreshSession`).
- Tests: `auth-provider.test.tsx` con `QueryClientProvider` + casos de fetch
  único compartido y logout. Verificación final: tsc, ESLint, 93 archivos /
  1020 tests y `npm run build` en verde.

## 1. Estado actual: tres fuentes de sesión

| # | Fuente | Archivo | Qué aporta |
|---|---|---|---|
| 1 | `AuthProvider` (React Context) | `src/providers/auth-provider.tsx` | `status` + `user` (`GET /auth/me` al montar), `loadSession`, `refreshSession`, `clearSession` |
| 2 | Query `["session"]` | `src/hooks/use-session-permissions.ts` | Segunda copia de `SessionUser`, sembrada con `initialData: authUser` (one-shot), `staleTime` 5 min, `gcTime` 10 min |
| 3 | Cookie `access_token` | `src/proxy.ts` | Solo guard de navegación edge (no valida JWT, no da identidad) |

Consumidores relevantes: shell del dashboard (`useAuth` + `useSessionPermissions`),
`PermissionGate` / `RequirePermission` / `Can`, `SessionGuardProvider`,
`useWorkshopRoleMutations`, login, perfil, invitaciones, tour de onboarding.

La cookie (3) **no es una fuente de identidad**: se mantiene tal cual. La
unificación aplica a (1) y (2).

## 2. Escenarios de drift verificables hoy

1. **`refreshSession()` no actualiza `["session"]`.** Tras guardar el alias o el
   perfil (`profile/page.tsx`, `personal-info-card.tsx`), el contexto de
   `useAuth` se actualiza pero la query cacheada puede seguir con permisos viejos
   hasta que algo la invalide.
2. **`useSessionPermissions().refresh()` no actualiza `AuthProvider`.** El
   sidebar y el menú de cuenta (que leen `useAuth().user`) quedan stale aunque
   los gates de permiso ya tengan datos nuevos.
3. **`clearSession()` no limpia `["session"]`.** En logout, la query puede
   sobrevivir hasta `gcTime` (10 min) y ser reutilizada por el próximo login
   dentro de la misma pestaña (el `initialData` no aplica si ya hay data).
4. **`initialData` es one-shot.** Solo siembra el primer observer; cualquier
   cambio posterior en `AuthProvider` no se propaga a la query (y viceversa).
5. **Doble roundtrip en un 403.** `SessionGuardProvider` llama
   `refreshSession()` (AuthProvider) y además `invalidateQueries()`; ambas cosas
   terminan pegando a `/auth/me` por caminos distintos. Igual se duplica en
   `useWorkshopRoleMutations` (`refreshSession()` + invalidate de `["session"]`).

## 3. Diseño objetivo (propuesto)

**Una sola identidad cacheada: TanStack Query `["session"]`.**

```
GET /auth/me ──► useQuery(["session"]) ──► AuthProvider (facade)
                        │                        │
                        ├── useSessionPermissions (sin query propia)
                        ├── PermissionGate / Can / RequirePermission
                        └── SessionGuard / mutaciones admin (invalidan)
proxy.ts (cookie) = solo navegación, NUNCA identidad
```

- `AuthProvider` pasa a ser una fachada sobre `useQuery(["session"])`:
  - `status`: `isPending → "loading"`, `data → "authenticated"`,
    `error | null → "unauthenticated"`.
  - `refreshSession()` / `loadSession()`: `query.refetch()` (RQ dedupe requests).
  - `clearSession()`: `queryClient.setQueryData(["session"], null)` +
    `removeQueries(["session"])` + `clearActiveContext()`.
- `useSessionPermissions` deja de crear su propia query: consume el mismo
  `["session"]` (o directamente `useAuth()`), sin `initialData`.
- La cookie del proxy queda documentada como navegación solamente.
- El refresh de cookies en `lib/api.ts` (401 → `POST /auth/refresh` → retry) no
  cambia: cuando `SessionGuardProvider` invalida `["session"]` después, la
  identidad se re-sincroniza sola.

## 4. Fases de implementación

| Fase | Cambio | Archivos |
|---|---|---|
| 0 | **Decisión**: confirmar que `AuthProvider` sobrevive como fachada pública (mismo `AuthContextValue`) y que la query es la única cache de identidad | este doc |
| 1 | Crear `src/hooks/use-session-query.ts` con `sessionQueryOptions` (`queryKey`, `queryFn: authApi.me`, `staleTime`, `gcTime`, `retry`) | hook nuevo |
| 2 | Reescribir `AuthProvider` sobre el hook manteniendo la API pública (`status`, `user`, `refreshSession`, `loadSession`, `clearSession`) | `providers/auth-provider.tsx` |
| 3 | `useSessionPermissions` delega en el mismo hook (elimina `initialData` y su `queryClient` global) | `hooks/use-session-permissions.ts` |
| 4 | Limpiar duplicación en 403/rol: `SessionGuardProvider` y `useWorkshopRoleMutations` invalidan una sola vez | `providers/session-guard-provider.tsx`, `hooks/workshop/use-workshop-role-mutations.ts` |
| 5 | Actualizar tests: `auth-provider.test.tsx` necesita `QueryClientProvider`; revisar mocks de `useAuth` (≈20 archivos) | tests |
| 6 | Verificación: `npx tsc --noEmit`, `npx eslint`, `npx vitest run`, `npm run build` + smoke manual de login/logout, 403, impersonation, wizard de invitación y cambio de taller | — |

## 5. Por qué no se hace ahora

- **Autenticación es un cambio que excede la autoridad del agente** (debe
  consultarse). Un error acá rompe login, permisos y logout de toda la app.
- La API pública de `AuthProvider` es consumida por ~40 sitios y mockeada en
  ~20 tests; el refactor debe mantenerla idéntica fase por fase.
- El flujo de login de invitaciones y el impersonation dependen del contrato
  actual `refreshSession(): Promise<SessionUser | null>`.
- Hay que confirmar con backend el contrato de `/auth/me` y del refresh por
  cookie antes de mover el bootstrap.

## 6. Criterios de aceptación

- [x] Una sola llamada a `/auth/me` por resolución de sesión (sin doble fetch en 403).
- [x] `refreshSession()` actualiza lo que ven `useAuth` y `useSessionPermissions`.
- [x] Logout deja `["session"]` en `null` y sin data reutilizable.
- [x] Ningún consumidor cambia su API pública.
- [x] Suite completa verde + build de producción.
