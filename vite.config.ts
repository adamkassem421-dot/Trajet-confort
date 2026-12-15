import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Writes the service worker with the exact list of built files and walking-network data,
 * so routing works offline from the first visit and each deployment gets a fresh cache.
 */
function serviceWorker(): Plugin {
  return {
    name: 'ttc-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && !f.endsWith('.woff'));
      const data = ['data/lyon-villeurbanne/network.json', 'data/lyon-villeurbanne/works.json', 'manifest.webmanifest', 'favicon.svg'];
      const version = Date.now().toString(36);
      const source = readFileSync('pipeline/sw-template.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__PRECACHE__', JSON.stringify([...files, ...data].map((f) => `./${f}`)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// GitHub Pages serves the site under /<repo>/; CI sets BASE_PATH accordingly.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), serviceWorker()],
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: true },
});
