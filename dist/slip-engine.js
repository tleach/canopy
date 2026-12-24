// Each stream runs from its tail to its tip, one grid cell per step.
// A straight ray from the tip determines every possible obstruction.
function step(cell,delta,n){
 const next=cell+delta;
 return next<0||next>=n*n||Math.abs(next%n-cell%n)>1 ? -1 : next;
}
export function ray(path,n){
 const head=path.at(-1),d=head-path.at(-2),ahead=[];
 for(let i=step(head,d,n);i!==-1;i=step(i,d,n))ahead.push(i);
 return ahead;
}
export function block(board,gone,id){
 if(!board.paths[id]||gone.includes(id))return null;
 for(const cell of ray(board.paths[id],board.n)){
  const by=board.paths.findIndex(path=>path.includes(cell));
  if(by>=0&&!gone.includes(by))return {by,cell};
 }
 return null;
}
export function hint(board,gone){
 return board.paths.findIndex((_,i)=>!gone.includes(i)&&!block(board,gone,i));
}
export function release(board,gone,id){
 if(!Number.isInteger(id)||!board.paths[id]||gone.includes(id)||block(board,gone,id))return null;
 return [...gone,id];
}

export function puzzle(level){
 if(!Number.isSafeInteger(level)||level<1)throw RangeError('Level must be positive');
 let seed=Math.imul(level,0xb5297a4d);
 const draw=k=>Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*k);
 const n=level<3?6:level<6?7:level<10?8:level<15?9:9+draw(2);
 const cells=Array.from({length:n*n},(_,i)=>i),dirs=[1,-1,n,-n];
 // Lay paths in reverse escape order. A new path may close older lanes,
 // but its own lane must be clear when it lands. The tail cannot loop
 // around in front of its own tip. No move can invalidate a remaining exit.
 function build(){
  const paths=[],used=new Set(),open=[];
  while(used.size<n*n){
   const choices=[];
   for(const tip of cells){
    if(used.has(tip))continue;
    for(const dir of dirs){
     const prev=step(tip,-dir,n);
     if(prev===-1||used.has(prev))continue;
     const ahead=ray([prev,tip],n);
     if(ahead.some(i=>used.has(i)))continue;
     choices.push({tip,prev,ahead});
    }
   }
   if(!choices.length)break;
   let best=-Infinity,winner;
   for(let j=0;j<20;j++){
    const {tip,prev,ahead}=choices[draw(choices.length)];
    const path=[prev,tip];
    const maxLength=3+draw(level<3?3:level<9?5:7);
    while(path.length<maxLength){
     const opts=dirs.map(d=>step(path[0],d,n)).filter(i=>i!==-1&&!used.has(i)&&!ahead.includes(i)&&!path.includes(i));
     if(!opts.length)break;
     path.unshift(opts[draw(opts.length)]);
    }
    const blocked=open.filter(line=>line.some(i=>path.includes(i)));
    const bends=path.slice(2).filter((cell,k)=>cell-path[k+1]!==path[k+1]-path[k]).length;
    const score=blocked.length*11+Math.min(3,ahead.length)*1.75+Math.min(bends,2)*1.8+
      Math.min(4,path.length)+draw(7);
    if(score>best){best=score;winner={path,ahead,blocked};}
   }
   const {path,ahead,blocked}=winner;
   paths.push(path);
   path.forEach(i=>used.add(i));
   for(const line of blocked)open.splice(open.indexOf(line),1);
   open.push(ahead);
  }
  return {paths,quality:used.size-3*open.length-2*paths.filter(path=>path.length===2).length};
 }
 let best=build();
 for(let i=1;i<5;i++){
  const other=build();
  if(other.quality>best.quality)best=other;
 }
 return {n,paths:best.paths};
}

// Sprint keeps the original time-trial budget. Larger mazes get more time.
export function budget(board,mode='rush'){
 return 1000*(mode==='drift'?20+board.paths.length*3:14+board.paths.length*2);
}
export function valid(state,mode='rush'){
 if(!Number.isSafeInteger(state?.level)||state.level<1||state.level>=Number.MAX_SAFE_INTEGER||
    !Array.isArray(state.gone)||!Number.isFinite(state.left)||state.left<0)return false;
 const board=puzzle(state.level);
 if(state.left>budget(board,mode)||state.gone.length>board.paths.length)return false;
 if(state.strikes!==undefined&&(!Number.isInteger(state.strikes)||state.strikes<0||state.strikes>3))return false;
 if(state.gone.length===board.paths.length&&state.strikes===3)return false;
 let gone=[];
 for(const id of state.gone){
  gone=release(board,gone,id);
  if(!gone)return false;
 }
 return true;
}
