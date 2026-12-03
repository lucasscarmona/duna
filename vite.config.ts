/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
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

/** Endereço do Supabase (o mesmo de src/sync/client.ts). */
const SUPABASE_URL_PADRAO = 'https://hccbndvaesmoygqzzqfc.supabase.co';

/**
 * Regras de segurança do navegador (Content-Security-Policy) em cada página do
 * site publicado. Elas dizem de onde o Duna pode carregar código e com quem
 * pode conversar: só do próprio site e do Supabase. Se um dia alguém conseguir
 * injetar um script na página, o navegador não roda e não deixa mandar dados
 * para outro lugar. Só no build: o modo de desenvolvimento precisa de scripts
 * que estas regras bloqueiam.
 */
function seguranca(): Plugin {
  let supabase = SUPABASE_URL_PADRAO;
  return {
    name: 'duna-seguranca',
    apply: 'build',
    configResolved(config) {
      supabase = new URL(config.env.VITE_SUPABASE_URL || SUPABASE_URL_PADRAO).origin;
    },
    transformIndexHtml(html) {
      const regras = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self' data:",
        `connect-src 'self' ${supabase} ${supabase.replace(/^https:/, 'wss:')}`,
        "worker-src 'self'",
        "manifest-src 'self'",
        "media-src 'self'",
        "frame-src 'none'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        'upgrade-insecure-requests',
      ].join('; ');
      const metas =
        `\n    <meta http-equiv="Content-Security-Policy" content="${regras}" />` +
        '\n    <meta name="referrer" content="strict-origin-when-cross-origin" />';
      // Logo depois do charset (que precisa ser a primeira coisa) e antes de qualquer script.
      if (!/<meta charset="UTF-8" \/>/.test(html)) throw new Error('duna-seguranca: página sem <meta charset="UTF-8" />');
      return html.replace(/<meta charset="UTF-8" \/>/, (m) => m + metas);
    },
  };
}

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
    seguranca(),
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
        // As fontes do alfabeto latino vão junto: sem elas, a primeira vez sem internet abre com a fonte do sistema.
        globPatterns: ['**/*.{js,css,html,svg,png}', 'assets/{inter,sora}-latin-wght-*.woff2', 'assets/pixelify-sans-latin-*.woff2'],
        // Imagem de prévia de links: só quem compartilha precisa dela.
        globIgnores: ['og.jpg'],
        navigateFallback: 'index.html',
        // A política de privacidade e os termos são páginas próprias, não telas do app.
        navigateFallbackDenylist: [/\/(privacidade|termos)(\/|$)/, /\/(robots\.txt|sitemap\.xml|og\.jpg)$/],
        cleanupOutdatedCaches: true,
        // Versão nova assume assim que termina de baixar, sem esperar todas as
        // janelas do Duna fecharem (no celular o app quase nunca fecha de vez).
        // O plugin só liga isso sozinho quando ele mesmo registra o service
        // worker; aqui quem registra é o src/pwa.ts, que mostra o aviso
        // "Nova versão do Duna pronta" e recarrega na hora certa.
        skipWaiting: true,
        clientsClaim: true,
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
