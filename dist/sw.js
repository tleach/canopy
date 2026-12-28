// Increase all build numbers together when shipping changes.
const build=40;
const scope = new URL(self.registration.scope);
// The cache namespace is shared with earlier installs to preserve downloaded games.
const prefix = 'canopy-solitaire:' + scope.href + ':';
const version = prefix + build;
const index = 'index.html';
const shell = [
  index,'library.js','library.css','offline.js','entry.js','manifest.webmanifest','Outfit.woff2','home.css',
  'privacy.html','privacy.css','brand.css','pip.webp','Outfit-OFL.txt','Three-LICENSE.txt','Wordnik-LICENSE.txt',
  'tile.svg','icon-180.png','icon-192.png','icon-512.png',
  'motor-cover.webp','moonmoth-cover.webp','barnstack-cover.webp','spider-cover.svg','golf-cover.webp','kickabout-cover.webp','rally-cover.webp','alibi-cover.webp','crown-cover.webp','marbles-cover.webp','fern-cover.webp','prism-cover.webp','gems-cover.webp',
  'solitaire-cover.webp','bloom-cover.webp','tide-cover.webp','wind-cover.webp',
  'glow-cover.webp','sudoku-cover.webp','snooker-cover.webp','orchard-cover.webp',
  'flowers-cover.webp','summit-cover.webp','jade-cover.webp','loose-cover.webp','cats-cover.webp','slip-cover.webp'
];
// Keep common mode controls in either pack so each download is self-contained.
const endless = ['endless.js','endless.css'];
const tabletop=['tabletop.css','tabletop.js'];
const packs = {
  motor:['motor.html','motor.css','motor.js','motor-engine.js','motor-view.js','motor-bikes.js','motor-scenery.js','motor-tracks.js','motor-paddock.webp','kickabout-models.js','three.module.min.js'],
  moonmoth:['moonmoth.html','moonmoth.css','moonmoth.js','moonmoth-engine.js'],
  barnstack:['barnstack.html','barnstack.css','barnstack.js','barnstack-engine.js','barnstack-art.js','barnstack-farm.webp'],
  spider:['spider.html','spider.css','spider.js','spider-engine.js'],
  golf:['golf.html','golf.css','golf.js','golf-engine.js','golf-view.js','golf-round.js','golf-course.js','golf-map.js','golf-landscape.js','golf-player.js','golf-trees.js','golf-sky.webp','three.module.min.js'],
  kickabout:['kickabout.html','kickabout.css','kickabout.js','kickabout-engine.js','kickabout-view.js','kickabout-players.js','kickabout-pitch.js','kickabout-park.js','kickabout-models.js','three.module.min.js'],
  rally:['rally.html','rally.css','rally.js','rally-engine.js','rally-view.js','rally-pip.js','rally-sky.webp','three.module.min.js'],
  alibi:['alibi.html','alibi.css','alibi.js','alibi-engine.js','alibi-cases.js'],
  crown:['crown.html','crown.css','crown.js','crown-engine.js'],
  marbles:['marbles.html','marbles.css','marbles.js','marbles-engine.js'],
  fern:['fern.html','fern.css','fern.js','fern-engine.js',...tabletop],
  prism:['prism.html','prism.css','prism.js','prism-engine.js',...tabletop],
  gems:['gems.html','gems.css','gems.js','gems-engine.js',...tabletop],
  solitaire:['solitaire.html','style.css','app.js','engine.js','forest.webp',
    'pines.svg','back.svg','king.svg','queen.svg','jack.svg'],
  bloom:['bloom.html','bloom.css','bloom.js','bloom-engine.js','words.js','garden.webp'],
  tide:['tide.html','tide.css','tide.js','tide-engine.js','tide-generator.js','ocean.webp',...endless],
  wind:['wind.html','wind.css','wind.js','wind-engine.js','wind-generator.js','wind-lexicon.js','peaks.webp',...endless],
  glow:['glow.html','glow.css','glow.js','glow-engine.js','grove.webp'],
  sudoku:['sudoku.html','sudoku.css','sudoku.js','sudoku-engine.js','mist.webp'],
  snooker:['snooker.html','snooker.css','snooker.js','snooker-engine.js','snooker-view.js','snooker-drills.js','snooker-table.js','snooker-cpu.js','snooker-portraits.svg','three.module.min.js'],
  orchard:['orchard.html','orchard.css','orchard.js','orchard-fruit.js','orchard-engine.js','orchard-art.js','orchard-art.css','orchard-trail.js','orchard.webp'],
  flowers:['flowers.html','flowers.css','flowers.js','flowers-engine.js','flowers-window.webp','flowers-poppy.webp','flowers-sunflower.webp','flowers-daisy.webp','flowers-rose.webp','flowers-hydrangea.webp','flowers-dahlia.webp','flowers-anemone.webp','flowers-peony.webp','flowers-lily.webp','flowers-gypsophila.webp','flowers-fern.webp','flowers-eucalyptus.webp','flowers-pampas.webp','flowers-berries.webp','flowers-bunny.webp'],
  summit:['summit.html','summit.css','summit.js','summit-engine.js'],
  jade:['jade.html','jade.css','jade.js','jade-engine.js'],
  loose:['loose.html','loose.css','loose.js','loose-engine.js'],
  cats:['cats.html','cats.css','cats.js','cats-engine.js'],
  slip:['slip.html','slip.css','slip.js','slip-engine.js']
};
const games=Object.keys(packs);
const url = file => new URL(file, scope).href;
const key = id => id ? version+':'+id : version;
const files = id => id ? packs[id] : shell;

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
  if (file.endsWith('.html')) {
    const html = new TextDecoder().decode(bytes);
    const marker=file===index ? 'id="featured"' : file==='privacy.html' ? 'id="privacy"' : 'data-game="'+file.split('.')[0]+'"';
    valid = type.includes('text/html') && html.includes(marker) && html.includes('content="anothergo.games"');
  } else if (type.includes('text/html')) {
    valid = false;
  } else if (file.endsWith('.js')) {
    valid = valid && /(?:java|ecma)script/.test(type) && !head.startsWith('<');
    if(file==='library.js')valid=valid&&head.includes('const build='+build+';');
  } else if (file.endsWith('.txt')) {
    valid=valid&&!head.startsWith('<');
  } else if (file.endsWith('.css')) {
    valid = valid && type.includes('text/css') && !head.startsWith('<');
  } else if (file.endsWith('.webmanifest')) {
    valid = JSON.parse(new TextDecoder().decode(bytes)).name === 'anothergo.games';
  } else if (file.endsWith('.woff2')) {
    valid = head.startsWith('wOF2');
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
  if (!file.endsWith('.html')) return download(file);
  // Some static hosts canonicalise a page URL to its extensionless form.
  const alias = file===index ? './' : file.slice(0,-5);
  try { return await download(file,file===index?alias:file); }
  catch { return download(file,file===index?file:alias); }
}

async function complete(id,keys) {
  if(!keys.includes(key(id)))return false;
  const cache=await caches.open(key(id));
  const saved=new Set((await cache.keys()).map(request=>request.url));
  return files(id).every(file=>saved.has(url(file)));
}

async function store(id){
  const list=files(id);
  const responses=await Promise.all(list.map(retrieve));
  const cache=await caches.open(key(id));
  const writes=await Promise.allSettled(list.map((file,i)=>cache.put(url(file),responses[i])));
  if(writes.some(result=>result.status==='rejected')){
    await caches.delete(key(id));
    throw Error('Could not save all files');
  }
}

// An upgrade keeps exactly the previously downloaded games. Existing
// single-game installations had a complete Solitaire copy by default.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const keys=await caches.keys();
    const previous=keys.filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
    const prior=Math.max(0,...previous.filter(k=>/^\d+$/.test(k)).map(Number).filter(n=>n<build));
    // Read the previous release's pack name for both the initial choice and
    // the final race check. Build 36 renamed Snowdrop to Barnstack.
    const priorKey=id=>prefix+prior+':'+(prior<36 && id==='barnstack'?'snowdrop':id);
    const chosen=games.filter(id=>prior && (prior<=4 ? id==='solitaire' : keys.includes(priorKey(id))));
    try {
      await store('');
      for(const id of chosen)await store(id);
      // A player can save or remove a game while the new files are downloading.
      // Keep the installed version if its selection changed, and retry next time.
      if(prior>4){
        const current=await caches.keys();
        if(games.some(id=>current.includes(priorKey(id))!==chosen.includes(id)))
          throw Error('Offline selection changed during installation');
      }
      await self.skipWaiting();
    }catch(error){
      await Promise.all(['',...chosen].filter(id=>!keys.includes(key(id))).map(id=>caches.delete(key(id))));
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const stale = (await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==version&&!k.startsWith(version+':'));
    await Promise.all(stale.map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const target = new URL(request.url);
  if (target.origin !== scope.origin || !target.pathname.startsWith(scope.pathname)) return;
  const path = target.pathname.slice(scope.pathname.length);
  // Mirror the host redirects for bookmarks opened without a connection.
  if ((path==='snowdrop'||path==='snowdrop.html') && request.mode==='navigate') {
    event.respondWith(Response.redirect(url('barnstack'+target.search)));
    return;
  }
  const file = !path ? index : games.includes(path)||path==='privacy' ? path+'.html' : path;
  const owners = games.filter(game=>packs[game].includes(file));
  const id = owners[0];
  if (!id&&!shell.includes(file)) return;
  const page=file.endsWith('.html');
  if (page && request.mode !== 'navigate' && request.destination !== 'document') return;
  event.respondWith((async () => {
    let cache;
    try {
      const keys=id?await caches.keys():[];
      // Never open a partially evicted pack offline. Its scripts might be gone.
      for(const owner of id?owners:['']){
        if(owner&&!keys.includes(key(owner)))continue;
        if(page&&owner&&!await complete(owner,keys))continue;
        cache=await caches.open(key(owner));
        const hit=await cache.match(url(file));
        if(hit)return hit;
      }
    } catch { /* Online play can continue when storage is disabled. */ }
    try {
      const fresh=await retrieve(file);
      if(cache)try{await cache.put(url(file),fresh.clone());}catch{}
      return fresh;
    } catch(error) {
      // Allow the host to request authentication when the online session expires.
      if(page&&id){
        try{return await fetch(request);}
        catch{return Response.redirect(url('./?unavailable='+id));}
      }
      throw error;
    }
  })());
});

async function status(){
  const keys=await caches.keys();
  const ready=await complete('',keys);
  const checks=await Promise.all(games.map(id=>complete(id,keys)));
  return {ready,build,games:games.filter((_,i)=>checks[i])};
}

// Serialise writes so that a late response from one tab cannot undo a removal.
let writes=Promise.resolve();
self.addEventListener('message', event=>{
  const {type,id:requested}=typeof event.data==='string'?{type:event.data}:event.data||{};
  // A previous library tab can still have a download prompt open.
  const id=requested==='snowdrop'?'barnstack':requested;
  const port=event.ports[0];
  if(!port||!['canopy-status','canopy-save','canopy-remove'].includes(type))return;
  const task=writes.then(async()=>{
    try{
      if(type!=='canopy-status'){
        if(!games.includes(id))throw Error('Unknown game');
        if(type==='canopy-remove')await caches.delete(key(id));
        else {
          const keys=await caches.keys();
          if(!await complete('',keys))await store('');
          if(!await complete(id,keys))await store(id);
        }
      }
      port.postMessage(await status());
    }catch{
      let current={ready:false,build,games:[]};
      try{current=await status();}catch{}
      port.postMessage({...current,error:true});
    }
  });
  if(type!=='canopy-status')writes=task.catch(()=>{});
  event.waitUntil(task);
});
