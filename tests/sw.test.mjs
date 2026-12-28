import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import vm from 'node:vm';

const dist = new URL('../dist/', import.meta.url);
const read = file => readFileSync(new URL(file,dist));
const worker = read('sw.js').toString();
const build = Number(read('library.js').toString().match(/const build\s*=\s*(\d+)/)[1]);
const tabletop=['tabletop.css','tabletop.js'];
const additions = {
  motor:['motor-view.js','motor-bikes.js','motor-scenery.js','motor-tracks.js','motor-paddock.webp','kickabout-models.js','three.module.min.js'],
  moonmoth:[],
  barnstack:['barnstack-art.js','barnstack-farm.webp'],
  spider:[],
  golf:['golf-view.js','golf-round.js','golf-course.js','golf-map.js','golf-landscape.js','golf-player.js','golf-trees.js','golf-sky.webp','three.module.min.js'],
  kickabout:['kickabout-view.js','kickabout-players.js','kickabout-pitch.js','kickabout-park.js','kickabout-models.js','three.module.min.js'],
  rally:['rally-view.js','rally-pip.js','rally-sky.webp','three.module.min.js'],
  alibi:['alibi-cases.js'], crown:[], marbles:[], gems:tabletop, fern:tabletop, prism:tabletop,
  glow:['grove.webp'],sudoku:['mist.webp'],snooker:['three.module.min.js','snooker-view.js','snooker-drills.js','snooker-table.js','snooker-cpu.js','snooker-portraits.svg'],
  orchard:['orchard-fruit.js','orchard-art.js','orchard-art.css','orchard-trail.js','orchard.webp'], flowers:['flowers-window.webp','flowers-poppy.webp','flowers-sunflower.webp','flowers-daisy.webp','flowers-rose.webp','flowers-hydrangea.webp','flowers-dahlia.webp','flowers-anemone.webp','flowers-peony.webp','flowers-lily.webp','flowers-gypsophila.webp','flowers-fern.webp','flowers-eucalyptus.webp','flowers-pampas.webp','flowers-berries.webp','flowers-bunny.webp'], summit:[], jade:[], loose:[], cats:[], slip:[]
};
const games = ['solitaire','bloom','tide','wind',...Object.keys(additions)];
const cover = id => id==='spider' ? 'spider-cover.svg' : id+'-cover.webp';
const shell = [
  'index.html','library.css','library.js','offline.js','entry.js','Outfit.woff2','home.css',
  'privacy.html','privacy.css','brand.css','pip.webp','Outfit-OFL.txt','Three-LICENSE.txt','Wordnik-LICENSE.txt',
  'manifest.webmanifest','tile.svg','icon-180.png','icon-192.png','icon-512.png',
  ...games.map(cover)
];
// _redirects is consumed by Cloudflare and never served as an asset.
const files = readdirSync(dist).filter(name => name!=='sw.js' && name!=='_redirects');
const mime = {
  '.txt':'text/plain', '.html':'text/html', '.css':'text/css', '.js':'text/javascript; charset=utf-8',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml',
  '.png':'image/png', '.webp':'image/webp', '.woff2':'font/woff2'
};
const login = () => new Response('<html><title>Login</title></html>',{headers:{'Content-Type':'text/html'}});

function setup(path = '/', overrides = {}) {
  const scope = 'https://test.example' + path;
  const prefix = 'canopy-solitaire:' + scope + ':', version = prefix + build;
  const url = file => new URL(file,scope).href;
  const events = {}, buckets = new Map(), requests = [], calls = [];
  const navigator = {onLine:true};
  let servingBuild=build;
  const address = request => request.url || String(request);
  function newCache() {
    const saved = new Map();
    return {
      async keys() { return [...saved.keys()].map(url => new Request(url)); },
      async match(request) { return saved.get(address(request))?.clone(); },
      async delete(request) { return saved.delete(address(request)); },
      async put(request, response) {
        const key = address(request);
        if (key === overrides.quotaError) throw Error('Storage full');
        saved.set(key, response.clone());
      }
    };
  }
  const caches = {
    async open(key) {
      if (!buckets.has(key)) buckets.set(key,newCache());
      return buckets.get(key);
    },
    async has(key) { return buckets.has(key); },
    async keys() { return [...buckets.keys()]; },
    async delete(key) { return buckets.delete(key); }
  };
  const self = {
    registration:{scope}, navigator,
    clients:{ async claim() { calls.push('claim'); } },
    async skipWaiting() { calls.push('skipWaiting'); },
    addEventListener(name,fn) { events[name] = fn; }
  };
  async function fetch(request, options) {
    const target = new URL(address(request));
    requests.push(target.href);
    if (!navigator.onLine) throw Error('No connection');
    assert.ok(target.href.startsWith(scope));
    if (typeof request === 'string') {
      assert.equal(options.redirect,'error');
      assert.equal(options.mode,'same-origin');
    }
    const file = target.pathname.slice(path.length);
    if (Object.hasOwn(overrides,file)) return overrides[file]();
    const name = !file ? 'index.html' : (games.includes(file)||file==='privacy') ? file + '.html' : file;
    const body=name==='library.js'?read(name).toString().replace('const build='+build+';', 'const build='+servingBuild+';'):read(name);
    return new Response(body,{headers:{
      'content-type':mime[extname(name)],'content-security-policy':"default-src 'self'",
      'content-encoding':'gzip','vary':'Cookie'
    }});
  }
  const load = code => vm.runInNewContext(code,{self,navigator,caches,fetch,URL,Request,Response,Headers,TextDecoder,setTimeout,clearTimeout});
  load(worker);
  const upgrade = () => {
    servingBuild=build+1;
    load(worker.replace('const build='+build+';', 'const build='+servingBuild+';'));
  };
  function fire(name, params = {}) {
    let promise;
    const setter = p => {promise = p;};
    events[name]({...params,respondWith:setter,waitUntil:setter});
    return promise;
  }
  async function message(data = 'canopy-status') {
    let result;
    await fire('message',{data,ports:[{postMessage(m){result = structuredClone(m);}}]});
    return result;
  }
  const save = id => message({type:'canopy-save',id});
  const remove = id => message({type:'canopy-remove',id});
  const get = (file, options = {}) => fire('fetch',{request:{
    method:'GET',mode:'navigate',destination:'document',url:url(file),...options
  }});
  async function start() {
    await fire('install');
    await fire('activate');
    assert.deepEqual(calls,['skipWaiting','claim']);
  }
  async function legacy() {
    const previous = await caches.open(prefix+'4');
    await previous.put(url('index.html'),new Response('Previous Solitaire'));
    await previous.put(url('engine.js'),new Response('Old engine'));
  }
  return {version,prefix,navigator,scope,calls,requests,caches,url,fire,get,message,save,remove,start,legacy,upgrade};
}

async function checkOfflineFiles(sw, names) {
  const count = sw.requests.length;
  for (const file of names) {
    const response = await sw.get(file + '?v=12', file.endsWith('.html') ? {} : {mode:'cors',destination:''});
    assert.ok(response,file);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),read(file),file);
  }
  assert.equal(sw.requests.length,count,'No network requests for cached files');
}

for (const path of ['/', '/my-games/canopy/']) {
  test('fresh install caches only the library and supports cold starts at ' + path, async () => {
    const sw = setup(path);
    await sw.start();
    const info = await sw.message();
    assert.equal(info.build,build);
    assert.equal(info.ready,true);
    assert.deepEqual(info.games,[]);
    const requested = sw.requests.map(url => url.slice(sw.scope.length) || 'index.html');
    assert.deepEqual(requested.sort(),[...shell].sort());
    sw.navigator.onLine = false;
    for (const route of ['', '?source=home', 'index.html', 'index.html?relaunch=1']) {
      const result = await sw.get(route);
      assert.equal(result.redirected,false);
      assert.equal(result.headers.get('content-security-policy'),"default-src 'self'");
      assert.equal(result.headers.has('content-encoding'),false);
      assert.match(await result.text(),/anothergo\.games/);
    }
    await checkOfflineFiles(sw,shell);
  });
}

test('Cloudflare redirects still allow offline launches from the library and clean links',async () => {
  // A fetch with redirect: 'error' rejects when Cloudflare strips .html.
  const redirects = Object.fromEntries(['index','privacy',...games].map(id => [
    id+'.html', () => { throw new TypeError('Redirect'); }
  ]));
  const sw = setup('/',redirects);
  await sw.start();
  assert.deepEqual((await sw.message()).games,[]);
  assert.deepEqual((await sw.save('barnstack')).games,['barnstack']);
  assert.ok(sw.requests.includes(sw.url('privacy')));
  assert.ok(sw.requests.includes(sw.url('barnstack')));
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['index.html','privacy.html','barnstack.html','barnstack.js',
    'barnstack.css','barnstack-engine.js',...additions.barnstack]);
  for(const id of ['privacy','barnstack']){
    const clean = await sw.get(id);
    assert.deepEqual(Buffer.from(await clean.arrayBuffer()),read(id+'.html'));
  }
});

test('saving all games enables every shipped game asset and clean URL offline',async () => {
  const sw = setup('/games/');
  await sw.start();
  const expected = [];
  for (const id of games) {
    const info = await sw.save(id);
    expected.push(id);
    assert.ok(info.ready && !info.error && info.games.includes(id),id);
    assert.deepEqual(info.games.sort(),[...expected].sort());
  }
  const count = sw.requests.length;
  await sw.save('bloom');
  assert.equal(sw.requests.length,count,'Saving an existing pack should not redownload it');
  sw.navigator.onLine = false;
  await checkOfflineFiles(sw,files);
  for (const id of games) {
    const clean = await sw.get(id+'?open');
    assert.deepEqual(Buffer.from(await clean.arrayBuffer()),read(id+'.html'));
  }
  const removed = await sw.remove('bloom');
  assert.deepEqual(removed.games.sort(),games.filter(id=>id!=='bloom').sort());
  assert.ok(!await sw.caches.has(sw.version+':bloom'));
  await checkOfflineFiles(sw,['tide.html','tide.js','ocean.webp','index.html']);
});

test('unsaved games remain online only and offline navigation returns to the library', async () => {
  const sw = setup('/games/');
  await sw.start();
  const live = await sw.get('bloom.html');
  if (live) assert.match(await live.text(),/Wordbloom/i);
  assert.deepEqual((await sw.message()).games,[]);
  sw.navigator.onLine = false;
  for (const path of ['bloom.html','bloom','bloom?open']) {
    const fallback = await sw.get(path);
    assert.ok([301,302,303,307,308].includes(fallback.status));
    assert.equal(fallback.headers.get('location'),sw.url('./?unavailable=bloom'));
  }
});

test('upgrading a v4 installation carries Solitaire into the library and preserves other scopes',async () => {
  const sw = setup('/games/');
  await sw.legacy();
  const others = ['other-app','canopy-solitaire:https://test.example/:4'];
  for (const key of others) await sw.caches.open(key);
  await sw.fire('install');
  assert.ok(await sw.caches.has(sw.prefix+'4'),'old installation retained until activation');
  await sw.fire('activate');
  assert.deepEqual((await sw.message()).games,['solitaire']);
  assert.deepEqual((await sw.caches.keys()).sort(),[...others,sw.version,sw.version+':solitaire'].sort());
  sw.navigator.onLine = false;
  await checkOfflineFiles(sw,['solitaire.html','engine.js','app.js','forest.webp']);
});

test('a later release preserves only the packs users chose, with rollback on a failed pack',async () => {
  const failures = {};
  const sw = setup('/',failures);
  await sw.start();
  await sw.save('bloom');
  await sw.save('tide');
  const original = await sw.caches.keys();
  sw.upgrade();
  failures['tide.js'] = login;
  await assert.rejects(sw.fire('install'));
  assert.deepEqual(await sw.caches.keys(),original);
  delete failures['tide.js'];
  await sw.fire('install');
  await sw.fire('activate');
  const info = await sw.message();
  assert.equal(info.build,build+1);
  assert.deepEqual(info.games.sort(),['bloom','tide']);
  sw.navigator.onLine = false;
  await checkOfflineFiles(sw,['bloom.html','words.js','tide.html','tide-engine.js']);
});

test('failed upgrades never remove the previous playable game or activate partial downloads',async () => {
  for (const overrides of [
    {'':login,'index.html':login}, {'library.js':login},
    {'icon-180.png':() => new Response(null,{status:404})},
    {quotaError:'https://test.example/library.css'},
    {'engine.js':login}, {quotaError:'https://test.example/forest.webp'}
  ]) {
    const sw = setup('/',overrides);
    await sw.legacy();
    await assert.rejects(sw.fire('install'));
    assert.deepEqual(sw.calls,[]);
    assert.deepEqual(await sw.caches.keys(),[sw.prefix+'4']);
    const previous = await sw.caches.open(sw.prefix+'4');
    assert.equal(await (await previous.match(sw.url('index.html'))).text(),'Previous Solitaire');
  }
});

test('failed saves reject login pages and quota errors without touching a different game',async () => {
  for (const overrides of [
    {'bloom.html':login,'bloom':login}, {'words.js':login},
    {'garden.webp':login}, {quotaError:'https://test.example/bloom.css'}
  ]) {
    const sw = setup('/',overrides);
    await sw.start();
    await sw.save('tide');
    const info = await sw.save('bloom');
    assert.ok(info.error);
    assert.deepEqual((await sw.message()).games,['tide']);
    assert.ok(!await sw.caches.has(sw.version+':bloom'));
    sw.navigator.onLine = false;
    await checkOfflineFiles(sw,['index.html','tide.html','tide-engine.js']);
  }
});

test('eviction invalidates only the damaged pack until a fresh save, shell eviction affects readiness',async () => {
  const redirect = () => { throw Error('Redirect'); };
  const sw = setup('/',{'':redirect,'bloom.html':redirect});
  await sw.start();
  await sw.save('bloom');
  const bloom = await sw.caches.open(sw.version+':bloom');
  await bloom.delete(sw.url('words.js'));
  const damaged = await sw.message();
  assert.equal(damaged.ready,true);
  assert.deepEqual(damaged.games,[]);
  sw.navigator.onLine = false;
  const fallback = await sw.get('bloom.html');
  assert.equal(fallback.headers.get('location'),sw.url('./?unavailable=bloom'),
    'Direct offline navigation must not load a partial game');
  sw.navigator.onLine = true;
  assert.deepEqual((await sw.save('bloom')).games,['bloom']);
  const cache = await sw.caches.open(sw.version);
  await cache.delete(sw.url('library.css'));
  assert.equal((await sw.message()).ready,false);
  assert.equal((await sw.save('bloom')).ready,true);
  sw.navigator.onLine = false;
  await checkOfflineFiles(sw,['library.css','bloom.html','words.js']);
});

test('only recognised same-origin GET requests are intercepted',async () => {
  const sw = setup('/games/');
  await sw.start();
  const count = sw.requests.length;
  for (const endpoint of ['sw.js','/signin','api/score','../index.html','nested/style.css','https://other.example/games/']) {
    assert.equal(sw.get(endpoint),undefined);
  }
  assert.equal(sw.get('',{method:'POST'}),undefined);
  assert.equal(sw.get('',{mode:'cors',destination:''}),undefined);
  assert.equal(sw.requests.length,count);
});

test('the offline client sends requests over MessageChannel and respects overlapping save/remove order',async () => {
  const sw = setup();
  await sw.start();
  const controller = {postMessage(data,ports) { sw.fire('message',{data,ports}); }};
  const code = read('offline.js').toString().replace(/^export /gm,'');
  const client = vm.runInNewContext(code+'\n({libraryStatus, changeOffline})', {
    navigator:{serviceWorker:{controller,register:async()=>({})}}, isSecureContext:true,
    MessageChannel,setTimeout,clearTimeout
  });
  assert.equal((await client.libraryStatus()).build,build);
  const [saved,removed] = await Promise.all([client.changeOffline('tide',false),client.changeOffline('tide',true)]);
  assert.deepEqual(saved.games,['tide']);
  assert.deepEqual(removed.games,[]);
  assert.deepEqual((await client.libraryStatus()).games,[]);
  const count = sw.requests.length;
  assert.ok((await client.changeOffline('not-a-game',false)).error);
  assert.equal(sw.requests.length,count);
});

test('checking for updates waits for a complete active copy controlling the page', async()=>{
  const worker = Object.assign(new EventTarget(), {
    state:'installing',
    postMessage(data, [port]){
      assert.equal(data,'canopy-status');
      port.postMessage({ready:true,build,games:[]});
      port.close();
    }
  });
  const sw = Object.assign(new EventTarget(),{
    controller:{},
    async register(){return {async update(){this.installing=worker}}}
  });
  const code=read('offline.js').toString().replace(/^export /gm,'');
  const pending=vm.runInNewContext(code+'\ncheckForUpdate()', {
    navigator:{serviceWorker:sw},MessageChannel,setTimeout,clearTimeout
  });
  await new Promise(resolve=>setImmediate(resolve));
  worker.state='activated';
  worker.dispatchEvent(new Event('statechange'));
  await new Promise(resolve=>setImmediate(resolve));
  sw.controller=worker;
  sw.dispatchEvent(new Event('controllerchange'));
  assert.equal(await pending,build);
});

test('each endless download works by itself and keeps the shared files if the other is removed',async()=>{
  for(const id of ['tide','wind']){
    const sw=setup('/library/');
    await sw.start();
    const other=id==='tide'?'wind':'tide';
    const own=['endless.js','endless.css',id+'.html',id+'.js',id+'-engine.js',id+'-generator.js'];
    if(id==='wind')own.push('wind-lexicon.js');
    assert.deepEqual((await sw.save(id)).games,[id]);
    assert.ok(!sw.requests.some(url=>url.includes(other+'-generator.js')||url.includes('words.js')));
    sw.navigator.onLine=false;
    await checkOfflineFiles(sw,own);
    sw.navigator.onLine=true;
    await sw.save(other);
    await sw.remove(other);
    sw.navigator.onLine=false;
    await checkOfflineFiles(sw,own);
    assert.deepEqual((await sw.message()).games,[id]);
  }
});

test('a v5 user upgrades both saved games to endless mode without installing any others',async()=>{
  const sw=setup();
  const old=sw.prefix+'5';
  await sw.caches.open(old);
  for(const id of ['tide','wind']){
    const cache=await sw.caches.open(old+':'+id);
    await cache.put(sw.url(id+'.html'),new Response('v5'));
  }
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['tide','wind']);
  for(const name of Object.keys(additions)){
    assert.ok(sw.requests.includes(sw.url(cover(name))));
    assert.ok(!sw.requests.includes(sw.url(name+'.html')));
    for(const file of additions[name])assert.ok(!sw.requests.includes(sw.url(file)));
  }
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['tide-generator.js','wind-generator.js','wind-lexicon.js','endless.css','endless.js']);
  assert.ok(!(await sw.caches.keys()).includes(old));
});

test('the v6 upgrade refreshes only the selected games and adds the orchard cover to the library',async()=>{
  const sw=setup('/library/');
  const previous=sw.prefix+'6';
  const selected=['glow','sudoku'];
  await sw.caches.open(previous);
  for(const id of selected){
    const old=await sw.caches.open(previous+':'+id);
    await old.put(sw.url(id+'.html'),new Response('v6'));
  }
  await sw.start();
  const status=await sw.message();
  assert.equal(status.build,build);
  assert.deepEqual(status.games.sort(),selected);
  const updated=selected.flatMap(id=>[id+'.html',id+'.css',id+'.js',id+'-engine.js',...additions[id]]);
  const requested=sw.requests.map(url=>url.slice(sw.scope.length)||'index.html');
  assert.deepEqual(requested.sort(),[...shell,...updated].sort());
  assert.deepEqual((await sw.caches.keys()).sort(),[sw.version,...selected.map(id=>sw.version+':'+id)].sort());
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,[...shell,...updated]);
  const fallback=await sw.get('orchard.html');
  assert.equal(fallback.headers.get('location'),sw.url('./?unavailable=orchard'));
});

for(const [id,extras] of Object.entries(additions)){
  test(id+' downloads only its own files and starts offline with no other games installed', async()=>{
    const sw=setup('/library/');
    await sw.start();
    const before=sw.requests.length;
    const pack=[id+'.html',id+'.css',id+'.js',id+'-engine.js',...extras];
    assert.deepEqual((await sw.save(id)).games,[id]);
    assert.deepEqual(sw.requests.slice(before).sort(),pack.map(sw.url).sort());
    sw.navigator.onLine=false;
    // A module accidentally imported from another pack would only break
    // when this is the sole game installed. Check local page dependencies.
    for(const file of pack.filter(name=>/\.(js|html|css)$/.test(name))){
      const refs=read(file).toString().matchAll(/(?:from\s*|import\s*\(?|src=|href=|url\()\s*['"]?\.\/([\w.-]+)/g);
      for(const [,asset] of refs)assert.ok(shell.includes(asset)||pack.includes(asset),file+' requires '+asset);
    }
    await checkOfflineFiles(sw,[...shell,...pack]);
    const clean=await sw.get(id);
    assert.deepEqual(Buffer.from(await clean.arrayBuffer()),read(id+'.html'));
    assert.deepEqual((await sw.remove(id)).games,[]);
    assert.ok(!await sw.caches.has(sw.version+':'+id));
    const fallback=await sw.get(id+'.html');
    assert.equal(fallback.headers.get('location'),sw.url('./?unavailable='+id));
    await checkOfflineFiles(sw,['index.html',cover(id)]);
  });
}

test('the 3D renderer is opt-in and its failure never damages another saved game',async()=>{
  const threeGames=['motor','golf','kickabout','rally','snooker'];
  for(const name of files.filter(f=>/\.(js|html)$/.test(f)&&!threeGames.some(id=>f.startsWith(id)))){
    assert.doesNotMatch(read(name).toString(),/\.\/(?:three\.module\.min|snooker-view|rally-view|rally-pip)\.js/,name);
  }
  const sw=setup('/',{'three.module.min.js':login});
  await sw.start();
  const others=games.filter(id=>!threeGames.includes(id));
  for(const id of others)assert.ok((await sw.save(id)).games.includes(id));
  for(const file of threeGames.flatMap(id=>additions[id]))assert.ok(!sw.requests.includes(sw.url(file)));
  for(const id of threeGames){
    const failed=await sw.save(id);
    assert.ok(failed.error);
    assert.deepEqual(failed.games.sort(),others.sort());
    assert.ok(!await sw.caches.has(sw.version+':'+id));
  }
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,others.map(id=>id+'.html'));
});

test('upgrading from v7 keeps a saved Orchard Rush but offers all four new games separately',async()=>{
  const sw=setup('/home/');
  const previous=sw.prefix+'7';
  await sw.caches.open(previous);
  await sw.caches.open(previous+':orchard');
  await sw.start();
  assert.deepEqual((await sw.message()).games,['orchard']);
  for (const id of ['flowers','summit','jade','loose']) {
    assert.ok(sw.requests.includes(sw.url(id+'-cover.webp')));
    assert.ok(!sw.requests.some(path=>path.includes('/'+id+'.')||path.includes('/'+id+'-engine.')));
  }
  await sw.save('flowers');
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['flowers.html','flowers-engine.js','orchard.html','orchard-engine.js']);
  assert.deepEqual((await sw.remove('flowers')).games,['orchard']);
  await checkOfflineFiles(sw,['orchard.html','orchard.js','orchard.webp']);
});

test('v8 upgrade keeps existing downloads, includes offline privacy and offers the new games separately',async()=>{
  const sw=setup('/library/');
  const previous=sw.prefix+'8';
  await sw.caches.open(previous);
  for(const id of ['jade','flowers'])await sw.caches.open(previous+':'+id);
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['flowers','jade']);
  assert.ok(!sw.requests.some(path=>/\/(cats|slip)(\.|-engine)/.test(path)));
  sw.navigator.onLine=false;
  const privacy=await sw.get('privacy');
  assert.match(await privacy.text(),/id="privacy"/);
  await checkOfflineFiles(sw,['privacy.html','privacy.css','brand.css','pip.webp','Outfit-OFL.txt','Three-LICENSE.txt','Wordnik-LICENSE.txt','jade.html','flowers.html']);
  const pages=files.filter(name=>name.endsWith('.html'));
  for(const file of pages)assert.match(read(file).toString(),/name="robots" content="noindex,\s*nofollow"/,file);
  assert.match(read('index.html').toString(),/href=".\/privacy.html"/);
  assert.doesNotMatch(read('library.js').toString(),/private site/i);
  assert.match(read('Wordnik-LICENSE.txt').toString(),/Copyright \(c\) 2020 Wordnik/);
});

test('a mismatched release cannot replace the old catalogue or install a reload loop',async()=>{
  const network={};
  const sw=setup('/',network);await sw.start();
  await sw.save('cats');
  const keys=await sw.caches.keys();
  sw.upgrade();
  network['library.js']=()=>new Response(read('library.js'),{headers:{'Content-Type':'text/javascript'}});
  await assert.rejects(sw.fire('install'),/Unexpected game asset/);
  assert.deepEqual(await sw.caches.keys(),keys);
});

test('changing offline choices during an update preserves the newer choice for the retry',async()=>{
  const network={};
  const sw=setup('/',network);await sw.start();
  await sw.save('tide');sw.upgrade();
  network['tide.js']=async()=>{
    await sw.caches.delete(sw.version+':tide');
    return new Response(read('tide.js'),{headers:{'Content-Type':'text/javascript'}});
  };
  await assert.rejects(sw.fire('install'),/selection changed/);
  assert.deepEqual(await sw.caches.keys(),[sw.version]);
  await sw.fire('install');await sw.fire('activate');
  assert.deepEqual((await sw.message()).games,[]);
});

test('concurrent automatic and manual checks use one registration and one update',async()=>{
  let registrations=0,updates=0;
  const worker=Object.assign(new EventTarget(),{state:'activated',postMessage(_,ports){
    ports[0].postMessage({build,ready:true,games:[]});ports[0].close();
  }});
  const sw=Object.assign(new EventTarget(),{controller:worker,async register(){
    registrations++;
    return {active:worker,async update(){updates++;}};
  }});
  const code=read('offline.js').toString().replace(/^export /gm,'');
  const check=vm.runInNewContext(code+'\ncheckForUpdate',{navigator:{serviceWorker:sw},MessageChannel,setTimeout,clearTimeout});
  assert.deepEqual(await Promise.all([check(),check(),check()]),[build,build,build]);
  assert.equal(registrations,1);
  assert.equal(updates,1);
  await check();
  assert.equal(updates,2);
});

test('upgrading a v9 Catnap download installs the new controls and large quilts together offline',async()=>{
  const sw=setup('/library/');
  const previous=sw.prefix+'9';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':cats');
  await old.put(sw.url('cats.js'),new Response('old controls'));
  await sw.start();
  const info=await sw.message();
  assert.equal(info.build,build);
  assert.deepEqual(info.games,['cats']);
  assert.ok(!(await sw.caches.keys()).includes(previous+':cats'));
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['cats.html','cats.js','cats.css','cats-engine.js','entry.js','offline.js']);
  const html=await (await sw.get('cats')).text();
  assert.match(html,/Double-tap/);
  assert.doesNotMatch(html,/Moonlight/);
});

test('v10 downloads receive the timed maze and new swap rules together for offline play',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'10';
  await sw.caches.open(previous);
  for(const id of ['slip','orchard']){
    const prior=await sw.caches.open(previous+':'+id);
    await prior.put(sw.url(id+'-engine.js'),new Response('old rules'));
  }
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['orchard','slip']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['slip.html','slip.js','slip.css','slip-engine.js',
    'orchard.html','orchard.js','orchard-engine.js','orchard-fruit.js']);
  assert.match(await (await sw.get('slip')).text(),/id="strikes"/);
  assert.match(await (await sw.get('orchard.js')).text(),/No match. No move used./);
});

test('v11 offline Snooker receives shot drills, controls, spin physics and renderer together',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'11';
  await sw.caches.open(previous);
  const prior=await sw.caches.open(previous+':snooker');
  await prior.put(sw.url('snooker.js'),new Response('old controls'));
  await sw.start();
  assert.deepEqual((await sw.message()).games,['snooker']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['snooker.html','snooker.js','snooker.css','snooker-engine.js',...additions.snooker]);
  assert.match(await (await sw.get('snooker')).text(),/id="pull"/);
});

test('v12 Snooker upgrades the shared geometry and always-visible spin control offline',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'12';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':snooker');
  await old.put(sw.url('snooker.html'),new Response('old shot controls'));
  await sw.start();
  assert.deepEqual((await sw.message()).games,['snooker']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['snooker-table.js','snooker-engine.js','snooker-view.js','snooker.js','snooker.css']);
  const html=await (await sw.get('snooker')).text();
  assert.match(html,/id="contact"/);
  assert.match(html,/id="pull"/);
  assert.doesNotMatch(html,/id="(power|strike)"/);
});

test('v14 Snooker upgrades with the computer opponents and their portraits offline',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'14';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':snooker');
  await old.put(sw.url('snooker.html'),new Response('old frame selector'));
  await sw.start();
  assert.deepEqual((await sw.message()).games,['snooker']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['snooker.html','snooker.js','snooker-cpu.js','snooker-portraits.svg']);
  assert.match(await (await sw.get('snooker')).text(),/id="rivals"/);
  const art=await (await sw.get('snooker-portraits.svg')).text();
  for(const name of ['pip','ash','ivy','rowan'])assert.ok(art.includes('symbol id="'+name+'"'));
});

test('v16 offline Slipstream updates the maze generator and touch controls together',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'16';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':slip');
  await old.put(sw.url('slip.html'),new Response('old maze'));
  await sw.start();
  assert.deepEqual((await sw.message()).games,['slip']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['slip.html','slip.js','slip.css','slip-engine.js']);
  assert.match(await (await sw.get('slip')).text(),/id="zoom"/);
});

test('v17 offline Slipstream and Tideways upgrade together with layers and large Endless grids',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'17';
  await sw.caches.open(previous);
  for(const id of ['tide','slip']){
    const old=await sw.caches.open(previous+':'+id);
    await old.put(sw.url(id+'.html'),new Response('old puzzle'));
  }
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['slip','tide']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['tide.html','tide.css','tide.js','tide-engine.js','tide-generator.js','endless.js','endless.css',
    'slip.html','slip-engine.js','slip.js','slip.css']);
  assert.match(await (await sw.get('tide')).text(),/id="lens"/);
  assert.match(await (await sw.get('slip')).text(),/id="decks"/);
});

test('v18 offline Slipstream regains the coastal theme with working layer and pipe assets',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'18';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':slip');
  await old.put(sw.url('slip.html'),new Response('old theme'));
  await sw.start();
  assert.deepEqual((await sw.message()).games,['slip']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['slip.html','slip-engine.js','slip.js','slip.css']);
  const html=await (await sw.get('slip')).text();
  for(const id of ['coast','decks','pipes','freeze','pause'])assert.ok(html.includes('id="'+id+'"'));
});

test('v19 offline Slipstream upgrades the lock controls and engine together',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'19';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':slip');
  await old.put(sw.url('slip.html'),new Response('old boards'));
  await sw.start();
  assert.deepEqual((await sw.message()).games,['slip']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['slip.html','slip-engine.js','slip.js','slip.css']);
  assert.match(await (await sw.get('slip')).text(),/id="locks"/);
  assert.match(await (await sw.get('slip-engine.js')).text(),/board\.locks/);
  assert.match(await (await sw.get('slip.js')).text(),/lockArt/);
});

test('v20 upgrades selected games, the Orchard trail and shared audio together for offline use',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'20';
  const library=await sw.caches.open(previous);
  await library.put(sw.url('entry.js'),new Response('silent'));
  for(const id of ['orchard','cats']){
    const old=await sw.caches.open(previous+':'+id);
    await old.put(sw.url(id+'.js'),new Response('v20'));
  }
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['cats','orchard']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['library.js','entry.js','cats.js','orchard.html','orchard-engine.js','orchard.js',
    'orchard-trail.js','orchard-art.css','orchard-art.js','orchard.css','orchard-fruit.js']);
  assert.match(await (await sw.get('entry.js')).text(),/canopySound/);
  assert.match(await (await sw.get('orchard')).text(),/id="map"/);
});

test('v21 upgrades Catnap hearts and Slipstream automatic exits for offline play',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'21';
  await sw.caches.open(previous);
  for(const id of ['cats','slip']){
    const old=await sw.caches.open(previous+':'+id);
    await old.put(sw.url(id+'.js'),new Response('v21'));
  }
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['cats','slip']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['cats.html','cats.css','cats-engine.js','cats.js',
    'slip.html','slip-engine.js','slip.js','slip.css']);
  assert.match(await (await sw.get('cats')).text(),/id="hearts"/);
  assert.match(await (await sw.get('cats.js')).text(),/outOfHearts/);
  assert.match(await (await sw.get('slip')).text(),/automatically/);
  assert.match(await (await sw.get('slip-engine.js')).text(),/waitingExits/);
});

test('v22 keeps existing knots and snooker downloads, with five opt-in games',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'22';
  await sw.caches.open(previous);
  for(const id of ['loose','snooker'])await sw.caches.open(previous+':'+id);
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['loose','snooker']);
  for(const id of ['crown','fern','marbles','prism','gems']){
    assert.ok(sw.requests.includes(sw.url(id+'-cover.webp')));
    assert.ok(!sw.requests.includes(sw.url(id+'.html')));
  }
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['loose.html','loose.js','loose-engine.js','snooker.js','snooker-engine.js','library.js']);
  assert.match(await (await sw.get('snooker.js')).text(),/foulStatus/);
  assert.match(await (await sw.get('loose-engine.js')).text(),/blocker/);
});
test('removing a second tabletop game leaves shared files usable offline',async()=>{
  const sw=setup('/library/');await sw.start();
  for(const id of ['prism','fern','gems'])await sw.save(id);
  await sw.remove('prism');await sw.remove('gems');
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['fern.html','fern.js','fern.css','fern-engine.js',...tabletop]);
});

test('v23 downloads refresh without installing Rally until the player chooses it',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'23';
  await sw.caches.open(previous);
  for(const id of ['crown','snooker'])await sw.caches.open(previous+':'+id);
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['crown','snooker']);
  assert.ok(sw.requests.includes(sw.url('rally-cover.webp')));
  assert.ok(!sw.requests.some(path=>/\/rally(?:\.|-view\.|-engine\.|-pip\.|-sky\.)/.test(path)));
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['rally-cover.webp','crown.html','snooker.html','three.module.min.js']);
  assert.equal((await sw.get('rally')).headers.get('location'),sw.url('./?unavailable=rally'));
});

for(const [keep,remove] of [['rally','snooker'],['snooker','rally'],['motor','kickabout'],['kickabout','motor']]){
  test('removing '+remove+' leaves '+keep+' and Three.js playable offline',async()=>{
    const sw=setup('/library/');
    await sw.start();
    await sw.save(keep);await sw.save(remove);
    assert.deepEqual((await sw.message()).games.sort(),[keep,remove].sort());
    sw.navigator.onLine=false;
    assert.deepEqual((await sw.remove(remove)).games,[keep]);
    await checkOfflineFiles(sw,[keep+'.html',keep+'.css',keep+'.js',keep+'-engine.js',...additions[keep]]);
    assert.equal((await sw.get(remove)).headers.get('location'),sw.url('./?unavailable='+remove));
  });
}

test('v24 retains Rally and offers Alibi as a separate offline download',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'24';
  await sw.caches.open(previous);
  await sw.caches.open(previous+':rally');
  await sw.start();
  assert.deepEqual((await sw.message()).games,['rally']);
  assert.ok(sw.requests.includes(sw.url('alibi-cover.webp')));
  assert.ok(!sw.requests.some(path=>/\/alibi(?:\.|-engine\.|-cases\.)/.test(path)));
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['alibi-cover.webp','rally.html','rally-engine.js','rally-view.js','three.module.min.js']);
  assert.equal((await sw.get('alibi')).headers.get('location'),sw.url('./?unavailable=alibi'));
});

test('v25 players get the timed Rally modes and keep their own offline downloads',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'25';
  for(const suffix of ['',':rally',':alibi'])await sw.caches.open(previous+suffix);
  await sw.start();sw.navigator.onLine=false;
  assert.deepEqual((await sw.message()).games.sort(),['alibi','rally']);
  await checkOfflineFiles(sw,['rally.html','rally.css','rally.js','rally-engine.js','rally-view.js','rally-pip.js','three.module.min.js','alibi.js']);
  assert.match(await (await sw.get('rally-engine.js')).text(),/name:'Ace'/);
  assert.match(await (await sw.get('rally.html')).text(),/id="zone"/);
});

test('v26 upgrade offers Kickabout without installing it alongside saved games',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'26';
  for(const suffix of ['',':rally',':tide'])await sw.caches.open(previous+suffix);
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['rally','tide']);
  assert.deepEqual(sw.requests.filter(url=>url.includes('/kickabout')), [sw.url('kickabout-cover.webp')]);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['kickabout-cover.webp','rally.html','rally-view.js','tide.html','tide-engine.js']);
  assert.equal((await sw.get('kickabout')).headers.get('location'),sw.url('./?unavailable=kickabout'));
  sw.navigator.onLine=true;
  assert.deepEqual((await sw.save('kickabout')).games.sort(),['kickabout','rally','tide']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['kickabout.html','kickabout.css','kickabout.js','kickabout-engine.js',...additions.kickabout]);
  assert.deepEqual((await sw.remove('kickabout')).games.sort(),['rally','tide']);
  await checkOfflineFiles(sw,['rally.html','tide.html','kickabout-cover.webp']);
});

test('v27 update keeps Kickabout offline with both timed formats and first to three',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'27';
  for(const suffix of ['',':kickabout',':alibi'])await sw.caches.open(previous+suffix);
  await sw.start();sw.navigator.onLine=false;
  assert.deepEqual((await sw.message()).games.sort(),['alibi','kickabout']);
  await checkOfflineFiles(sw,['kickabout.html','kickabout.css','kickabout.js','kickabout-engine.js',...additions.kickabout,'alibi.html']);
  const html=await (await sw.get('kickabout.html')).text();
  for(const id of ['matchClock','duration180','duration300','duration0'])assert.ok(html.includes('id="'+id+'"'));
  assert.match(await (await sw.get('kickabout-engine.js')).text(),/g\.remaining/);
});

test('v28 updates bring all bouquet art and pitch-level football offline while golf remains optional',async()=>{
 const sw=setup('/library/'),previous=sw.prefix+'28';
 for(const suffix of ['',':flowers',':kickabout'])await sw.caches.open(previous+suffix);
 await sw.start();sw.navigator.onLine=false;
 assert.deepEqual((await sw.message()).games.sort(),['flowers','kickabout']);
 await checkOfflineFiles(sw,['flowers.html','flowers.js','kickabout.js',...additions.flowers,...additions.kickabout]);
 assert.equal((await sw.get('golf')).headers.get('location'),sw.url('./?unavailable=golf'));
 sw.navigator.onLine=true;
 await sw.save('golf');await sw.remove('kickabout');sw.navigator.onLine=false;
 await checkOfflineFiles(sw,['golf.html','golf.js','golf.css','golf-engine.js',...additions.golf]);
});

test('v29 refreshes the three updated games and keeps Spider separate from Klondike', async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'29';
  const selected=['golf','kickabout','orchard','solitaire'];
  await sw.caches.open(previous);
  for(const id of selected){
    const old=await sw.caches.open(previous+':'+id);
    await old.put(sw.url(id+'.html'),new Response('v29'));
  }
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),selected);
  assert.ok(!sw.requests.includes(sw.url('spider.js')));
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['spider-cover.svg','golf-trees.js','golf-view.js','kickabout-engine.js','kickabout-view.js','orchard.html','orchard-trail.js','solitaire.html','app.js']);
  assert.equal((await sw.get('spider')).headers.get('location'),sw.url('./?unavailable=spider'));
  sw.navigator.onLine=true;
  assert.deepEqual((await sw.save('spider')).games.sort(),[...selected,'spider']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['spider.html','spider-engine.js','spider.js','spider.css']);
  assert.deepEqual((await sw.remove('spider')).games.sort(),selected);
  await checkOfflineFiles(sw,['solitaire.html','app.js','engine.js','spider-cover.svg']);
});

test('v31 upgrade keeps Spider, adds the Barnstack cover and offers the full game separately',async()=>{
  const failures={};
  const sw=setup('/library/',failures),previous=sw.prefix+'31';
  await sw.caches.open(previous);
  await sw.caches.open(previous+':spider');
  await sw.start();
  assert.deepEqual((await sw.message()).games,['spider']);
  assert.deepEqual(sw.requests.filter(url=>url.includes('barnstack')), [sw.url('barnstack-cover.webp')]);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['spider.html','spider-engine.js','barnstack-cover.webp']);
  assert.equal((await sw.get('barnstack')).headers.get('location'),sw.url('./?unavailable=barnstack'));
  sw.navigator.onLine=true;
  failures['barnstack-farm.webp']=login;
  const failed=await sw.save('barnstack');
  assert.ok(failed.error);
  assert.deepEqual(failed.games,['spider']);
  assert.ok(!await sw.caches.has(sw.version+':barnstack'));
  delete failures['barnstack-farm.webp'];
  assert.deepEqual((await sw.save('barnstack')).games.sort(),['barnstack','spider']);
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['barnstack.html','barnstack.css','barnstack.js','barnstack-engine.js',...additions.barnstack]);
  assert.deepEqual((await sw.remove('barnstack')).games,['spider']);
  await checkOfflineFiles(sw,['barnstack-cover.webp','spider.html','spider.js']);
});

test('v35 upgrades Snowdrop downloads to Barnstack, preserves old links and keeps future upgrades working',async()=>{
  const network={'barnstack-farm.webp':login};
  const sw=setup('/library/',network),previous=sw.prefix+'35';
  await sw.caches.open(previous);
  const old=await sw.caches.open(previous+':snowdrop');
  await old.put(sw.url('snowdrop.html'),new Response('previous game'));
  await sw.caches.open(previous+':spider');
  const original=await sw.caches.keys();
  await assert.rejects(sw.fire('install'),/Unexpected game asset/);
  assert.deepEqual(await sw.caches.keys(),original);
  assert.equal(await (await old.match(sw.url('snowdrop.html'))).text(),'previous game');
  delete network['barnstack-farm.webp'];
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['barnstack','spider']);
  assert.ok(!sw.requests.some(path=>path.includes('snowdrop')));
  assert.ok(!await sw.caches.has(previous+':snowdrop'));
  sw.navigator.onLine=false;
  const before=sw.requests.length;
  for(const path of ['snowdrop','snowdrop.html']){
    const redirect=await sw.get(path+'?from=home');
    assert.equal(redirect.status,302);
    const location=redirect.headers.get('location');
    assert.equal(location,sw.url('barnstack?from=home'));
    assert.deepEqual(Buffer.from(await (await sw.get(location)).arrayBuffer()),read('barnstack.html'));
    assert.equal(sw.get(path,{mode:'cors',destination:''}),undefined);
  }
  assert.equal(sw.requests.length,before);
  sw.navigator.onLine=true;
  sw.upgrade();
  await sw.fire('install');
  await sw.fire('activate');
  assert.deepEqual((await sw.message()).games.sort(),['barnstack','spider']);
  assert.deepEqual((await sw.remove('snowdrop')).games,['spider']);
  assert.deepEqual((await sw.save('snowdrop')).games.sort(),['barnstack','spider']);
});

test('a Snowdrop selection change during the rename cancels the upgrade in either direction',async()=>{
  for(const selected of [true,false]){
    const network={};
    const sw=setup('/',network),previous=sw.prefix+'35',legacy=previous+':snowdrop';
    await sw.caches.open(previous);
    if(selected)await sw.caches.open(legacy);
    network['barnstack-cover.webp']=async()=>{
      if(selected)await sw.caches.delete(legacy);
      else await sw.caches.open(legacy);
      return new Response(read('barnstack-cover.webp'),{headers:{'Content-Type':'image/webp'}});
    };
    await assert.rejects(sw.fire('install'),/selection changed/);
    assert.equal(await sw.caches.has(legacy),!selected);
    assert.equal(await sw.caches.has(sw.version),false);
    assert.equal(await sw.caches.has(sw.version+':barnstack'),false);
    delete network['barnstack-cover.webp'];
    await sw.start();
    assert.deepEqual((await sw.message()).games,selected?[]:['barnstack']);
  }
});

test('Cloudflare redirects legacy game links to Barnstack before a service worker exists',()=>{
  const routes=read('_redirects').toString().split('\n').map(line=>line.trim().split(/\s+/));
  for(const path of ['/snowdrop','/snowdrop.html']){
    assert.deepEqual(routes.find(([from])=>from===path),[path,'/barnstack','302']);
  }
});

test('v38 keeps downloaded Barnstack and Kickabout, with both new games optional',async()=>{
  const sw=setup('/library/'),previous=sw.prefix+'38';
  for(const suffix of ['',':barnstack',':kickabout'])await sw.caches.open(previous+suffix);
  await sw.start();
  assert.deepEqual((await sw.message()).games.sort(),['barnstack','kickabout']);
  for(const id of ['motor','moonmoth']){
    assert.deepEqual(sw.requests.filter(url=>url.startsWith(sw.url(id))),[sw.url(cover(id))]);
  }
  sw.navigator.onLine=false;
  await checkOfflineFiles(sw,['barnstack.html','barnstack-engine.js','kickabout.html',
    'kickabout-models.js','motor-cover.webp','moonmoth-cover.webp']);
  for(const id of ['motor','moonmoth']){
    assert.equal((await sw.get(id)).headers.get('location'),sw.url('./?unavailable='+id));
  }
});
