// Vite konfigurace Tiny Synth.
// Po buildu dopíše do dist/sw.js service worker se seznamem všech souborů buildu,
// takže aplikace po prvním načtení funguje i úplně offline.

import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const ROOT = import.meta.dirname;

function listFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) listFiles(full, out);
    else out.push(full);
  }
  return out;
}

function serviceWorkerPlugin() {
  return {
    name: 'tiny-synth-service-worker',
    apply: 'build',
    closeBundle() {
      const dist = resolve(ROOT, 'dist');
      const files = listFiles(dist)
        .map((full) => '/' + relative(dist, full).split(sep).join('/'))
        .filter((url) => url !== '/sw.js')
        .sort();

      const hash = createHash('sha256');
      for (const url of files) {
        hash.update(url);
        hash.update(readFileSync(join(dist, url.slice(1))));
      }
      const version = hash.digest('hex').slice(0, 12);
      const precache = ['/', ...files];

      const sw = `// Service worker Tiny Synth – vygenerováno při buildu (vite.config.js).
// Ukládá celý build do cache, takže aplikace jde spustit i offline.
const VERSION = ${JSON.stringify(version)};
const CACHE = 'tiny-synth-' + VERSION;
const PRECACHE = ${JSON.stringify(precache, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('tiny-synth-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigace: nejdřív síť (čerstvá verze), offline pak uložený index.html.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match('/').then((hit) => hit || caches.match('/index.html'))),
    );
    return;
  }

  // Ostatní soubory: nejdřív cache, jinak síť (a výsledek se uloží).
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
            }
            return response;
          })
          .catch(() => caches.match('/')),
    ),
  );
});
`;
      writeFileSync(join(dist, 'sw.js'), sw, 'utf8');
      console.log(`sw.js: ${files.length} souborů v předcache, verze ${version}`);
    },
  };
}

export default defineConfig({
  plugins: [serviceWorkerPlugin()],
  build: {
    target: 'es2020',
  },
});
