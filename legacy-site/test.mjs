import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import worker from './worker/index.js';

const from = 'https://old.example/';
const to = 'https://anothergo.games/';
const get = (path, method='GET') => worker.fetch(new Request(from + path, {method}));

test('GET and HEAD redirect only to the new domain, without sensitive parameters', async () => {
  const pages = 'alibi barnstack bloom cats crown fern flowers gems glow golf jade kickabout loose marbles orchard prism privacy rally slip snooker solitaire spider sudoku summit tide wind'.split(' ');
  for (const method of ['GET','HEAD']) {
    for (const path of ['', 'index.html', 'unknown', '/elsewhere.invalid', 'https://elsewhere.invalid', '%2f%2felsewhere.invalid']) {
      const res = get(path + '?example=private', method);
      assert.equal(res.status, 301);
      assert.equal(res.headers.get('Location'), to);
      assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
      assert.equal(await res.text(), '');
    }
    for (const page of [...pages, 'snowdrop']) {
      for (const suffix of ['', '/', '.html']) {
        const res = get(page + suffix + '?example=private', method);
        assert.equal(res.status, 301);
        assert.equal(res.headers.get('Location'), to + (page === 'snowdrop' ? 'barnstack' : page));
      }
    }
  }
  assert.equal(get('golf', 'POST').status, 405);
  assert.equal(get('golf', 'POST').headers.get('Location'), null);
});

async function install(online, build=31) {
  const res = get('sw.js?v=old');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Content-Type'), /javascript/);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal((await get('sw.js', 'HEAD').text()), '');
  const handlers = {};
  const prefix = 'canopy-solitaire:' + from + ':' + build;
  const files = new Map([
    [prefix, new Map([['index.html','library']])],
    [prefix + ':spider', new Map([['spider.html','game'], ['spider.js','code']])],
    ['other', new Map([['private.html','unrelated']])]
  ]);
  const caches = {
    keys:async () => [...files.keys()],
    match:async (url, opt) => {
      const value = files.get(opt.cacheName)?.get(url.slice(from.length));
      if (value) return new Response(value);
    }
  };
  let skipped = false, claimed = false;
  const self = {
    registration:{scope:from}, navigator:{onLine:online},
    skipWaiting:async () => {skipped=true;}, clients:{claim:async () => {claimed=true;}},
    addEventListener:(name, fn) => {handlers[name]=fn;}
  };
  const fetch = async req => {
    if (!online) throw Error('offline');
    return worker.fetch(req);
  };
  runInNewContext(await res.text(), {self, caches, fetch, URL, Response});
  async function dispatch(name, args={}) {
    let pending;
    const waitUntil = value => {pending = value;};
    handlers[name]({...args, waitUntil, respondWith:waitUntil});
    return pending;
  }
  await dispatch('install');
  await dispatch('activate');
  assert.ok(skipped && claimed);
  let status;
  await dispatch('message', {data:'canopy-status', ports:[{postMessage:msg=>{status=msg;}}]});
  assert.deepEqual([...status.games], ['spider']);
  assert.equal(status.build, online ? 32 : build);
  return (path,mode='navigate') => dispatch('fetch', {request:{url:from + path, method:'GET',mode}});
}

test('a previously installed copy can follow the 301 without breaking in-progress assets', async () => {
  const request = await install(true);
  const res = await request('spider.html');
  assert.equal(res.status,301);
  assert.equal(res.headers.get('Location'),to+'spider');
  assert.equal(await (await request('spider.js','cors')).text(),'code');
});

test('offline fallback can still use the old library and downloaded games', async () => {
  for (const build of [29, 31]) {
    const request = await install(false,build);
    assert.equal(await (await request('')).text(),'library');
    assert.equal(await (await request('spider')).text(),'game');
    assert.equal(await (await request('spider.html?offline')).text(),'game');
    assert.equal(await (await request('spider.js','cors')).text(),'code');
    assert.equal(await (await request('private.html')).text(),'library');
  }
});
