---
paths:
  - "public/art/**"
  - "src/**/*Art.ts"
  - "src/**/ART_MANIFEST*"
---
Art rules:

- Raster assets ship as WebP, about 512px, at most 60KB per file, under `public/art/<world>/`, precached for offline.
- Face WebPs are the subject only, on a transparent background. The cream rounded card frame and dark outline are drawn in code. A card-back or building WebP may be a full image.
- No placeholder or code-drawn art on main. A screen whose art is not delivered yet does not ship to main.
- Every delivered asset must be referenced by code and must fit the body it represents (size, anchor, hit area).
