import test from 'node:test';
import assert from 'node:assert/strict';
import {puzzle,block,hint,ray,valid,budget,release} from '../dist/slip-engine.js';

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

test('Slipstream · 160 fresh boards have winding, non-overlapping paths and a guaranteed way out',()=>{
 const seen=new Set();
 for(let level=1;level<=160;level++){
  const board=puzzle(level),{n,paths}=board;
  const cells=new Set();
  assert.ok(paths.length>=4);
  assert.ok(paths.some(p=>p.some((cell,i)=>i>=2&&cell-p[i-1]!==p[i-1]-p[i-2])));
  for(const path of paths){
   assert.ok(path.length>=2);
   for(const [j,c] of path.entries()){
    assert.ok(Number.isInteger(c)&&c>=0&&c<n*n&&!cells.has(c));
    cells.add(c);
    if(j){
     const prev=path[j-1];
     assert.equal(Math.abs(c%n-prev%n)+Math.abs(Math.floor(c/n)-Math.floor(prev/n)),1);
    }
   }
   assert.ok(!ray(path,n).some(c=>path.includes(c)));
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
  assert.equal(paths.length,Math.min(176,level+6));
  assert.ok(n>=last&&n<=28);
  last=n;
  if(level===1)assert.equal(n,6);
  if(level===17)assert.equal(n,12);
  if(level===103){
   assert.equal(n,25);
   assert.equal(paths.length,109);
   assert.ok(paths.flat().length>=.85*n*n);
   assert.ok(paths.filter((_,i)=>!block(board,[],i)).length<10);
  }
  if(level>=170)assert.equal(n,28);
 }
 assert.notDeepEqual(puzzle(500),puzzle(501));
 assert.equal(valid({level:103,layout:3,gone:[],left:1}),false);
});
