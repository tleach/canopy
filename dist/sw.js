// Match the build in app.js whenever a file in the offline game changes.
const build=3;
const scope = new URL(self.registration.scope);
const prefix = 'canopy-solitaire:' + scope.href + ':';
const version = prefix + build;
const index = 'index.html';
const files = [
  index, 'style.css', 'app.js', 'engine.js', 'offline.js', 'manifest.webmanifest',
  'forest.webp', 'pines.svg', 'back.svg', 'king.svg', 'queen.svg', 'jack.svg',
  'tile.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'
];
const url = file => new URL(file, scope).href;

// Only cache our static game. A private host may serve a sign-in page
// with a 200 status. Never store it in place of HTML, scripts or images.
async function download(file, path = file) {
  const response = await fetch(url(path), {
    credentials: 'same-origin', mode: 'same-origin', cache: 'no-store', redirect: 'error'
  });
  const type = (response.headers.get('content-type') || '').toLowerCase();
  if (response.status !== 200 || response.redirected) throw Error('Unavailable: ' + file);
  const bytes = await response.arrayBuffer();
  const head = new TextDecoder().decode(bytes.slice(0, 256)).trimStart();
  let valid = bytes.byteLength > 0;
  if (file === index) {
    const html = new TextDecoder().decode(bytes);
    valid = type.includes('text/html') && html.includes('Canopy Solitaire') && html.includes('id="board"');
  } else if (type.includes('text/html')) {
    valid = false;
  } else if (file.endsWith('.js')) {
    valid = valid && /(?:java|ecma)script/.test(type) && !head.startsWith('<');
  } else if (file.endsWith('.css')) {
    valid = valid && type.includes('text/css') && !head.startsWith('<');
  } else if (file.endsWith('.webmanifest')) {
    valid = JSON.parse(new TextDecoder().decode(bytes)).name === 'Canopy Solitaire';
  } else if (file.endsWith('.svg')) {
    valid = /^<svg\b/i.test(head);
  } else if (file.endsWith('.png')) {
    valid = new TextDecoder().decode(bytes.slice(1, 4)) === 'PNG';
  } else if (file.endsWith('.webp')) {
    valid = head.startsWith('RIFF') && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP';
  }
  if (!valid) throw Error('Unexpected game asset: ' + file);

  // The downloaded body is already decoded. Preserve the server's CSP
  // while omitting encoding/size and request-specific cache variation.
  const headers = new Headers(response.headers);
  for (const key of ['content-length', 'content-encoding', 'vary']) headers.delete(key);
  return new Response(bytes, {headers});
}

async function retrieve(file) {
  if (file !== index) return download(file);
  // Static hosts may redirect index.html to ./ or vice versa. Try each
  // directly so the stored navigation response is never a redirect.
  try { return await download(index, './'); }
  catch { return download(index); }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const responses = await Promise.all(files.map(retrieve));
    const cache = await caches.open(version);
    const writes = await Promise.allSettled(files.map((file, i) => cache.put(url(file), responses[i])));
    if (writes.some(result => result.status === 'rejected')) {
      await caches.delete(version);
      throw Error('Could not save the entire game');
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== version);
    await Promise.all(stale.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const target = new URL(request.url);
  if (target.origin !== scope.origin || !target.pathname.startsWith(scope.pathname)) return;
  const path = target.pathname.slice(scope.pathname.length);
  const file = path || index;
  if (!files.includes(file)) return;
  if (file === index && request.mode !== 'navigate' && request.destination !== 'document') return;
  event.respondWith((async () => {
    let cache;
    try {
      cache = await caches.open(version);
      const hit = await cache.match(url(file));
      if (hit) return hit;
    } catch { /* The game can still load online if access to storage changed. */ }
    const fresh = await retrieve(file);
    try { await cache?.put(url(file), fresh.clone()); } catch { /* Storage may be full. */ }
    return fresh;
  })());
});

self.addEventListener('message', event => {
  if (event.data !== 'canopy-status' && event.data?.type !== 'canopy-status') return;
  const port = event.ports[0];
  if (!port) return;
  event.waitUntil((async () => {
    let ready = false;
    try {
      const cache = await caches.open(version);
      const saved = new Set((await cache.keys()).map(request => request.url));
      ready = files.every(file => saved.has(url(file)));
    } catch { /* Leave ready false when storage isn't available. */ }
    port.postMessage({ready,build});
  })());
});
