
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  // No .exe (Tauri), o PWA/service worker fica DESLIGADO.
  // Motivo: o service worker guarda o JavaScript velho no WebView2
  // do Windows, e o .exe novo abria como se fosse o velho (cache).
  // O Tauri define TAURI_ENV_PLATFORM quando roda o build
  // (beforeBuildCommand), então o build do .exe nunca gera sw.js
  // nem workbox — e o app sempre abre o código novo. No navegador
  // (npm run build sem Tauri) o PWA continua ligado.
  const isTauri =
    !!process.env.TAURI_ENV_PLATFORM || !!process.env.TAURI_PLATFORM;
  const pwaPlugin = VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'DocEscolar — Controle de Documentação Escolar',
          short_name: 'DocEscolar',
          description:
            'Controle de documentação de alunos por turma com registro de data e hora, ocorrências e exportação para Excel.',
          theme_color: '#1e40af',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'pt-BR',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // No navegador, apaga caches velhos do service worker
          // quando uma versão nova é instalada.
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      });
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      // No Tauri o plugin do PWA fica fora: sem service worker,
      // sem sw.js, sem cache velho no .exe.
      ...(isTauri ? [] : [pwaPlugin]),
      // Prevents Vite 8's @vite/client from throwing on ws.send when HMR is disabled
      {
        name: 'safe-vite-client-when-hmr-disabled',
        apply: 'serve',
        transform(code, id) {
          if (
            process.env.DISABLE_HMR === 'true' &&
            (id.includes('vite/dist/client/client.mjs') || id.endsWith('/@vite/client'))
          ) {
            return code
              .replace(
                'ws.send(JSON.stringify(data));',
                'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
              )
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '// HMR WebSocket skipped while DISABLE_HMR=true'
              )
              .replace(
                /send\(payload\)\s*\{\s*this\.transport\.send\(payload\)\.catch\(\(err\)\s*=>\s*\{\s*this\.logger\.error\(err\);\s*\}\);\s*\}/,
                'send() {}'
              );
          }
          return null;
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
