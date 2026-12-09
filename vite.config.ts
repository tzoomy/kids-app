import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';
import { buildDefines } from './build/buildDefines';

// Vite root is web/, publicDir is repo public/, build outDir is repo dist/.
// base is /kids-app/ to match the GitHub Pages project path.
export default defineConfig({
  root: 'web',
  base: '/kids-app/',
  define: buildDefines(),
  publicDir: path.resolve(__dirname, 'public'),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
  plugins: [
    VitePWA({
      srcDir: 'web',
      registerType: 'prompt',
      injectRegister: 'auto',
      manifest: false, // we ship our own public/manifest.webmanifest
      workbox: {
        // Precache the app shell plus the voice clips (48 kbps mono MP3, ~4.2 MB as of #103) so the
        // restaurant speaks offline from the first launch. Other world assets are cached at runtime
        // as they are requested, so first install does not pull the whole library.
        // The combined shell JS is just over Workbox's 2 MiB default once Sticker Board,
        // Shadow Match and Picnic Train are in the same bundle.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // art/ui/*.webp: parent icons, games-room replay faces (AC-34), and in-game ui-* button faces.
        // art/memory/*.webp: Memory Match cards. art/items, art/props and art/homes *.webp: object art that replaced
        // precached SVGs (Travel Suitcase, Who Lives Here? homes, Who's Hiding, Seed to Flower and others); fx, stickers,
        // wardrobe, Word Train and picker *.webp likewise; art/{foods,train,instruments,palette}/*.webp: the shared foods,
        // Picnic Train, Kitchen Orchestra and Potion Lab. art/flowers/*.webp: stems and blooms (Seed to Flower, Sorting
        // Beds). art/balloon-pop/*.webp: Balloon Pop balloons and pop burst. art/scenes/**/*.webp: scene backgrounds. art/language-house/items: the 12 newer Travel Suitcase items.
        // art/animals/** and art/characters/**: rig parts that are image-model WebPs (the animals and the chef). art/ui/hud: the HUD icons. art/game-shell/piece-*: the
        // five egg-hub nest pieces. (Avatars, the skip and continue faces and the rotate cover are in art/ui/*.webp.)
        // art/mystery-egg/*.webp: the egg hub and the whole Workshop (ws-* part art, the prop-*, bg-* and char-* library packs, the L20 scene), so the
        // first level runs offline: the Workshop loader tolerates a missing file by drawing a placeholder, it never waits for the network.
        // Other world webp stay on the runtime cache.
        globPatterns: [
          '**/*.{js,css,html,woff,woff2,json,svg,png,webmanifest,ico,mp3}',
          'art/ui/*.webp',
          'art/memory/*.webp',
          'art/items/*.webp',
          'art/props/*.webp',
          'art/flowers/*.webp',
          'art/fx/*.webp',
          'art/stickers/*.webp',
          'art/wardrobe/*.webp',
          'art/word-train/*.webp',
          'art/ui/picker/*.webp',
          'art/homes/*.webp',
          'art/buildings/*.webp',
          'art/{foods,train,instruments,palette}/*.webp',
          'art/balloon-pop/*.webp',
          'art/scenes/**/*.webp',
          'art/language-house/items/*.webp',
          'art/animals/**/*.webp',
          'art/characters/**/*.webp',
          'art/ui/hud/*.webp',
          'art/game-shell/piece-*.webp',
          'art/mystery-egg/*.webp',
        ],
        runtimeCaching: [
          {
            urlPattern: /\.(?:png|jpg|jpeg|svg|webp|ogg|mp3|woff2?|json)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'kids-app-assets',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
});
