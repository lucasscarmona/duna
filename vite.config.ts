/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// No GitHub Pages o site fica em /duna/; localmente, na raiz.
const base = process.env.BASE_PATH ?? '/';

/** Commit do build (no GitHub Actions vem em GITHUB_SHA). */
function commit(): string {
  const fromCi = process.env.GITHUB_SHA?.slice(0, 7);
  if (fromCi) return fromCi;
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

/** Versão mostrada em Configurações e nos relatórios de erro: data do build e commit (ex.: 2026.12.05-a1b2c3d). */
const sha = commit();
const version = new Date().toISOString().slice(0, 10).replaceAll('-', '.') + (sha ? `-${sha}` : '');

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  build: {
    rollupOptions: {
      // O app e as páginas estáticas da política de privacidade (/privacidade/) e dos termos de uso (/termos/).
      input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
        privacidade: fileURLToPath(new URL('./privacidade/index.html', import.meta.url)),
        termos: fileURLToPath(new URL('./termos/index.html', import.meta.url)),
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Duna',
        short_name: 'Duna',
        description: 'Rotina, agenda e notas com cara de jogo.',
        lang: 'pt-BR',
        dir: 'ltr',
        theme_color: '#0F1117',
        background_color: '#0F1117',
        display: 'standalone',
        start_url: base,
        scope: base,
        categories: ['productivity', 'lifestyle'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // Imagem de prévia de links: só quem compartilha precisa dela.
        globIgnores: ['og.jpg'],
        navigateFallback: 'index.html',
        // A política de privacidade e os termos são páginas próprias, não telas do app.
        navigateFallbackDenylist: [/\/(privacidade|termos)(\/|$)/, /\/(robots\.txt|sitemap\.xml|og\.jpg)$/],
        cleanupOutdatedCaches: true,
        // Notificações: mostra os lembretes que chegam do servidor (public/push-sw.js).
        importScripts: ['push-sw.js'],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'duna-fontes',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'supabase/functions/**/*.test.ts'],
  },
});
