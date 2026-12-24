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
// The paths never change during play. Index each lane once so finding a
// hint on a crowded board only visits the arrows actually in the way.
const lanes=new WeakMap();
function obstacles(board){
 if(!lanes.has(board)){
  const owner=new Int16Array(board.n*board.n).fill(-1);
  board.paths.forEach((path,id)=>path.forEach(c=>owner[c]=id));
  lanes.set(board,board.paths.map(p=>ray(p,board.n)
   .filter(cell=>owner[cell]!==-1).map(cell=>({by:owner[cell],cell}))));
 }
 return lanes.get(board);
}
export function block(board,gone,id){
 if(!board.paths[id]||gone.includes(id))return null;
 return obstacles(board)[id].find(o=>!gone.includes(o.by))||null;
}
export function hint(board,gone){
 const removed=new Set(gone);
 return obstacles(board).findIndex((line,i)=>!removed.has(i)&&line.every(o=>removed.has(o.by)));
}
export function release(board,gone,id){
 if(!Number.isInteger(id)||!board.paths[id]||gone.includes(id)||block(board,gone,id))return null;
 return [...gone,id];
}

// Layout 1 lets existing players finish their current maze with exactly
// the same cell positions, arrow IDs, time and strikes as before.
function original(level){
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

// Lay a new maze by peeling one arrow at a time from a solid square.
// Its tip must be exposed to an edge and the cell behind it must be free
// for the shaft. Peeling can only open more lanes. This also lets us grow
// tails into cells left over at the end without closing any solution lane.
export function puzzle(level,layout=2){
 if(!Number.isSafeInteger(level)||level<1)throw RangeError('Level must be positive');
 if(layout===1)return original(level);
 // One more arrow per level, keeping about five cells per arrow. Bound the
 // working set on a phone even if a player keeps going for thousands of levels.
 const count=Math.min(176,level+6);
 const n=Math.min(28,Math.ceil(Math.sqrt(5.5*count-5)));
 let seed=(Math.imul(level,0xb5297a4d)^Math.imul(Math.floor(level/4294967296),0x6d2b79f5))>>>0;
 const draw=k=>Math.floor((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*k);
 const dirs=[1,-1,n,-n],edges=[];
 for(let i=0;i<n;i++)edges.push([i,n],[n*(n-1)+i,-n],[i*n,1],[i*n+n-1,-1]);
 const neighbours=Array.from({length:n*n},(_,i)=>dirs.map(d=>step(i,d,n)).filter(c=>c!==-1));
 function build(fill){
  const taken=new Uint8Array(n*n),paths=[];
  const length=fill*n*n/count;
  let open=0;
  const starts=level<=3?4:3+Math.floor(count/48);
  function extend(path){
   const tail=path.at(-1),options=neighbours[tail].filter(c=>!taken[c]);
   if(!options.length)return false;
   // Work along the boundary first to avoid leaving isolated cells.
   let best=-1,choice;
   for(const c of options){
    let score=draw(7);
    for(const adj of neighbours[c])score+=taken[adj]*3;
    if(score>best){best=score;choice=c;}
   }
   taken[choice]=1;path.push(choice);return true;
  }
  while(paths.length<count){
   let best=-Infinity,tip,second,depth;
   for(const [start,dir] of edges){
    if(!fill&&Math.abs(dir)!==1)continue;
    let head=start,d=0;
    while(d<n&&taken[head]){head+=dir;d++;}
    if(d>=n-1||taken[head+dir])continue;
    // Prefer lanes through earlier arrows, with some independent starts.
    if(fill&&d===0&&open>=starts)continue;
    const score=draw(24)+(open<starts&&!d?32:Math.min(d,6));
    if(score>best){best=score;tip=head;second=head+dir;depth=d;}
   }
   if(tip===undefined)return null;
   if(!depth)open++;
   const path=[tip,second];
   taken[tip]=taken[second]=1;
   const limit=fill?Math.max(2,Math.floor(length+draw(5)-2+draw(100)/100)):2;
   while(path.length<limit&&extend(path)){}
   paths.push(path);
  }
  // Fill the remaining space from the last arrow back towards the first.
  paths.reverse();
  for(const path of paths){
   while(path.length<12&&extend(path)){}
   path.reverse();
  }
  let quality=-open*4;
  for(const path of paths)quality+=path.length-(path.length===2?2:0);
  return {paths,quality};
 }
 let best;
 let found=0;
 for(const fill of [.84,.8,.78,.76,.82,.75,.73,.77,.7,.74,.68,.64]){
  const trial=build(fill);
  if(!trial)continue;
  if(!best||trial.quality>best.quality)best=trial;
  if(++found===3)break;
 }
 // Last resort: peel horizontal pairs from either end of each row. This
 // always supplies n × floor(n/2) pairs before we grow the winding tails.
 if(!best)best=build(0);
 return {n,paths:best.paths};
}

// Sprint keeps the original time-trial budget. Larger mazes get more time.
export function budget(board,mode='rush'){
 return 1000*(mode==='drift'?20+board.paths.length*3:14+board.paths.length*2);
}
export function valid(state,mode='rush'){
 if(!Number.isSafeInteger(state?.level)||state.level<1||state.level>=Number.MAX_SAFE_INTEGER||
    !Array.isArray(state.gone)||!Number.isFinite(state.left)||state.left<0)return false;
 if(state.layout!==undefined&&state.layout!==1&&state.layout!==2)return false;
 const board=puzzle(state.level,state.layout);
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
