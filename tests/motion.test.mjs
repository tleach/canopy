import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import * as engine from '../dist/engine.js';

const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8')
  .replace(/^import .*?;$/gm, '');
const markup = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');

function screen(draw = 1, navigator = {}, update = async()=>3) {
  const ids = {}, animations = [];
  let saved, reloads=0;
  class Element {
    children = []; dataset = {}; handlers = {}; className = '';
    classList = {
      contains: cls => this.className.split(' ').includes(cls),
      add() {}, remove() {}, toggle() {}
    };
    style = {
      set cssText(value) {
        for (const piece of value.split(';')) {
          const [name, raw] = piece.split(':');
          if (raw) this[name.trim() === 'z-index' ? 'zIndex' : name.trim()] = raw.trim();
        }
      },
      setProperty(name, value) { this[name] = value; },
      removeProperty(name) { delete this[name]; }
    };
    set innerHTML(html) {
      for (const [, id] of html.matchAll(/ id="([^"]+)"/g)) ids[id] = new Element();
    }
    insertAdjacentHTML(where, html) { this.innerHTML = html; }
    append(child) { child.isConnected = true; this.children.push(child); }
    appendChild(child) { this.append(child); }
    replaceChildren() {
      for (const child of this.children) child.isConnected = false;
      this.children = [];
    }
    // A detached card retains its inline style but has no layout box.
    get offsetLeft() { return this.isConnected ? Math.round(parseFloat(this.style.left)) : 0; }
    get offsetTop() { return this.isConnected ? Math.round(parseFloat(this.style.top)) : 0; }
    getBoundingClientRect() {
      if (!this.isConnected) return {left:0, top:0, right:0, bottom:0, width:0, height:0};
      const left = 7 + parseFloat(this.style.left), top = 96 + parseFloat(this.style.top);
      const width = parseFloat(main.style['--cw']), height = parseFloat(main.style['--ch']);
      return {left, top, width, height, right:left+width, bottom:top+height};
    }
    animate(frames) { animations.push({card:this.dataset.id, pile:this.dataset.pile, frames}); }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    setPointerCapture(id) { this.pointer = id; }
    hasPointerCapture(id) { return this.pointer === id; }
    releasePointerCapture() { this.pointer = null; }
    setAttribute() {}
    querySelectorAll() { return []; }
    getAnimations() { return []; }
    closest() { return this; }
    showModal() { this.open=true; }
    close() { this.open=false; }
  }

  const main = new Element();
  main.innerHTML = markup;
  main.clientWidth = 390;
  main.clientHeight = 844;
  const board = ids.board;
  board.clientHeight = 547;
  vm.runInNewContext(app, {
    ...engine, deal:seed=>engine.deal(seed,draw), checkOffline() {}, performance, innerWidth:390,
    navigator, location:{reload(){reloads++}}, checkForUpdate:update,
    document:{
      getElementById: id => ids[id], createElement: () => new Element(),
      body:new Element(), querySelector: () => main, addEventListener() {}
    },
    window:{addEventListener() {}}, localStorage:{getItem() { return null; }, setItem(k,v) {saved=JSON.parse(v)}},
    setInterval() {}, setTimeout() {}, clearTimeout() {},
    getComputedStyle: () => ({ paddingLeft:'7px', paddingRight:'7px' }),
    matchMedia: query => ({ matches:query.includes('max-width') })
  });
  const top = pile => board.children.findLast(e => e.dataset.pile === pile);
  function tap(card, destination) {
    const rect = card.getBoundingClientRect();
    const ev = {
      clientX:rect.left + rect.width/2, clientY:rect.top + rect.height/2,
      pointerId:1, button:0, isPrimary:true, target:card, preventDefault() {}
    };
    board.handlers.pointerdown(ev);
    if(destination){
      const end=destination.getBoundingClientRect();
      ev.clientX=end.left+end.width/2;ev.clientY=end.top+end.height/2;
      board.handlers.pointermove(ev);
    }
    board.handlers.pointerup(ev);
  }
  function checkMotion(from, to, undo = false) {
    const before = top(from), rect = before.getBoundingClientRect();
    animations.length = 0;
    if (undo) ids.undo.onclick();
    else tap(before);
    const after = top(to), end = after.getBoundingClientRect();
    assert.equal(after.dataset.id, before.dataset.id, 'Card reached the expected pile');
    const movement = animations.find(a => a.card === after.dataset.id &&
      a.frames[0].transform?.startsWith('translate'));
    assert.ok(movement, 'Moved card animates');
    const [dx, dy] = movement.frames[0].transform.match(/-?[\d.]+px/g).map(parseFloat);
    // offsetLeft/Top are integers, while getBoundingClientRect is fractional.
    assert.ok(Math.abs(end.left + dx - rect.left) <= 1 && Math.abs(end.top + dy - rect.top) <= 1,
      'Travel must start at the card’s previous position in ' + from);
    const unrelated = animations.filter(a => a.pile !== from && a.pile !== to);
    assert.deepEqual(unrelated.map(a => a.pile), [], 'Unrelated piles must stay still');
  }
  return {top, tap, checkMotion, animations,ids,get saved(){return saved},get reloads(){return reloads}};
}

test('tap queen of hearts onto king of clubs without disturbing other columns', () => {
  const {checkMotion} = screen();
  checkMotion('t5','t2');
});

test('draw a card without moving the tableau', () => {
  screen().checkMotion('s','w');
});

test('undo returns the queen to its original column from the king', () => {
  const {top, tap, checkMotion} = screen();
  tap(top('t5'));
  checkMotion('t2','t5',true);
});

test('undo draw returns the card from waste to stock', () => {
  const {top, tap, checkMotion} = screen();
  tap(top('s'));
  checkMotion('w','s',true);
});

test('moving an ace to its foundation leaves the card underneath in place', () => {
  const {top, tap, checkMotion, animations} = screen();
  tap(top('s'));
  const underneath = top('w').dataset.id;
  tap(top('s'));
  checkMotion('w','f2');
  assert.equal(top('w').dataset.id, underneath);
  assert.deepEqual(animations.map(a => a.pile), ['f2']);
});

test('all three newly drawn cards travel from the deck', () => {
  const {top, tap, animations} = screen(3);
  animations.length = 0;
  tap(top('s'));
  assert.deepEqual(animations.map(a => a.pile), ['w','w','w']);
  const dx = animations.map(a => parseFloat(a.frames[0].transform.split('(')[1]));
  assert.ok(dx[2] < dx[1] && dx[1] < dx[0] && dx[0] < 0);
});

test('one haptic request per move including a drag, undo and draw, none for invalid taps', () => {
  const pulses=[];
  const game=screen(1,{vibrate:n=>pulses.push(n)});
  const {ids,tap,top}=game;
  tap(top('t0')); // 10 of clubs has no legal destination
  assert.deepEqual(pulses,[]);
  tap(top('t5'),top('t2'));
  ids.undo.onclick();
  tap(top('t3'));
  tap(top('s'));
  assert.deepEqual(pulses,[12,12,12,12]);
  ids.settings.onclick();
  ids.haptics.onchange({target:{checked:false}});
  ids.close.onclick();
  tap(top('s'));
  assert.equal(pulses.length,4);
  assert.equal(game.saved.prefs.haptics,false);
});

test('touch devices without a vibration API request switch feedback even when muted', () => {
  let clicks=0;
  const {ids,tap,top}=screen(1,{maxTouchPoints:5});
  ids.cardPulse.click=()=>clicks++;
  ids.sound.onclick();
  tap(top('s'));
  assert.equal(clicks,1);
  assert.match(markup,/id="pulseSwitch"[^>]+ switch/);
});

test('an available update waits for confirmation and saves the deal before reloading',async()=>{
  const game=screen(1,{},async()=>999);
  const {ids,tap,top}=game;
  tap(top('s'));
  const state=game.saved.state;
  ids.settings.onclick();
  await ids.update.onclick();
  assert.equal(game.reloads,0);
  assert.equal(ids.update.textContent,'Reload to update');
  ids.update.onclick();
  assert.deepEqual(game.saved.state,state);
  assert.equal(game.reloads,1);
});
