# Política de imágenes (`next/image` vs `<img>`)

> Regla corta: **`next/image` por defecto; `<img>` nativo solo para media
> efímera o firmada que no se puede declarar de antemano.**

## Cuándo usar `next/image`

- Assets propios servidos desde `/public` (logos, ilustraciones, placeholders).
- Cualquier imagen remota cuyo host sea estable y conocido: se declara en
  `images.remotePatterns` de `next.config.ts` y se beneficia de optimización,
  `srcset` y lazy loading automático.
- Nunca pasar una URL no confiable a `next/image` sin `remotePatterns`: el
  optimizador de Next la rechaza (y configurarlo abierto sería un riesgo SSRF).

## Cuándo se permite `<img>` nativo

Solo cuando la URL **no existe al build-time o rota en cada request**:

1. Media firmada del storage (R2/B2/iDrive e2): URLs pre-firmadas con TTL
   (~1 h) que cambian en cada lectura. `next/image` cachearía URLs vencidas y
   exigiría whitelistear hosts efímeros.
2. QR efímeros generados por el backend (imágenes que caducan con el link).
3. Previews locales (`blob:` / `data:`) de archivos elegidos por el usuario
   antes de subirlos.

En todos los casos el comentario `// eslint-disable-next-line
@next/next/no-img-element` debe explicar **por qué** (URL firmada / efímera),
nunca silenciarse sin motivo.

## Requisitos obligatorios con `<img>`

- `alt` descriptivo y en español (nunca `alt=""` salvo imagen decorativa, nunca
  "imagen").
- Dimensiones explícitas por clase (`h-*`, `w-*`, `aspect-*`) para evitar CLS.
- `loading="lazy"` en listas/galerías o cualquier media debajo del fold.
- `decoding="async"` cuando la imagen es grande.
- `onError` con fallback visual en avatares y QR (la URL firmada puede vencer).
- Si la imagen viene de una URL firmada con TTL, la query que la sirve debe
  refrescarse antes del vencimiento (`SIGNED_MEDIA_REFETCH_MS`,
  `SIGNED_URL_REFRESH_THRESHOLD_MS` en `src/lib/constants.ts`).

## Enforcement

- ESLint (`@next/next/no-img-element`) marca cada `<img>`; el disable necesita
  justificación en el comentario.
- Ejemplos canónicos: `photos-section.tsx`, `evidence-gallery.tsx`,
  `vehicle-card.tsx`, `claim-invite-panel.tsx`.
