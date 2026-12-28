import test from 'node:test';
import assert from 'node:assert/strict';
import {puzzle,block,hint,ray,valid,budget,release,visible,counts,route,waitingExits} from '../dist/slip-engine.js';

test('Slipstream · a ray stops at an edge without wrapping and reports the nearest blocker',()=>{
 const maze={n:5,paths:[[0,1],[7,2],[9,4],[12,17],[16,21]]};
 assert.deepEqual(ray([0,1],5),[2,3,4]);
 assert.deepEqual(ray([3,4],5),[]);
 assert.deepEqual(ray([11,10],5),[]);
 assert.deepEqual(ray([18,17],5),[16,15]);
 assert.deepEqual(ray([7,2],5),[]);
 assert.deepEqual(ray([2,7],5),[12,17,22]);
 assert.deepEqual(block(maze,[],0),{by:1,cell:2});
 assert.deepEqual(block(maze,[1],0),{by:2,cell:4});
 assert.equal(release(maze,[],0),null);
 assert.equal(release(maze,[1],1),null);
 assert.equal(release(maze,[1],99),null);
 assert.deepEqual(release(maze,[1,2],0),[1,2,0]);
});

test('Slipstream · peeling a layer reveals a second blocker before a waiting arrow can escape',()=>{
 const maze={n:6,paths:[[12,13],[15,9],[9,15]],layers:[{x:3,y:1,w:1,h:2,top:[2],under:[1]}]};
 assert.equal(block(maze,[],0).layer,0);
 const peeled=release(maze,[],2);
 assert.deepEqual(peeled,[2]);
 assert.deepEqual(waitingExits(maze,peeled,[0]),[]);
 const clear=release(maze,peeled,1);
 const [exit]=waitingExits(maze,clear,[0]);
 assert.deepEqual(exit.move.cells,[14,15,16,17]);
 assert.deepEqual(exit.gone,[2,1,0]);
 assert.deepEqual(clear,[2,1]);
});

test('Slipstream · automatic exits must be recorded as legal followers of a manual exit',()=>{
 const state={level:1,layout:4,left:1000,gone:[6,0],strikes:1,misses:[0],auto:[0]};
 assert.ok(valid(state));
 for(const auto of [null,1,[3],[6],[0,0]])assert.equal(valid({...state,auto}),false);
 assert.equal(valid({...state,misses:[]}),false);
 assert.equal(valid({...state,gone:[0,6]}),false);
});

test('Slipstream · 160 fresh boards have winding, non-overlapping paths and a guaranteed way out',()=>{
 const seen=new Set();
 for(let level=1;level<=160;level++){
  const board=puzzle(level),{n,paths,h=n,layers=[],pipes=[]}=board;
  const upper=new Set(layers.flatMap(l=>l.top)),topCells=new Set();
  const floor=new Set(pipes.flatMap(p=>p.cells));
  assert.equal(floor.size,pipes.reduce((total,p)=>total+p.cells.length,0));
  assert.ok(paths.length>=4);
  assert.ok(paths.some(p=>p.some((cell,i)=>i>=2&&cell-p[i-1]!==p[i-1]-p[i-2])));
  for(const [id,path] of paths.entries()){
   const cells=upper.has(id)?topCells:floor;
   assert.ok(path.length>=2);
   for(const [j,c] of path.entries()){
    assert.ok(Number.isInteger(c)&&c>=0&&c<n*h&&!cells.has(c));
    cells.add(c);
    if(j){
     const prev=path[j-1];
     assert.equal(Math.abs(c%n-prev%n)+Math.abs(Math.floor(c/n)-Math.floor(prev/n)),1);
    }
   }
   assert.ok(!ray(path,n,h).some(c=>path.includes(c)));
  }
  assert.ok(paths.some((_,i)=>block(board,[],i)));
  let gone=[];
  for(let i=paths.length-1;i>=0;i--){
   gone=release(board,gone,i);
   assert.ok(gone);
  }
  gone=[];
  while(gone.length<paths.length){
   const id=hint(board,gone);
   assert.ok(id>=0);
   gone=release(board,gone,id);
  }
  assert.equal(hint(board,gone),-1);
  assert.ok(counts(board,gone).every(left=>left===0));
  seen.add(JSON.stringify(paths));
 }
 assert.equal(seen.size,160);
});

test('Slipstream · restores exactly the same board and rejects corrupt or impossible moves',()=>{
 const level=1,board=puzzle(level),left=budget(board),id=hint(board,[]);
 assert.deepEqual(board,puzzle(level));
 const state={level,left,gone:[id]};
 assert.ok(valid(state));
 assert.ok(valid({...state,left:0}));
 for(const bad of [{level:0},{left:-1},{left:left+1},{level:'1'},{gone:[id,id]},{gone:[board.paths.findIndex((_,i)=>block(board,[],i))]},{gone:['0']},{gone:null}])
  assert.equal(valid({...state,...bad}),false);
});

test('Slipstream · each mode enforces its clock and restores only legal strike counts',()=>{
 const level=4,board=puzzle(level),n=board.paths.length;
 const standard=budget(board,'drift'),sprint=budget(board,'rush');
 assert.equal(standard,20000+3000*n);
 assert.equal(sprint,14000+2000*n);
 const state={level,gone:[],left:standard};
 assert.ok(!valid(state,'rush'));
 assert.ok(!valid({...state,left:standard+1},'drift'));
 for(const strikes of [0,1,2,3])assert.ok(valid({...state,strikes},'drift'));
 for(const strikes of [null,'1',-1,2.1,4])assert.ok(!valid({...state,strikes},'drift'));
 const gone=board.paths.map((_,i)=>n-1-i);
 assert.ok(valid({...state,gone,strikes:2},'drift'));
 assert.ok(!valid({...state,gone,strikes:3},'drift'));
});

test('Slipstream · each level grows until the phone limit, with fresh layouts thereafter',()=>{
 let last=0;
 for(let level=1;level<=175;level++){
  const board=puzzle(level),{n,paths}=board;
  const active=visible(board,[]).arrows.filter(Boolean).length;
  assert.equal(active,Math.min(176,level+6));
  assert.ok(n>=last&&n<=28);
  last=n;
  if(level===1)assert.equal(n,6);
  if(level===17)assert.equal(n,12);
  if(level===103){
   assert.equal(n,25);
   assert.equal(active,109);
   assert.ok(paths.flat().length>=.85*n*n);
   assert.ok(paths.filter((_,i)=>!block(board,[],i)).length<10);
  }
  if(level>=170)assert.equal(n,28);
 }
 assert.notDeepEqual(puzzle(500),puzzle(501));
 assert.equal(valid({level:103,layout:5,gone:[],left:1}),false);
});

test('Slipstream · linked pipes turn both ways and only a successful exit consumes a use',()=>{
 const board={n:6,paths:[[21,15],[11,10],[34,33]],pipes:[
  {cells:[9,3,2],uses:2},{cells:[1,0,6],uses:1}
 ]};
 // Up through the first elbow, left through the second and down to the edge.
 assert.deepEqual(route(board,[],0),{cells:[9,3,2,1,0,6,12,18,24,30],through:[0,1],obstacle:null});
 assert.deepEqual(block(board,[],1),{pipe:0,cell:9});
 assert.equal(release(board,[],1),null);
 assert.deepEqual(counts(board,[]),[2,1]);
 assert.deepEqual(counts(board,release(board,[],0)),[1,0]);
 const reverse={...board,paths:[[18,12],[21,15]]};
 const blocked=route(reverse,[],0);
 assert.deepEqual(blocked.through,[1,0]);
 assert.deepEqual(blocked.obstacle,{by:1,cell:15});
 assert.equal(release(reverse,[],0),null);
 assert.deepEqual(counts(reverse,[]),[2,1]);
 const clear={...reverse,paths:[[18,12]]};
 assert.deepEqual(route(clear,[],0).through,[1,0]);
 assert.equal(route(clear,[],0).obstacle,null);
});

test('Slipstream · both patches have independent lower decks and restore exactly on undo',()=>{
 const maze=puzzle(109);
 assert.deepEqual([maze.n,maze.h],[26,30]);
 assert.equal(visible(maze,[]).arrows.filter(Boolean).length,115);
 assert.deepEqual(visible(maze,[]).layers,[true,true]);
 assert.equal(visible(maze,[]).pipes.filter(Boolean).length,3);
 const [first,second]=maze.layers;
 let gone=[];
 for(const id of first.top.slice().reverse()){
  assert.equal(visible(maze,gone).pipes[first.pipes[0]],0);
  assert.ok(first.under.every(i=>!release(maze,gone,i)));
  gone=release(maze,gone,id);
  assert.ok(gone);
 }
 assert.deepEqual(visible(maze,gone).layers,[false,true]);
 assert.ok(visible(maze,gone).pipes[first.pipes[0]]);
 assert.ok(first.under.every(i=>visible(maze,gone).arrows[i]));
 assert.ok(second.under.every(i=>!visible(maze,gone).arrows[i]));
 const step=gone.slice(0,-1);
 assert.deepEqual(visible(maze,step).layers,[true,true]);
 assert.ok(valid({layout:4,level:109,left:10,gone}));
 assert.equal(valid({layout:4,level:109,left:10,gone:[second.under.at(-1)]}),false);
});

test('Slipstream · v19 milestones and alternative solutions remain intact',()=>{
 for(const [level,tubes,layers] of [[9,0,0],[10,1,0],[24,2,0],[40,2,1],[65,2,2],[85,4,2],[109,4,2],[3000,4,2]]){
  const board=puzzle(level,3),initial=visible(board,[]);
  assert.equal(initial.layers.length,layers);
  assert.equal(initial.pipes.filter(Boolean).length,tubes);
  let gone=[],chains=0;
  while(gone.length<board.paths.length){
   const options=visible(board,gone).arrows.flatMap((on,i)=>on&&!block(board,gone,i)?[i]:[]);
   assert.ok(options.length);
   const id=options[Math.floor(options.length/2)];
   if(route(board,gone,id).through.length>1)chains++;
   gone=release(board,gone,id);
  }
  if(tubes>=2)assert.ok(chains>0);
  assert.ok(counts(board,gone).every(left=>left===0));
 }
});

test('Slipstream · early lessons and fresh pipe sequences across levels 24–39',()=>{
 for(const [level,pipes,locks,decks] of [[9,0,0,0],[10,1,0,0],[15,2,0,0],[18,1,1,0],[24,2,0,0],
    [27,2,1,0],[30,3,0,0],[39,3,1,0],[40,2,0,1],[57,2,2,1],[65,3,0,2],[85,4,1,2]]){
  const b=puzzle(level),initial=visible(b,[]);
  assert.equal(initial.layers.length,decks);
  assert.equal(initial.locks.length,locks);
  assert.equal(initial.pipes.filter(Boolean).length,pipes);
  assert.deepEqual(b,puzzle(level,4));
 }
 const patterns=new Set();
 let previous;
 for(let level=24;level<=39;level++){
  const b=puzzle(level),moves=[];
  let gone=[];
  for(let i=b.paths.length-1;i>=0;i--){
   const move=route(b,gone,i);
   if(move.through.length)moves.push(move.through.join(''));
   gone=release(b,gone,i);
  }
  // Compare actual successful trips independently of the visual arrangement.
  const pattern=moves.sort().join('.');
  assert.notEqual(pattern,previous);
  patterns.add(pattern);previous=pattern;
  if(level===24)assert.ok(moves.some(p=>p.length===2));
  if(level===28)assert.deepEqual(moves,['1','1','10']);
  if(level===30)assert.ok(moves.some(p=>p.length===3));
 }
 assert.ok(patterns.size>=10);
});

test('Slipstream · level 39 requires draining a pipe and clearing a locked outlet before the double bend',()=>{
 const b=puzzle(39),[lock]=b.locks;
 const id=b.paths.findIndex((_,i)=>route(b,[],i).through.length===2);
 assert.ok(id>=0);
 assert.equal(block(b,[],id).pipe,0);
 const first=b.paths.length-1;
 const gone=release(b,release(b,[],first),first-1);
 assert.equal(block(b,gone,id).lock,0);
 assert.deepEqual(counts(b,gone),[0,1,1]);
 assert.equal(release(b,gone,id),null);
 const threshold=Array.from({length:lock.need},(_,i)=>first-i);
 assert.equal(visible(b,threshold).locks[0],0);
 assert.ok(lock.ids.includes(block(b,threshold,id).by));
 let moves=threshold;
 for(const i of lock.ids.slice().reverse())moves=release(b,moves,i);
 assert.deepEqual(counts(b,release(b,moves,id)),[0,0,0]);
 assert.equal(visible(b,threshold.slice(0,-1)).locks[0],1);
 assert.equal(valid({layout:4,level:39,left:5000,gone:[lock.ids.at(-1)]}),false);
});

test('Slipstream · locked regions have reachable, staggered thresholds with multiple solving orders',()=>{
 let doubles=0;
 for(const level of [18,27,39,57,63,69,85,99,103,109,135,171,207,500,3000]){
  const b=puzzle(level);
  if(b.locks.length===2){
   doubles++;
   assert.ok(b.locks[0].need<b.locks[1].need);
  }
  for(const l of b.locks){
   assert.ok(l.ids.length>=2&&l.need>=3&&l.need<=b.paths.length-l.ids.length);
   for(const i of l.ids)assert.ok(b.paths[i].every(c=>c%b.n>=l.x&&c%b.n<l.x+l.w&&Math.floor(c/b.n)>=l.y&&Math.floor(c/b.n)<l.y+l.h));
  }
  for(let variant=0;variant<3;variant++){
   let gone=[];
   while(gone.length<b.paths.length){
    const open=b.paths.flatMap((_,i)=>!gone.includes(i)&&!block(b,gone,i)?[i]:[]);
    assert.ok(open.length,'Dead end at '+level+' after '+gone.length);
    assert.deepEqual(visible(b,gone).locks,b.locks.map(l=>Math.max(0,l.need-gone.length)));
    const id=open[(gone.length*7+variant*13)%open.length];
    gone=release(b,gone,id);
   }
   assert.ok(counts(b,gone).every(n=>n===0));
  }
 }
 assert.ok(doubles>=4);
});

test('Slipstream · the two clocks account for the hidden arrows, with more reading time at high levels',()=>{
 for(const level of [39,57,109,170,171]){
  const b=puzzle(level),old=puzzle(level,3);
  assert.ok(budget(b,'rush')<budget(b,'drift'));
  for(const mode of ['drift','rush'])assert.ok(budget(b,mode)>budget(old,mode));
  if(level>=109){
   assert.ok(budget(b,'rush')>=1450*b.paths.length);
   assert.ok(budget(b,'drift')>=2000*b.paths.length);
  }
 }
});
