// Snapshot only the published, same-origin PWA. No HTML or JS from the site
// is evaluated. This runs before the workflow receives its GitHub credential.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const base = new URL('https://canopy-solitaire.dewyturtle8.chatgpt.site/');
const version = Number(process.argv[2]);
assert(Number.isSafeInteger(version) && version >= 29);
const record = JSON.parse(await readFile('.canopy/releases.json','utf8')).releases.find(r=>r.version===version);
const formats = {
  html: /text\/html/, js: /(javascript|ecmascript|text\/plain)/, css: /text\/css/,
  webmanifest: /json|manifest/, json: /json/, txt: /text\/plain/, svg: /image\/svg/,
  webp: /image\/webp/, png: /image\/png/, jpg: /image\/jpeg/, jpeg: /image\/jpeg/,
  woff2: /font|woff/, ico: /image/, mp3: /audio/, ogg: /audio/, wav: /audio/
};
const filename = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,100}\.([a-z0-9]+)$/;
function allowed(name) {
  const match = filename.exec(name);
  return match && !name.includes('..') && Object.hasOwn(formats, match[1]);
}
const sum = bytes => createHash('sha256').update(bytes).digest('hex');
const build = bytes => Number(bytes.toString().match(/\bconst\s+build\s*=\s*(\d+)/)?.[1]);
const files = new Map();
const sleep = n => new Promise(resolve => setTimeout(resolve, n));

async function request(name) {
  assert(allowed(name));
  let url = new URL(name, base);
  assert.equal(url.origin,base.origin);
  for (let attempt=0; attempt<4; attempt++) {
    let reply;
    try {
      reply = await fetch(url, {redirect:'manual', signal:AbortSignal.timeout(25000),
        headers:{'Cache-Control':'no-cache', 'User-Agent':'Canopy-release-backup/1.0'}});
    } catch (e) {
      if (attempt === 3) throw e;
      await sleep(1400 * (attempt+1));
      continue;
    }
    if ([301,302,307,308].includes(reply.status) && name.endsWith('.html')) {
      const next = new URL(reply.headers.get('location'), url);
      const clean = name==='index.html' ? '/' : '/'+name.slice(0,-5);
      assert(next.origin === base.origin && !next.username && !next.password &&
        !next.search && !next.hash && [clean,clean+'/'].includes(next.pathname),
        'Unexpected redirect for '+name+' to '+next.origin+next.pathname.slice(0,64));
      url = next;
      continue;
    }
    if (reply.status === 404) return null;
    if (reply.status === 429 || reply.status >= 500) {
      await sleep(2500 * (attempt+1)); continue;
    }
    if (reply.status !== 200) throw Error(name+' returned HTTP '+reply.status);
    const type = reply.headers.get('content-type')?.toLowerCase() || '';
    const ext = name.split('.').at(-1);
    if (type.startsWith('text/html') && ext !== 'html') {
      console.log('HTML fallback for '+name);
      return null;
    }
    if (!formats[ext].test(type) && !type.includes('application/octet-stream'))
      throw Error('Unexpected content type for '+name+': '+type.slice(0,55));
    const data = Buffer.from(await reply.arrayBuffer());
    assert(data.length && data.length < 16*1024*1024, 'Invalid file size for '+name);
    if (ext==='html') assert(/<html[\s>]/i.test(data.toString()) && /canopy/i.test(data.toString()),'Unexpected page '+name);
    else assert(!/^\s*<(?:!doctype html|html)/i.test(data.toString('utf8',0,200)), 'Unexpected HTML for '+name);
    if (ext==='webp') assert.equal(data.toString('ascii',8,12),'WEBP');
    if (ext==='png') assert.equal(data.toString('ascii',1,4),'PNG');
    if (ext==='woff2') assert.equal(data.toString('ascii',0,4),'wOF2');
    if (ext==='webmanifest'||ext==='json') JSON.parse(data.toString());
    return data;
  }
  throw Error('Could not download '+name);
}
function portable(name, data) {
  assert(data, 'Missing file '+name);
  if (!name.endsWith('.html')) return data;
  // Drop only the hosting provider's request-specific HTML injection.
  const source = data.toString('utf8');
  const html = source.replace(/<script>(?:(?!<\/script>)[\s\S])*?window\.__CF\$cv\$params=(?:(?!<\/script>)[\s\S])*?\/cdn-cgi\/challenge-platform\/scripts\/jsd\/main\.js(?:(?!<\/script>)[\s\S])*?<\/script>/g,'');
  assert(!html.includes('/cdn-cgi/challenge-platform/') && !html.includes('__CF$cv$params'), 'Unexpected host injection in '+name);
  const marker = name==='index.html' ? 'id="featured"' : name==='privacy.html' ? 'id="privacy"' : 'data-game="'+name.split('.')[0]+'"';
  assert(html.includes(marker), 'Missing game marker in '+name);
  return Buffer.from(html,'utf8');
}

const sw = await request('sw.js');
assert(sw && build(sw)===version,'Published service worker does not match release '+version);
const inventory = sw.toString().split(/const\s+games\s*=\s*Object.keys\(packs\)/);
assert.equal(inventory.length,2,'Inspect the new service worker file list before taking a snapshot');
const assets = new Set();
for (const [,file] of inventory[0].matchAll(/['"]([a-zA-Z0-9][a-zA-Z0-9._-]*\.[a-z0-9]+)['"]/g)) {
  assert(allowed(file),'Unsupported file '+file);
  assets.add(file);
}
assets.delete('sw.js');
const expected = record ? record.files - 1 : assets.size + 1;
assert.equal(assets.size+1,expected);
assert(expected>=175 && expected<1000);
files.set('sw.js',sw);
const pending = [...assets];
while (pending.length) {
  await Promise.all(pending.splice(0,4).map(async name=>{
    files.set(name,portable(name,await request(name)));
  }));
}
const names = [...files.keys()].sort();
console.log('Public files:',names.length,'expected:',expected);
for (const [file,bytes] of files) {
  if (!/\.(css|js|webmanifest|html|json)$/.test(file) || file==='three.module.min.js') continue;
  const src = bytes.toString();
  for (const [,ref] of src.matchAll(/['"\x60(](?:\.\/|\/)?([a-zA-Z0-9][a-zA-Z0-9._-]{0,100}\.[a-z0-9]+)(?=['"\x60)?#])/g)) {
    if (allowed(ref)) assert(files.has(ref),file+' references missing '+ref);
  }
  assert(!/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bgh[pousr]_[0-9a-zA-Z]{30,}\b|\bgithub_pat_[0-9a-zA-Z_]{60,}\b/.test(src),'Inspect possible secret in '+file);
}
assert.equal(build(files.get('library.js')),version);
assert.equal(build(files.get('app.js')),version);
for (const n of ['index.html','golf.html','kickabout.html','golf-engine.js','kickabout-engine.js','three.module.min.js','manifest.webmanifest']) assert(files.has(n),'Missing '+n);
assert.equal(names.length,expected,'Unexpected file count. Inspect the release before saving.');
assert.equal(sum(await request('sw.js')),sum(sw),'Release changed while downloading');
await mkdir('dist');
const entries = [];
for (const name of names) {
  const bytes = files.get(name);
  await writeFile('dist/'+name,bytes,{flag:'wx'});
  entries.push({name,bytes:bytes.length,sha256:sum(bytes)});
}
const total = entries.reduce((n,f)=>n+f.bytes,0);
console.log('Total static bytes:',total);
if (record) assert(total<record.bytes && total>record.bytes-expected*1600-24576,'Unexpected size compared to release archive');
await writeFile('.canopy/static-files.json',JSON.stringify({version, files:entries},null,2)+'\n');
