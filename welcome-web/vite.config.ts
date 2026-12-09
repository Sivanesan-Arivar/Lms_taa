import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Its own dev port, next to the three portals (5173 to 5175).
const PORT = 5172;

// Node's process, without pulling in all of @types/node for one line.
declare const process: { env: Record<string, string | undefined> };

/** The website's public address (the Docker build passes VITE_WELCOME_URL). */
const siteOrigin = (process.env.VITE_WELCOME_URL ?? 'http://localhost:5170').replace(/\/+$/, '');

/** Fills %SITE_ORIGIN% in index.html, so link previews get a full image address. */
const siteOriginInHtml = (): Plugin => ({
  name: 'site-origin-in-html',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replaceAll('%SITE_ORIGIN%', siteOrigin),
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), siteOriginInHtml()],
  server: { port: PORT, strictPort: true },
  preview: { port: PORT, strictPort: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    css: false,
  },
});
