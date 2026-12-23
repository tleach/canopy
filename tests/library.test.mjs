import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const code = read('library.js').replace(/^import .*?;$/gm, '');
const markup = read('index.html');
const settle = () => new Promise(resolve => setImmediate(resolve));
const all = ['flowers','summit','jade','loose','solitaire','bloom','glow','sudoku','tide','snooker','wind','orchard'];
const featured = ['flowers','summit','jade','loose','orchard','snooker','glow','sudoku','bloom','tide','wind','solitaire'];

// Run the actual library against a minimal DOM and an asynchronous offline store.
async function library({ path = './', online = true, failSave = false } = {}) {
  const ids = {}, events = {}, classes = new Set(), calls = [], saved = new Set(['tide']);
  const location = new URL(path, 'https://canopy.test/games/');
  const navigate = (_, __, path) => { location.href = new URL(path, location).href; };
  const navigator = {onLine:online};
  const document = {
    getElementById: id => ids[id],
    addEventListener(name, fn) { events[name] = fn; },
    body:{classList:{add: k => classes.add(k), remove: k => classes.delete(k)}},
    querySelectorAll: sel => sel === '[data-category]' ? ids.filters.controls : []
  };
  class Element {
    value = ''; controls = []; dataset = {}; attrs = {};
    setAttribute(k,v) { this.attrs[k] = String(v); }
    addEventListener(name, fn) { this[name] = fn; }
    focus() { document.activeElement = this; }
    blur() { document.activeElement = null; }
    showModal() { this.open = true; }
    close() { this.open = false; }
    set innerHTML(text) {
      this.html = text;
      this.controls = [];
      for (const [,id] of text.matchAll(/\sid="([^"]+)"/g)) ids[id] = new Element();
      for (const [tag, key, value] of text.matchAll(/<(?:a|button)\b[^>]*?data-(\w+)="([^"]+)"[^>]*>/g)) {
        const node = new Element();
        node.dataset[key] = value;
        node.closest = selector => selector === '[data-' + key + ']' ? node : null;
        node.tag = tag;
        this.controls.push(node);
      }
    }
    get innerHTML() { return this.html; }
    control(key, value) {
      const match = this.controls.find(e => e.dataset[key] === value);
      assert.ok(match,'Missing ' + key + ' control for ' + value);
      return match;
    }
  }
  new Element().innerHTML = markup;
  const libraryStatus = async () => ({ready:true,games:[...saved],build:8});
  async function changeOffline(id, remove) {
    calls.push([id,remove]);
    if (failSave) throw Error('Storage full');
    if (remove) saved.delete(id); else saved.add(id);
    return libraryStatus();
  }
  vm.runInNewContext(code, {
    document, navigator, location, window:document, URLSearchParams,
    history:{pushState:navigate,replaceState:navigate}, localStorage:{getItem: () => 'tide'},
    setTimeout() {}, clearTimeout() {}, libraryStatus, changeOffline, checkForUpdate:async () => 8
  });
  await settle();
  function click(key, id, container = ids.cards) {
    const event = {target:container.control(key,id), preventDefault() { this.prevented = true; }};
    events.click(event);
    return !!event.prevented;
  }
  const visible = () => ids.cards.controls.flatMap(e => e.dataset.play ? [e.dataset.play] : []);
  return {ids, classes, events, click, visible, location, calls, navigator};
}

test('category buttons, search by game type, empty results and reset', async () => {
  const {ids,classes,visible} = await library();
  assert.deepEqual(visible(), all);
  const word = ids.filters.control('category','Word');
  ids.filters.onclick({target:word});
  assert.equal(word.attrs['aria-pressed'],'true');
  assert.deepEqual(visible(), ['bloom','wind']);
  ids.openSearch.onclick();
  assert.ok(classes.has('searching'));
  ids.query.value = '  KLONDIKE ';
  ids.query.oninput();
  assert.deepEqual(visible(), ['solitaire']);
  assert.ok(ids.featured.hidden && ids.filters.hidden);
  ids.query.value = 'not-a-game';
  ids.query.oninput();
  assert.equal(ids.empty.hidden,false);
  assert.match(ids.reason.textContent,/No matches/);
  ids.reset.onclick();
  assert.deepEqual(visible(),all);
  assert.equal(ids.query.value,'');
  assert.ok(!classes.has('searching'));
});

test('all twelve covers and launch links are available from the cards and carousel',async()=>{
  const {ids} = await library();
  const css = read('library.css');
  assert.ok(markup.includes('rel="preload" href="./flowers-cover.webp"'));
  assert.equal(ids.pages.controls.length,featured.length);
  for (const id of featured) {
    const url='href="./'+id+'.html"';
    assert.ok(ids.cards.control('play',id).tag.includes(url));
    assert.ok(ids.slide.control('play',id).tag.includes(url));
    assert.equal(ids.slide.dataset.game,id);
    for (const part of [ids.cards,ids.slide]) {
      assert.ok(part.innerHTML.includes('class="art '+id+'"'));
      assert.doesNotMatch(part.innerHTML,/undefined/);
      assert.ok(part.control('save',id));
    }
    assert.ok(css.includes('url(./'+id+'-cover.webp)'));
    assert.ok(read(id+'.html').includes('data-game="'+id+'"'));
    ids.next.onclick();
  }
  assert.equal(ids.slide.dataset.game,'flowers');
});

test('categories and theme search include the new games and procedural modes',async()=>{
  const {ids,visible}=await library();
  for (const [category,expected] of [
    ['Arcade',['glow','orchard']],['Sports',['snooker']],['Logic',['summit','jade','loose','sudoku','tide']],['Calm',['flowers']],['All',all]
  ]) {
    ids.filters.onclick({target:ids.filters.control('category',category)});
    assert.deepEqual(visible(),expected);
  }
  for (const [query,expected] of [
    ['2048',['summit']],['tile pairs',['jade']],['mahjong solitaire',['jade']],['knot untying',['loose']],
    ['ropes',['loose']],['flower room',['flowers']],['calm',['flowers']],['bouquet',['flowers']],
    ['match-3',['orchard']],['match 3',['orchard']],['match three',['orchard']],['match-three',['orchard']],
    ['HARVEST',['orchard']],['fruit',['orchard']],['relaxed',['orchard']],['Orchard rush',['orchard']],
    ['  FIREflies ',['glow']],['Zen',['glow']],['3D',['snooker']],['cue  sports',['snooker']],
    ['endless',['sudoku','tide','wind']],['endless grid',['sudoku']],['endless word',['wind']]
  ]) {
    ids.query.value=query;
    ids.query.oninput();
    assert.deepEqual(visible(),expected,query);
  }
});

test('featured game, wraparound, page buttons and horizontal swipe update the launch link', async () => {
  const {ids} = await library();
  function check(id) {
    assert.ok(ids.slide.control('play',id).tag.includes('href="./'+id+'.html"'));
    assert.equal(ids.pages.controls.filter(node=>node.tag.includes('aria-pressed="true"')).length,1);
  }
  check('flowers');
  ids.prev.onclick(); check('solitaire');
  ids.next.onclick(); check('flowers');
  ids.pages.onclick({target:ids.pages.control('slide',String(featured.indexOf('tide')))}); check('tide');
  assert.match(ids.slide.innerHTML,/Continue/);
  ids.featured.touchstart({touches:[{clientX:240,clientY:100}]});
  ids.featured.touchend({changedTouches:[{clientX:120,clientY:104}]});
  check('wind');
});

test('saved state, single in-flight save, confirmation before removal and tab history', async () => {
  const {ids,click,visible,location,events,calls} = await library();
  assert.equal(String(ids.count.textContent),'1');
  ids.pages.onclick({target:ids.pages.control('slide',String(featured.indexOf('orchard')))});
  click('save','orchard',ids.slide);
  assert.match(ids.cards.control('save','orchard').tag,/disabled/);
  click('save','orchard');
  await settle();
  assert.deepEqual(calls,[['orchard',false]]);
  assert.equal(String(ids.count.textContent),'2');
  ids.offline.onclick(); await settle();
  assert.equal(location.hash,'#offline');
  assert.deepEqual(visible(),['tide','orchard']);
  click('save','orchard');
  assert.ok(ids.modal.open);
  ids.keep.onclick();
  assert.equal(calls.length,1);
  click('save','orchard'); ids.remove.onclick(); await settle();
  assert.deepEqual(calls.at(-1),['orchard',true]);
  assert.deepEqual(visible(),['tide']);
  location.hash = '';
  events.popstate();
  assert.deepEqual(visible(),all);
  assert.equal(ids.discover.attrs['aria-pressed'],'true');
});

test('offline users can launch saved games but never navigate to unsaved games', async () => {
  const {ids,click,navigator,events} = await library({online:false});
  assert.equal(ids.notice.hidden,false);
  assert.equal(click('play','tide'),false);
  assert.equal(click('play','flowers',ids.slide),true);
  assert.equal(click('play','solitaire'),true);
  assert.match(ids.toast.textContent,/Connect/);
  navigator.onLine = true;
  events.online(); await settle();
  assert.equal(ids.notice.hidden,true);
  assert.equal(click('play','bloom'),false);
});

test('selective downloads launch all new games offline and searches respect the Offline tab',async()=>{
  const {ids,click,visible,navigator,events}=await library();
  const newGames=['flowers','summit','jade','loose','glow','sudoku','snooker','orchard'];
  for(const id of newGames)click('save',id);
  await settle();
  navigator.onLine=false;
  events.offline();
  ids.offline.onclick();
  await settle();
  assert.deepEqual(visible(),['flowers','summit','jade','loose','glow','sudoku','tide','snooker','orchard']);
  assert.equal(Number(ids.count.textContent),9);
  for(const id of newGames)assert.equal(click('play',id),false);
  ids.query.value='endless';
  ids.query.oninput();
  assert.deepEqual(visible(),['sudoku','tide']);
});

test('offline fallback route clears its query, and failed saves do not appear in downloads', async () => {
  const {ids,location,visible,click} = await library({path:'./?unavailable=wind',failSave:true});
  assert.equal(location.pathname + location.search + location.hash,'/games/#offline');
  assert.deepEqual(visible(),['tide']);
  ids.discover.onclick();
  click('save','wind'); await settle();
  assert.match(ids.toast.textContent,/save/i);
  assert.doesNotMatch(ids.cards.control('save','wind').tag,/disabled/);
  ids.offline.onclick(); await settle();
  assert.deepEqual(visible(),['tide']);
});
