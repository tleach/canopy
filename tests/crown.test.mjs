import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,legal,uci,apply,inspect,signature,play,begin,replay,choose,notation} from '../dist/crown-engine.js';

function position(fen){
 const [rows,turn,castling,target,quiet]=fen.split(' '),board=[];
 for(const c of rows.replaceAll('/','')){
  if(+c)board.push(...Array(+c).fill(0));
  else board.push(' pnbrqk'.indexOf(c.toLowerCase())*(c===c.toUpperCase()?1:-1));
 }
 assert.equal(board.length,64);
 return {board,turn:turn==='b'?-1:1,quiet:+quiet||0,
  ep:!target||target==='-'?-1:(8-Number(target[1]))*8+'abcdefgh'.indexOf(target[0]),
  rights:[...'KQkq'].reduce((mask,c,i)=>mask|(castling?.includes(c)?1<<i:0),0)};
}
function perft(pos,depth){
 if(!depth)return 1;
 return legal(pos).reduce((total,move)=>total+perft(apply(pos,move),depth-1),0);
}
function options(p){return legal(p).map(uci);}
function make(p,code){
 const move=legal(p).find(m=>uci(m)===code);
 assert.ok(move,code+' is legal');
 return apply(p,move);
}

test('Crown · legal move tree counts on the initial board and castling, pinned pieces and en passant positions',()=>{
 const reference=[
  [initial(),[20,400,8902,197281]],
  [position('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -'),[48,2039,97862]],
  [position('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -'),[14,191,2812]],
  [position('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -'),[6,264,9467]],
  [position('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ -'),[44,1486,62379]]
 ];
 for(const [pos,counts] of reference){
  const before=JSON.stringify(pos);
  counts.forEach((value,i)=>assert.equal(perft(pos,i+1),value));
  assert.equal(JSON.stringify(pos),before);
 }
});

test('Crown · castling moves both pieces, cannot escape or pass through check, never regains rights',()=>{
 const start=position('r3k2r/8/8/8/8/8/8/R3K2R w KQkq -');
 const after=make(start,'e1c1');
 assert.deepEqual(after.board.slice(-8),[0,0,6,4,0,0,0,4]);
 assert.equal(after.rights,12);
 assert.deepEqual(make(after,'e8g8').board.slice(0,8),[-4,0,0,0,0,-4,-6,0]);
 let p=start;
 for(const m of ['h1h2','h8h7','h2h1','h7h8'])p=make(p,m);
 assert.equal(p.rights,10);
 assert.ok(!options(p).includes('e1g1'));
 assert.notEqual(signature(start),signature(p));
 assert.equal(make(start,'a1a8').rights,5);
 for(const row of ['4r3','5r2','6r1']){
  assert.ok(!options(position('k7/'+row+'/8/8/8/8/8/4K2R w K -')).includes('e1g1'));
 }
});
test('Crown · en passant only on the next turn and never if it reveals check',()=>{
 const game=replay(['e2e4','a7a5','e4e5','d7d5']);
 const p=game.at(-1).position;
 assert.notEqual(signature(p),signature({...p,ep:-1}));
 assert.ok(play(game,'e5d6'));
 assert.equal(game.at(-1).label,'exd6');
 assert.equal(game.at(-1).position.board[27],0);
 assert.ok(!options(make(make(p,'b1c3'),'b8c6')).includes('e5d6'));
 const pinned=position('8/8/8/r4pPK/8/8/8/4k3 w - f6');
 assert.ok(!options(pinned).includes('g5f6'));
 assert.equal(signature(pinned),signature({...pinned,ep:-1}));
});

test('Crown · promotion and underpromotion, notation and ambiguous rooks',()=>{
 const p=position('8/2P5/6k1/8/8/8/8/3K4 w - -');
 for(const [c,kind] of [['q',5],['r',4],['b',3],['n',2]]){
  assert.equal(make(p,'c7c8'+c).board[2],kind);
 }
 assert.ok(!options(p).includes('c7c8'));
 const rooks=position('8/7k/8/8/8/8/5K2/R6R w - -');
 assert.equal(notation({position:rooks,...inspect(rooks)},{from:56,to:58},{}),'Rac1');
});

test('Crown · checkmate ends the game, malformed saves replay only legal prefixes',()=>{
 const game=begin();
 assert.equal(play(game,'e2e5'),false);
 assert.equal(play(game,'__proto__'),false);
 for(const m of ['f2f3','e7e5','g2g4','d8h4'])assert.ok(play(game,m));
 assert.equal(game.at(-1).label,'Qh4#');
 assert.equal(game.at(-1).result,'Checkmate');
 assert.equal(play(game,'e2e3'),false);
 assert.equal(choose(game.at(-1).position),null);
 assert.equal(replay(['e2e4','d7d5','bogus','e4d5']).length,3);
 assert.equal(replay(null).length,1);
});
test('Crown · stalemate, material, threefold and 50-move draws',()=>{
 assert.equal(inspect(position('7k/5Q2/6K1/8/8/8/8/8 b - -')).result,'Stalemate');
 for(const row of ['8','B7','4N3','B1b5']){
  assert.equal(inspect(position('7k/8/5K2/8/8/8/8/'+row+' b - -')).result,'Insufficient material');
 }
 assert.ok(!inspect(position('7k/8/5K2/8/8/8/8/Bb6 b - -')).result);
 assert.equal(inspect(position('7k/8/5K2/8/8/8/8/R7 b - - 100')).result,'50-move rule');
 const cycle=['g1f3','g8f6','f3g1','f6g8'];
 assert.ok(!replay(cycle).at(-1).result);
 const repeated=replay([...cycle,...cycle]);
 assert.equal(repeated.at(-1).result,'Threefold repetition');
 assert.equal(play(repeated,'e2e4'),false);
});
test('Crown · all computer strengths take mate in one and can play full alternating turns',()=>{
 const mate=replay(['f2f3','e7e5','g2g4']).at(-1).position;
 const game=begin();
 for(const strength of [0,1,2]){
  assert.equal(uci(choose(mate,strength,[],300,()=>.5)),'d8h4');
 }
 for(let turn=0;turn<20&&!game.at(-1).result;turn++){
  const m=choose(game.at(-1).position,turn%3,game.slice(0,-1).map(p=>p.key),20,()=>.5);
  assert.ok(play(game,uci(m)));
 }
 assert.ok(game.length>=4);
});
