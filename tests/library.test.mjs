import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const code = read('library.js').replace(/^import .*?;$/gm, '');
const markup = read('index.html');
const settle = () => new Promise(resolve => setImmediate(resolve));
const all = ['motor','moonmoth','barnstack','spider','golf','kickabout','rally','alibi','crown','marbles','fern','prism','gems','flowers','cats','slip','summit','jade','loose','solitaire','bloom','glow','sudoku','tide','snooker','wind','orchard'];
const featured = ['motor','moonmoth','barnstack','spider','golf','kickabout','rally','alibi','crown','marbles','fern','prism','gems','cats','slip','flowers','summit','jade','loose','orchard','snooker','glow','sudoku','bloom','tide','wind','solitaire'];

// Run the actual library against a minimal DOM and an asynchronous offline store.
const build=Number(code.match(/const build=(\d+)/)[1]);
async function library({ update, lastPlayed='tide', version=build, onSave, path = './', online = true, failSave = false } = {}) {
  const ids = {}, events = {}, classes = new Set(), calls = [], saved = new Set(['tide']);
  const location = new URL(path, 'https://canopy.test/games/');
  const navigate = (_, __, path) => { location.href = new URL(path, location).href; };
  let reloads=0;
  location.reload=()=>{reloads++;};
  const navigator = {onLine:online,serviceWorker:{addEventListener:(key,handler)=>{events[key]=handler;}}};
  const session=new Map();
  const document = {
    getElementById: id => ids[id],
    addEventListener(name, fn) { events[name] = fn; },
    body:{classList:{add: k => classes.add(k), remove: k => classes.delete(k), contains:k=>classes.has(k)}},
    querySelectorAll: sel => sel === '[data-category]' ? ids.filters.controls : []
  };
  class Element {
    value = ''; controls = []; dataset = {}; attrs = {};
    setAttribute(k,v) { this.attrs[k] = String(v); }
    addEventListener(name, fn) { this[name==='close'?'onclose':name] = fn; }
    focus() { document.activeElement = this; }
    blur() { document.activeElement = null; }
    showModal() { this.open = true; }
    close() { this.open = false;this.onclose?.(); }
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
  const libraryStatus = async () => ({ready:true,games:[...saved],build:version});
  async function changeOffline(id, remove) {
    calls.push([id,remove]);
    if(onSave)await onSave();
    if (failSave) throw Error('Storage full');
    if (remove) saved.delete(id); else saved.add(id);
    return libraryStatus();
  }
  vm.runInNewContext(code, {
    document, navigator, location, window:document, URLSearchParams,
    history:{pushState:navigate,replaceState:navigate}, localStorage:{getItem: () => lastPlayed},
    sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)},
    setTimeout() {}, clearTimeout() {}, libraryStatus, changeOffline, checkForUpdate:update||(()=>Promise.resolve(version))
  });
  await settle();
  function click(key, id, container = ids.cards) {
    const event = {target:container.control(key,id), preventDefault() { this.prevented = true; }};
    events.click(event);
    return !!event.prevented;
  }
  const visible = () => ids.cards.controls.flatMap(e => e.dataset.play ? [e.dataset.play] : []);
  return {ids, classes, events, click, visible, location, calls, navigator, document, reloads:()=>reloads, activate:n=>{version=n;events.controllerchange();}};
}

test('the library, installed app, credits and every game share the anothergo.games identity', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name,'anothergo.games');
  assert.equal(manifest.short_name,manifest.name);
  for (const key of ['id','scope','start_url']) assert.equal(manifest[key],'./');
  for (const id of ['index','privacy',...all]) {
    const html = read(id+'.html');
    assert.doesNotMatch(html,/canopy/i,id);
    assert.match(html,/<title>[^<]*anothergo\.games<\/title>/,id);
    assert.match(html,/name="apple-mobile-web-app-title" content="anothergo\.games"/,id);
    assert.match(html,/rel="apple-touch-icon" href="\.\/icon-180\.png"/,id);
  }
});

test('Pip artwork appears in both headers and all install icons are opaque at their advertised sizes',()=>{
  for(const id of ['index','privacy']){
    const html=read(id+'.html');
    assert.match(html,/href="\.\/brand\.css"/);
    assert.match(html,/<a class="brand" href="\.\/" aria-label="anothergo\.games home"><img src="\.\/pip\.webp" alt=""/);
  }
  for(const id of ['index','privacy',...all]){
    assert.match(read(id+'.html'),/rel="icon" href="\.\/tile\.svg"/,id);
  }
  const {icons}=JSON.parse(read('manifest.webmanifest'));
  const install=[...icons,{src:'./icon-180.png',sizes:'180x180'}];
  assert.deepEqual(install.map(i=>i.sizes).sort(),['180x180','192x192','512x512']);
  for(const {src,sizes} of install){
    const png=readFileSync(new URL('../dist/'+src,import.meta.url));
    assert.equal(png.toString('ascii',1,4),'PNG',src);
    assert.equal(png.readUInt32BE(16)+'x'+png.readUInt32BE(20),sizes,src);
    assert.equal(png[25],2,'Opaque truecolour PNG for '+src);
  }
});

test('every game and the privacy page have one labelled home glyph leading to the library', () => {
  const icons = new Set();
  for (const id of ['privacy',...all]) {
    const html = read(id+'.html');
    assert.match(html,/href="\.\/home\.css"/,id);
    const buttons = html.match(/<a [^>]*\bgame-home\b[^>]*>[\s\S]*?<\/a>/g) || [];
    assert.equal(buttons.length,1,id);
    assert.match(buttons[0],/href="\.\/"/,id);
    assert.match(buttons[0],/aria-label="Back to games"/,id);
    assert.match(buttons[0],/>\s*<svg [^>]*aria-hidden="true".*<\/svg>\s*<\/a>/,id);
    icons.add(buttons[0].match(/<svg .*<\/svg>/)[0]);
  }
  assert.equal(icons.size,1);
});

test('category buttons, search by game type, empty results and reset', async () => {
  const {ids,classes,visible} = await library();
  assert.deepEqual(visible(), all);
  const word = ids.filters.control('category','Word');
  ids.filters.onclick({target:word});
  assert.equal(word.attrs['aria-pressed'],'true');
  assert.deepEqual(visible(), ['fern','bloom','wind']);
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

test('the last played game carries over to Barnstack and all visible branding is farm themed',async()=>{
  const {ids}=await library({lastPlayed:'snowdrop'});
  ids.pages.onclick({target:ids.pages.control('slide',String(featured.indexOf('barnstack')))});
  assert.match(ids.slide.innerHTML,/Continue/);
  assert.match(ids.slide.innerHTML,/Barnstack/);
  assert.doesNotMatch(markup+ids.slide.innerHTML+ids.cards.innerHTML+read('barnstack.html'),/snowdrop|winter|santa|frost|christmas/i);
});

test('all game covers and launch links are available from the cards and carousel',async()=>{
  const {ids} = await library();
  const css = read('library.css');
  assert.ok(markup.includes('rel="preload" href="./motor-cover.webp"'));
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
    const cover = id==='spider' ? 'spider-cover.svg' : id+'-cover.webp';
    assert.ok(css.includes('url(./'+cover+')'));
    assert.ok(read(id+'.html').includes('data-game="'+id+'"'));
    ids.next.onclick();
  }
  assert.equal(ids.slide.dataset.game,'motor');
});

test('categories and theme search include the new games and procedural modes',async()=>{
  const {ids,visible}=await library();
  for (const [category,expected] of [
    ['Cards',['spider','solitaire']],['Arcade',['moonmoth','barnstack','gems','glow','orchard']],['Sports',['motor','golf','kickabout','rally','snooker']],['Logic',['alibi','crown','marbles','prism','cats','slip','summit','jade','loose','sudoku','tide']],['Calm',['flowers']],['All',all]
  ]) {
    ids.filters.onclick({target:ids.filters.control('category',category)});
    assert.deepEqual(visible(),expected);
  }
  for (const [query,expected] of [
    ['motor racers',['motor']],['3D bike',['motor']],['motorcycle',['motor']],['Winston',['motor']],
    ['Moonmoth',['moonmoth']],['maze chase',['moonmoth']],['lanterns',['moonmoth']],
    ['barnstack',['barnstack']],['farm animals',['barnstack']],['farmer',['barnstack']],['cow',['barnstack']],['Santa',[]],['winter animals',[]],
    ['Spider Solitaire',['spider']],['four suits',['spider']],['patience',['spider','solitaire']],
    ['football',['kickabout']],['soccer',['kickabout']],['1v1 Pip',['kickabout']],['one on one football',['kickabout']],
    ['table tennis',['rally']],['ping pong',['rally']],['ping-pong',['rally']],['3D ping pong table tennis',['rally']],
    ['mystery',['alibi']],['detective',['alibi']],['logic grid deduction',['alibi']],['whodunit',['alibi']],
    ['chess',['crown']],['peg solitaire',['marbles']],['word search',['fern']],['code breaker',['prism']],['jewels',['gems']],
    ['catnap',['cats']],['queens',['cats']],['maze out',['slip']],['arrows',['slip']],
    ['2048',['summit']],['tile pairs',['jade']],['mahjong solitaire',['jade']],['knot untying',['loose']],
    ['ropes',['loose']],['flower room',['flowers']],['calm',['flowers']],['bouquet',['flowers']],
    ['match-3',['orchard']],['match 3',['orchard']],['match three',['orchard']],['match-three',['orchard']],
    ['HARVEST',['orchard']],['fruit',['orchard']],['relaxed',['orchard']],['Orchard rush',['orchard']],
    ['  FIREflies ',['glow']],['Zen',['glow']],['3D',['motor','golf','kickabout','rally','snooker']],['golf',['golf']],['goalkeeper',['kickabout']],['eucalyptus',['flowers']],['cue  sports',['snooker']],
    ['endless',['sudoku','tide','wind']],['endless grid',['sudoku','tide']],['endless word',['wind']],
    ['12x12',['tide']],['10x10',['tide']],['pipes',['slip']]
  ]) {
    ids.query.value=query;
    ids.query.oninput();
    assert.deepEqual(visible(),expected,query);
  }
});

test('the feature counter opens a game picker and waits for dismissal before updating', async () => {
  const {ids,activate,reloads} = await library();
  assert.equal(ids.position.textContent,'1 / '+featured.length);
  ids.position.onclick();
  assert.ok(ids.picker.open);
  ids.pages.onclick({target:ids.pages.control('slide','1')});
  assert.equal(ids.picker.open,false);
  assert.equal(ids.position.textContent,'2 / '+featured.length);
  assert.ok(ids.slide.control('play',featured[1]));
  ids.position.onclick();
  activate(build+1);
  await settle();
  assert.equal(reloads(),0);
  ids.closePicker.onclick();
  assert.equal(reloads(),1);
});

test('featured game, wraparound, page buttons and horizontal swipe update the launch link', async () => {
  const {ids} = await library();
  function check(id) {
    assert.ok(ids.slide.control('play',id).tag.includes('href="./'+id+'.html"'));
    assert.equal(ids.pages.controls.filter(node=>node.tag.includes('aria-pressed="true"')).length,1);
  }
  check('motor');
  ids.prev.onclick(); check('solitaire');
  ids.next.onclick(); check('motor');
  ids.next.onclick(); check('moonmoth');
  ids.next.onclick(); check('barnstack');
  ids.next.onclick(); check('spider');
  ids.next.onclick(); check('golf');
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
  assert.equal(click('play','motor',ids.slide),true);
  assert.equal(click('play','moonmoth'),true);
  assert.equal(click('play','barnstack'),true);
  assert.equal(click('play','spider'),true);
  assert.equal(click('play','golf'),true);
  assert.equal(click('play','solitaire'),true);
  assert.match(ids.toast.textContent,/Connect/);
  navigator.onLine = true;
  events.online(); await settle();
  assert.equal(ids.notice.hidden,true);
  assert.equal(click('play','bloom'),false);
});

test('selective downloads launch all new games offline and searches respect the Offline tab',async()=>{
  const {ids,click,visible,navigator,events}=await library();
  const newGames=['motor','moonmoth','barnstack','spider','golf','kickabout','rally','alibi','flowers','cats','slip','summit','jade','loose','glow','sudoku','snooker','orchard'];
  for(const id of newGames)click('save',id);
  await settle();
  navigator.onLine=false;
  events.offline();
  ids.offline.onclick();
  await settle();
  assert.deepEqual(visible(),['motor','moonmoth','barnstack','spider','golf','kickabout','rally','alibi','flowers','cats','slip','summit','jade','loose','glow','sudoku','tide','snooker','orchard']);
  assert.equal(Number(ids.count.textContent),newGames.length+1);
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

test('automatic checks run on launch, reconnect, resume and return from the back-forward cache',async()=>{
  let checks=0;
  const ui=await library({update:async()=>{checks++;return build;}});
  assert.equal(checks,1);
  ui.document.hidden=true;
  ui.events.visibilitychange();
  ui.navigator.onLine=false;ui.events.offline();
  ui.document.hidden=false;
  ui.events.visibilitychange();
  await settle();
  assert.equal(checks,1);
  ui.navigator.onLine=true;
  ui.events.online();
  ui.events.visibilitychange();
  ui.events.pageshow({persisted:true});
  await settle();
  assert.equal(checks,4);
  assert.equal(ui.reloads(),0);
  ui.activate(build+1);
  await settle();
  ui.activate(build+1);
  await settle();
  assert.equal(ui.reloads(),1);
});

test('a failed check leaves the library usable and the next automatic check can succeed',async()=>{
  let first=true;
  const ui=await library({update:async()=>{
    if(first){first=false;throw Error('Network failed');}
    return build+1;
  }});
  assert.equal(ui.reloads(),0);
  assert.deepEqual(ui.visible(),all);
  ui.events.online();
  await settle();
  assert.equal(ui.reloads(),1);
});

test('automatic activation preserves searches, downloads and open Settings until safe',async()=>{
  const search=await library();
  search.ids.openSearch.onclick();
  search.ids.query.value='cats';search.ids.query.oninput();
  search.activate(build+1);await settle();
  assert.equal(search.reloads(),0);
  assert.deepEqual(search.visible(),['cats']);
  search.ids.query.blur();search.ids.cancel.onclick();
  assert.equal(search.reloads(),1);

  const modal=await library();
  modal.ids.settings.onclick();
  assert.match(modal.ids.sheet.innerHTML,/Automatic updates/);
  assert.match(modal.ids.sheet.innerHTML,/privacy\.html/);
  modal.activate(build+1);await settle();
  assert.equal(modal.reloads(),0);
  modal.ids.close.onclick();
  assert.equal(modal.reloads(),1);

  let finish;
  const waiting=new Promise(resolve=>{finish=resolve;});
  const saving=await library({onSave:()=>waiting});
  saving.click('save','slip');
  saving.activate(build+1);await settle();
  assert.equal(saving.reloads(),0);
  finish();await settle();
  assert.equal(saving.reloads(),1);
});

test('a game launch wins a race against a new release. Returning to the library applies it',async()=>{
  const ui=await library();
  ui.click('play','cats');
  ui.events.pagehide();
  ui.activate(build+1);await settle();
  assert.equal(ui.reloads(),0);
  ui.events.pageshow({persisted:true});await settle();
  assert.equal(ui.reloads(),1);
});

test('a game page checks for updates without reloading or touching game progress',async()=>{
  const events={},store=new Map([['progress','in play']]);
  let checks=0;
  const api={addEventListener(key,handler){events[key]=handler;}};
  vm.runInNewContext(read('entry.js').replace(/^import .*?;$/gm,''),{
    navigator:{serviceWorker:{},onLine:true},document:{...api,body:{dataset:{game:'cats'}}},window:api,
    localStorage:{setItem:(k,v)=>store.set(k,v)},checkForUpdate:async()=>{checks++;return build+1;}
  });
  events.online();events.visibilitychange();await settle();
  assert.equal(checks,3);
  assert.deepEqual([...store],[['progress','in play'],['canopy.lastPlayed','cats']]);
});
