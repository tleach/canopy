import test from 'node:test';
import assert from 'node:assert/strict';
import {deal,apply,legal,draggable,hints,won,restore,suits} from '../dist/spider-engine.js';

const row={type:'deal'};
const transfer=(from,index,to)=>({type:'move',from,index,to});
const copy=s=>JSON.parse(JSON.stringify(s));
const card=(rank,suit='S',up=true,id=rank-1)=>({rank,suit,id,up});
const run=(suit,copy=0)=>Array.from({length:13},(_,i)=>card(13-i,suit,true,copy*13+12-i));
function board(...piles){
 return {suitCount:4,seed:1,moves:0,columns:Array.from({length:10},(_,i)=>piles[i]||[]),completed:[],stock:[]};
}

test('Spider · seeded deals contain 104 distinct cards and exactly eight suited sets',()=>{
 for(const count of [1,2,4]){
  const game=deal(count,0);
  assert.deepEqual(deal(count,0),game);
  assert.deepEqual(game.columns.map(p=>p.length),[6,6,6,6,5,5,5,5,5,5]);
  assert.deepEqual(game.columns.map(p=>p.at(-1).id),[65,34,1,19,45,56,30,57,89,101]);
  assert.equal(game.stock.length,50);
  assert.ok(game.stock.every(c=>!c.up));
  assert.ok(game.columns.every(p=>p.every((c,i)=>c.up===(i===p.length-1))));
  const cards=[...game.stock,...game.columns.flat()];
  assert.equal(new Set(cards.map(c=>c.id)).size,104);
  for(const [index,suit] of suits.entries())for(let rank=1;rank<=13;rank++){
   assert.equal(cards.filter(c=>c.rank===rank&&c.suit===suit).length,index<count?8/count:0);
  }
  assert.deepEqual(restore(game),game);
  assert.ok(deal(count,1).stock.some((c,i)=>c.id!==game.stock[i].id));
 }
 assert.equal(deal(3,0).suitCount,1);
});

test('Spider · stacking accepts any suit but only a descending single-suit tail can travel',()=>{
 const g=board([card(9,'C',false),card(8,'H'),card(7),card(6)],[card(8,'D')],[card(7)],[card(5)],[card(13),card(11)]);
 const original=copy(g);
 assert.ok(draggable(g,0,2)&&draggable(g,0,3));
 assert.ok(!draggable(g,0,0)&&!draggable(g,0,1)&&!draggable(g,4,0));
 for(const bad of [null,{},transfer(0,1,5),transfer(0,2,2),transfer(0,3,3),transfer(0,2,0),
    transfer(-1,1,1),transfer(0,2.1,1),transfer(0,-1,1),transfer(0,2,10),transfer('0',2,1),transfer(0,5,2)]){
  assert.equal(legal(g,bad),false);assert.equal(apply(g,bad),g);
 }
 assert.ok(legal(g,transfer(0,2,5)));
 const moved=apply(g,transfer(0,2,1));
 assert.equal(moved.moves,1);assert.deepEqual(moved.columns[1],[card(8,'D'),card(7),card(6)]);
 assert.equal(draggable(moved,1,0),false);
 const next=apply(moved,transfer(0,1,5));
 assert.equal(next.columns[0][0].up,true);
 assert.equal(moved.columns[0][0].up,false);
 assert.deepEqual(g,original);
});

test('Spider · no empty columns on a deal, one card per pile, five rows and no redeal',()=>{
 let game=deal(4,7321);
 const empty=copy(game);empty.columns[0].length=0;
 assert.equal(legal(empty,row),false);assert.equal(apply(empty,row),empty);
 assert.ok(!hints(empty).some(m=>m.type==='deal'));
 for(let i=1;i<=5;i++){
  const before=copy(game),next=apply(game,row);
  assert.deepEqual(game,before);
  assert.equal(next.moves,i);assert.equal(next.stock.length,50-i*10);
  for(let col=0;col<10;col++)assert.deepEqual(next.columns[col].at(-1),{...before.stock.at(-1-col),up:true});
  assert.deepEqual(restore(JSON.stringify(next)),next);game=next;
 }
 assert.equal(legal(game,row),false);assert.equal(apply(game,row),game);
});

test('Spider · a single turn can clear multiple K–A runs and flip the card underneath',()=>{
 const mixed=board(run('S').slice(0,12),[card(1,'H')]);
 assert.equal(apply(mixed,transfer(1,0,0)).completed.length,0);
 const src=[card(9,'D',false),...run('H',1),...run('S'),card(1,'C')];
 const g=board(src,run('C',2).slice(0,12)),original=copy(g);
 const next=apply(g,transfer(0,27,1));
 assert.equal(next.moves,1);assert.deepEqual(next.completed,['S','H','C']);
 assert.deepEqual(next.columns[0],[card(9,'D')]);
 assert.equal(next.columns[1].length,0);assert.deepEqual(g,original);
 const fromStock=board(run('S').slice(0,12),run('H',1).slice(0,12),...Array.from({length:8},()=>[card(6)]));
 fromStock.stock=[...Array.from({length:8},()=>card(5,'C',false)),card(1,'H',false),card(1,'S',false)];
 const dealt=apply(fromStock,row);
 assert.deepEqual(dealt.completed,['S','H']);
 assert.ok(!dealt.columns[0].length&&!dealt.columns[1].length);
 assert.equal(dealt.moves,1);assert.equal(fromStock.stock.length,10);
});

test('Spider · finishing a suit outranks a reveal, and the final run wins once',()=>{
 const g=board(run('S').slice(0,12),[card(1)],[card(7,'D',false),card(6)],[card(7)]);
 assert.deepEqual(hints(g)[0],transfer(1,0,0));
 const end=board(run('S').slice(0,12),[card(1)]);
 end.moves=89;end.completed=['H','C','D','S','H','C','D'];
 assert.deepEqual(restore(end),end);
 const result=apply(end,transfer(1,0,0));
 assert.ok(won(result));assert.ok(!won(end));assert.equal(result.completed.length,8);
 assert.deepEqual(result.columns.flat(),[]);assert.deepEqual(hints(result),[]);
 assert.deepEqual(restore(JSON.stringify(result)),result);assert.equal(apply(result,row),result);
});

test('Spider · corrupted saves cannot introduce malformed cards or impossible counts',()=>{
 for(const invalid of ['null','{',null,[],{columns:[]}])assert.equal(restore(invalid),null);
 for(const corrupt of [
  s=>s.columns.pop(),s=>s.columns[0].pop(),s=>s.stock.pop(),s=>s.stock.reverse(),
  s=>s.stock[3].up=true,s=>s.stock[0].rank=14,s=>s.stock[0].suit='?',
  s=>s.columns[2][0].up=true,s=>s.columns[1].at(-1).up=false,s=>s.completed.push('S'),
  s=>s.columns[0][1]=s.columns[0][0],s=>s.seed++,s=>s.suitCount=3,s=>s.moves=-1
 ]){
  const game=deal(2,89);corrupt(game);assert.equal(restore(game),null);
 }
});

test('Spider · hints use visible information, avoid immediate reversals and permit full games with save and undo',()=>{
 const start=deal(4,47),blind=copy(start);
 for(const c of [...blind.stock,...blind.columns.flat()])if(!c.up){c.rank=1;c.suit='S';}
 assert.deepEqual(hints(start),hints(blind));
 const g=board([card(8),card(7)],[card(8,'H')],[card(8,'D')]);
 const a=apply(g,transfer(0,1,1));
 assert.ok(hints(a,g).every(m=>legal(a,m)));
 assert.deepEqual(hints(a)[0],transfer(1,1,0));
 assert.ok(hints(a,g)[0].to!==0);
 for(const [count,seed] of [[1,3],[2,13]]){
  let state=deal(count,seed),previous;
  for(let i=0;i<220&&!won(state);i++){
   const choices=hints(state,previous);
   assert.ok(choices.length&&choices.every(m=>legal(state,m)));
   const before=copy(state),next=apply(state,choices[0]);
   assert.deepEqual(state,before);
   assert.deepEqual(restore(next),next);
   previous=state;state=next;
  }
  assert.ok(won(state));assert.equal(state.stock.length,0);
 }
});
