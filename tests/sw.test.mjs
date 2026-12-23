import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const worker = readFileSync(new URL('sw.js', dist), 'utf8');
const files = readdirSync(dist).filter(name => name !== 'sw.js');
const mime = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript; charset=utf-8',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp'
};

function setup(path = '/', overrides = {}) {
  const scope = 'https://test.example' + path;
  const url = file => new URL(file, scope).href;
  const events = {}, buckets = new Map(), requests = [], calls = [];
  let offline = false;

  function newCache() {
    const saved = new Map();
    return {
      async keys() { return [...saved.keys()].map(url => new Request(url)); },
      async match(url) { return saved.get(url)?.clone(); },
      async delete(url) { return saved.delete(url); },
      async put(url, response) {
        if (url === overrides.quotaError) throw Error('Storage full');
        saved.set(url, response.clone());
      }
    };
  }
  const caches = {
    async open(key) {
      if (!buckets.has(key)) buckets.set(key, newCache());
      return buckets.get(key);
    },
    async keys() { return [...buckets.keys()]; },
    async delete(key) { return buckets.delete(key); }
  };
  const self = {
    registration: {scope},
    clients: { async claim() { calls.push('claim'); } },
    async skipWaiting() { calls.push('skipWaiting'); },
    addEventListener(name, fn) { events[name] = fn; }
  };
  async function fetch(request, options) {
    requests.push(request);
    if (offline) throw Error('No connection');
    assert.equal(options.redirect, 'error');
    assert.equal(options.mode, 'same-origin');
    assert.ok(request.startsWith(scope));
    const file = request.slice(scope.length);
    if (Object.hasOwn(overrides, file)) return overrides[file]();
    const name = file || 'index.html';
    const contents = readFileSync(new URL(name, dist));
    return new Response(contents, {headers:{
      'content-type': mime[extname(name)], 'content-security-policy': "default-src 'self'",
      'content-encoding':'gzip', 'vary':'Cookie'
    }});
  }
  vm.runInNewContext(worker, { self, caches, fetch, URL, Request, Response, Headers, TextDecoder });
  function fire(name, params = {}) {
    let promise;
    const setter = p => {promise = p;};
    events[name]({...params, respondWith:setter, waitUntil:setter});
    return promise;
  }
  async function ready(data = 'canopy-status') {
    let result;
    await fire('message',{data,ports:[{postMessage(message){result = message.ready;}}]});
    return result;
  }
  const get = (file, options = {}) => fire('fetch',{request:{
    method:'GET', mode:'navigate', destination:'document', url:url(file), ...options
  }});
  return {scope, calls, requests, caches, url, fire, get, ready, disconnect() { offline = true; }};
}

for (const path of ['/', '/my-games/canopy/']) {
  test('cold offline navigation and all assets from ' + path, async () => {
    const sw = setup(path);
    await sw.fire('install');
    assert.deepEqual(sw.calls, ['skipWaiting']);
    await sw.fire('activate');
    assert.deepEqual(sw.calls, ['skipWaiting','claim']);
    assert.equal(await sw.ready(), true);
    assert.equal(await sw.ready({type:'canopy-status'}), true);
    sw.disconnect();
    const count = sw.requests.length;
    for (const route of ['', '?source=home', 'index.html', 'index.html?relaunch=1']) {
      const result = await sw.get(route);
      assert.equal(result.redirected, false);
      assert.equal(result.headers.get('content-security-policy'), "default-src 'self'");
      assert.equal(result.headers.has('content-encoding'), false);
      assert.match(await result.text(), /id="board"/);
    }
    for (const file of files) {
      const result = await sw.get(file + '?v=12', file === 'index.html' ? {} : {mode:'cors',destination:''});
      assert.ok(result,file);
      assert.deepEqual(Buffer.from(await result.arrayBuffer()), readFileSync(new URL(file,dist)), file);
    }
    assert.equal(sw.requests.length,count);
  });
}

test('root redirect falls back to index.html and eviction changes the readiness answer', async () => {
  const sw = setup('/',{'': () => { throw Error('Redirect'); }});
  await sw.fire('install');
  const [key] = await sw.caches.keys();
  const cache = await sw.caches.open(key);
  sw.disconnect();
  assert.equal(await sw.ready(),true);
  assert.match(await (await sw.get('?reopen')).text(), /Canopy Solitaire/);
  await cache.delete(sw.url('back.svg'));
  assert.equal(await sw.ready(),false);
});

test('a missing asset is replenished online and denied storage leaves online play available', async () => {
  const sw = setup();
  await sw.fire('install');
  const [key] = await sw.caches.keys();
  const cache = await sw.caches.open(key);
  await cache.delete(sw.url('style.css'));
  assert.equal(await sw.ready(),false);
  assert.ok((await (await sw.get('style.css')).text()).length);
  assert.equal(await sw.ready(),true);
  sw.caches.open = async () => { throw Error('Storage disabled'); };
  assert.equal(await sw.ready(),false);
  assert.match(await (await sw.get('')).text(), /Canopy Solitaire/);
});

test('reject login pages, missing assets and quota failures as incomplete installs', async () => {
  const login = () => new Response('<html><title>Login</title></html>',{headers:{'Content-Type':'text/html'}});
  for (const overrides of [
    {'':login,'index.html':login},
    {'style.css':login},
    {'app.js':login},
    {'icon-180.png':() => new Response(null,{status:404})},
    {quotaError:'https://test.example/engine.js'}
  ]) {
    const sw = setup('/',overrides);
    const previous = 'canopy-solitaire:' + sw.scope + ':old';
    await sw.caches.open(previous);
    await assert.rejects(sw.fire('install'));
    assert.deepEqual(sw.calls,[]);
    assert.deepEqual(await sw.caches.keys(),[previous]);
  }
});

test('new worker removes only previous versions in scope and ignores unrelated requests', async () => {
  const sw = setup('/games/');
  await sw.fire('install');
  const [active] = await sw.caches.keys();
  const others = ['other-app','canopy-solitaire:https://test.example/:old'];
  for (const key of [...others, 'canopy-solitaire:' + sw.scope + ':old']) await sw.caches.open(key);
  await sw.fire('activate');
  assert.deepEqual(await sw.caches.keys(),[active,...others]);
  const count = sw.requests.length;
  for (const endpoint of ['sw.js','/signin','api/score','../index.html','nested/style.css','https://other.example/games/']) {
    assert.equal(sw.get(endpoint),undefined);
  }
  assert.equal(sw.get('',{method:'POST'}),undefined);
  assert.equal(sw.get('',{mode:'cors',destination:''}),undefined);
  assert.equal(sw.requests.length,count);
});

test('checking for updates waits for a complete active copy controlling the page', async()=>{
  const worker = Object.assign(new EventTarget(), {
    state:'installing',
    postMessage(data, [port]){
      assert.equal(data,'canopy-status');
      port.postMessage({ready:true,build:4});
      port.close();
    }
  });
  const sw = Object.assign(new EventTarget(),{
    controller:{},
    async register(){return {async update(){this.installing=worker}}}
  });
  const code=readFileSync(new URL('offline.js',dist),'utf8').replace(/^export /gm,'');
  const pending=vm.runInNewContext(code+'\ncheckForUpdate()', {
    navigator:{serviceWorker:sw},MessageChannel,setTimeout,clearTimeout
  });
  await new Promise(resolve=>setImmediate(resolve));
  worker.state='activated';
  worker.dispatchEvent(new Event('statechange'));
  await new Promise(resolve=>setImmediate(resolve));
  sw.controller=worker;
  sw.dispatchEvent(new Event('controllerchange'));
  assert.equal(await pending,4);
});

test('the offline cache reports the same release as the game', async()=>{
  const sw=setup();
  await sw.fire('install');
  const app=readFileSync(new URL('app.js',dist),'utf8');
  const build=Number(app.match(/const build=(\d+);/)[1]);
  let info;
  await sw.fire('message',{data:'canopy-status',ports:[{postMessage(m){info=m;}}]});
  assert.equal(info.build,build);
  assert.equal(info.ready,true);
});
