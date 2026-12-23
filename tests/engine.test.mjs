import test from 'node:test';
import assert from 'node:assert/strict';
import { deal, legal, apply, hints, finish, won } from '../dist/engine.js';

const cards = Array.from({length: 52}, (_, i) => i);
const fromStock = {from: 's'};
const blank = () => ({
  ...deal(0), up: Array(7).fill(0), tab: Array.from({length: 7}, () => []), stock: []
});

function checkDeck(s) {
  const all = [...s.tab.flat(), ...s.home.flat(), ...s.stock, ...s.waste];
  assert.deepEqual(all.sort((a,b) => a-b), cards);
  s.home.forEach((f,i) => assert.deepEqual(f, cards.slice(13 * i, 13 * i + f.length)));
  s.tab.forEach((pile,i) => {
    assert.ok(s.up[i] === 0 || s.up[i] < pile.length);
    for (let j = s.up[i] + 1; j < pile.length; j++) {
      const [a,b] = [pile[j-1], pile[j]];
      assert.equal(a % 13, b % 13 + 1);
      assert.notEqual(Math.floor(a / 13) % 2, Math.floor(b / 13) % 2);
    }
  });
}

test('replayable deal, each card exactly once, one exposed in each column', () => {
  const start = deal(15793);
  checkDeck(start);
  assert.deepEqual(start, deal(15793));
  assert.notDeepEqual(start.stock, deal(15794).stock);
  assert.deepEqual(start.up, [0,1,2,3,4,5,6]);
  assert.deepEqual(start.tab.map(t => t.length), [1,2,3,4,5,6,7]);
  assert.equal(start.stock.length,24);
  assert.deepEqual(start.tab.map(t => t.at(-1)), [35,44,38,13,28,24,8]);
  assert.equal(finish(start), null);
  assert.ok(hints(start).every(m => legal(start,m)));
});

test('draw 1 or 3, recycle in the original order, and draw a short final packet', () => {
  for (const draw of [1,3]) {
    const start = deal(11,draw);
    let s = start;
    for (let i=0; i<24; i+=draw) {
      s = apply(s, fromStock);
      assert.deepEqual(s.waste, start.stock.slice(-i-draw).reverse());
    }
    s = apply(s, fromStock);
    assert.deepEqual(s.waste, []);
    assert.deepEqual(s.stock, start.stock);
    assert.equal(s.moves, 24/draw + 1);
    checkDeck(s);
  }
  const short = apply({...blank(), draw:3, stock:[24,38]}, fromStock);
  assert.deepEqual(short.waste,[38,24]);
  assert.deepEqual(short.stock,[]);
  assert.equal(apply(blank(),fromStock),null);
});

test('legal run, flip and immutability, including moving the last card in a column', () => {
  const start = blank();
  start.tab[0] = [0,11,23]; // face-down ace, black queen, red jack
  start.up[0] = 1;
  start.tab[1] = [25]; // red king
  const snapshot = structuredClone(start);
  assert.equal(legal(start,{from:'t0', index:0, to:'f0'}),false);
  assert.equal(legal(start,{from:'t0', to:'t1'}),false);
  const s = apply(start, {from:'t0', index:1, to:'t1'});
  assert.deepEqual(s.tab[1],[25,11,23]);
  assert.deepEqual(s.tab[0],[0]);
  assert.equal(s.up[0],0);
  assert.deepEqual(snapshot,start);
  assert.equal(legal(s,{from:'t0', to:'f1'}),false);
  const after = apply(s,{from:'t0', to:'f0'});
  assert.deepEqual(after.tab[0],[]);
  assert.equal(after.up[0],0);
  assert.deepEqual(after.home[0],[0]);
  assert.equal(after.moves,2);
  assert.equal(legal(after,{from:'t1', index:0, to:'t0'}),true);
  assert.equal(legal(after,{from:'t1', index:1, to:'t0'}),false);
  assert.ok(!hints(after).some(m=>m.from==='t1' && m.to==='t0'));
});

test('only top of waste or home can move, foundation back, colour and rank rules', () => {
  const s = blank();
  s.waste = [13,1];
  s.home[0] = [0];
  s.tab[0] = [2];
  s.tab[1] = [15];
  s.tab[2] = [16];
  assert.equal(legal(s,{from:'w', to:'f1', index:0}),false);
  assert.equal(legal(s,{from:'w', to:'t0'}),false);
  assert.equal(legal(s,{from:'w', to:'t2'}),false);
  assert.equal(legal(s,{from:'w', to:'t1'}),true);
  const after = apply(s,{from:'w', to:'f0'});
  assert.deepEqual(after.home[0],[0,1]);
  assert.equal(legal(after,{from:'f0', index:0, to:'t1'}),false);
  const back = apply(after,{from:'f0', to:'t1'});
  assert.deepEqual(back.home[0],[0]);
  assert.deepEqual(back.tab[1],[15,1]);
  for (const move of [null, {}, {from:'s',to:'t1'}, {from:'t0',to:'w'},
      {from:'w',to:'t7'}, {from:'t1',to:'t1'}, {from:'t1',to:'t2',index:-1}]) {
    assert.equal(apply(back,move),null);
  }
});

test('hints stop instead of looping through unreachable draw-three waste', () => {
  const s = {...blank(),draw:3,stock:[3,0,1]};
  assert.deepEqual(hints(s), []);
  assert.deepEqual(hints({...s,draw:1}), [fromStock]);
  // The ace becomes accessible only after the next recycle.
  assert.deepEqual(hints({...s,waste:[3,1],stock:[2,0]}), [fromStock]);
});

test('auto-finish can park a king to unlock a draw-three win, or decline if blocked', () => {
  const s = {...blank(),draw:3,stock:[12,11,25]};
  s.home = [cards.slice(0,11),cards.slice(13,25),cards.slice(26,39),cards.slice(39)];
  checkDeck(s);
  const plan = finish(s);
  assert.ok(plan.some(m=>m.from==='w' && m.to.startsWith('t')));
  const result = plan.reduce(apply,s);
  checkDeck(result);
  assert.ok(won(result));
  assert.deepEqual(finish(result),[]);
  assert.deepEqual(hints(result),[]);
  const blocked = {...s,stock:[11,12,10],home:[cards.slice(0,10),cards.slice(13,26),...s.home.slice(2)]};
  checkDeck(blocked);
  assert.equal(finish(blocked),null);
});

test('opening deal can be won by following hints and auto-finish', () => {
  let s = deal(15793,1);
  while (s.up.some(Boolean) && s.moves < 200) {
    const suggestions = hints(s);
    assert.ok(suggestions.length > 0);
    for (const move of suggestions) assert.ok(legal(s,move));
    s = apply(s,suggestions[0]);
    checkDeck(s);
  }
  const plan = finish(s);
  assert.ok(plan);
  for (const move of plan) {
    s = apply(s,move);
    checkDeck(s);
  }
  assert.ok(won(s));
});
