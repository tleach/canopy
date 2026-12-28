// Deployed only on the former library host. Never point the new domain here.
const home = 'https://anothergo.games/';
const pages = new Set([
  'alibi', 'barnstack', 'bloom', 'cats', 'crown', 'fern', 'flowers', 'gems',
  'glow', 'golf', 'jade', 'kickabout', 'loose', 'marbles', 'orchard', 'prism',
  'privacy', 'rally', 'slip', 'snooker', 'solitaire', 'spider', 'sudoku',
  'summit', 'tide', 'wind'
]);

// A service worker update must be same-origin JavaScript. The previously
// installed app otherwise keeps serving its cached library ahead of the 301.
const bridge = `
// Last release cached by the old game library.
const build=31;
const scope = new URL(self.registration.scope);
const prefix = 'canopy-solitaire:' + scope.href + ':';
const version = prefix + build;
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function oldCaches() {
  const names = await caches.keys();
  const root = names.filter(k => k.startsWith(prefix) && /^[0-9]+$/.test(k.slice(prefix.length)))
    .sort((a,b) => +b.slice(prefix.length) - +a.slice(prefix.length))[0] || version;
  return names.filter(k => k === root || k.startsWith(root + ':'));
}
async function cached(path) {
  const key = new URL(path, scope).href;
  for (const name of await oldCaches()) {
    const hit = await caches.match(key, {cacheName: name});
    if (hit) return hit;
  }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  let path = url.pathname.slice(scope.pathname.length);
  if (!path) path = 'index.html';
  if (/^[a-z]+$/.test(path)) path += '.html';
  if (!/^[a-zA-Z0-9_.-]+$/.test(path)) return;
  e.respondWith((async () => {
    // Let an open game finish with its own assets. On the next navigation
    // prefer the real HTTP redirect, falling back to local games offline.
    if (req.mode !== 'navigate') return (await cached(path).catch(() => null)) || fetch(req);
    if (self.navigator.onLine) {
      try { return await fetch(req); }
      catch { /* Weak signal. Reopen the installed game if the device has it. */ }
    }
    return (await cached(path)) || (await cached('index.html')) || Response.error();
  })());
});
self.addEventListener('message', e => {
  const port = e.ports[0];
  const type = typeof e.data === 'string' ? e.data : e.data?.type;
  if (!port || typeof type !== 'string' || !type.startsWith('canopy-')) return;
  e.waitUntil((async () => {
    const names = await oldCaches().catch(() => []);
    const games = names.map(n => n.slice(prefix.length).split(':')[1]).filter(Boolean);
    // The old library applies updates only when idle. Never reload a playing game.
    const online = self.navigator.onLine;
    const offlineBuild = parseInt(names[0]?.slice(prefix.length), 10) || build;
    port.postMessage({ready:true, build:online ? build+1 : offlineBuild, games, error:type !== 'canopy-status'});
  })());
});
`;

export default {
  fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {status:405, headers:{Allow:'GET, HEAD'}});
    }
    const {pathname} = new URL(request.url);
    if (pathname === '/sw.js') {
      return new Response(request.method === 'HEAD' ? null : bridge, {headers:{
        'Content-Type':'text/javascript; charset=utf-8',
        'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff'
      }});
    }
    // Only retain known page names. Leave query strings on the original host.
    const slug = pathname.slice(1).replace(/(?:\.html|\/)$/, '');
    const page = slug === 'snowdrop' ? 'barnstack' : slug;
    return new Response(null, {status:301, headers:{
      Location:home + (pages.has(page) ? page : ''),
      'Cache-Control':'public, max-age=3600',
      'Referrer-Policy':'no-referrer'
    }});
  }
};
